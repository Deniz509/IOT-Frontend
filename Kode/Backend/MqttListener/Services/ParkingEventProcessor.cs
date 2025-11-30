using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Google.Cloud.Firestore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MqttListener.Configuration;
using MqttListener.Messaging;

namespace MqttListener.Services;

public class ParkingEventProcessor
{
    private readonly FirestoreProvider _firestoreProvider;
    private readonly FirestoreOptions _firestoreOptions;
    private readonly TopicAliasOptions _topicAliases;
    private readonly ILogger<ParkingEventProcessor> _logger;

    private static readonly JsonDocumentOptions JsonOptions = new()
    {
        AllowTrailingCommas = true
    };

    public ParkingEventProcessor(
        FirestoreProvider firestoreProvider,
        IOptions<FirestoreOptions> firestoreOptions,
        IOptions<TopicAliasOptions> topicAliases,
        ILogger<ParkingEventProcessor> logger)
    {
        _firestoreProvider = firestoreProvider;
        _firestoreOptions = firestoreOptions.Value;
        _topicAliases = topicAliases.Value;
        _logger = logger;
    }

    public async Task ProcessAsync(MqttInboundMessage message, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(message.Payload))
        {
            return;
        }

        if (IsEventTopic(message.Topic, out var zone))
        {
            await ProcessEventAsync(message, zone, cancellationToken).ConfigureAwait(false);
        }
        else if (IsStatusTopic(message.Topic, out zone))
        {
            await ProcessStatusAsync(message, zone, cancellationToken).ConfigureAwait(false);
        }
    }

    #region Event processing

    private async Task ProcessEventAsync(MqttInboundMessage message, string zone, CancellationToken cancellationToken)
    {
        ParkingEvent? parkingEvent;
        try
        {
            parkingEvent = ParkingEvent.FromJson(message.Payload);
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Failed to parse parking event payload from topic '{Topic}'.", message.Topic);
            return;
        }

        if (parkingEvent is null || parkingEvent.EventType is null)
        {
            return;
        }

        bool isEntry = parkingEvent.EventType == ParkingEventType.VehicleEntered;
        bool isExit = parkingEvent.EventType == ParkingEventType.VehicleExited;

        if (!isEntry && !isExit)
        {
            // Ignore events that are not vehicle movement (e.g. motion cleared).
            return;
        }

        var firestore = await _firestoreProvider.GetDbAsync(cancellationToken).ConfigureAwait(false);
        if (firestore is null)
        {
            return;
        }

        var eventTimestampUtc = parkingEvent.TimestampUtc ?? message.ReceivedAt.UtcDateTime;
        var dateKey = eventTimestampUtc.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var hourKey = eventTimestampUtc.ToString("HH", CultureInfo.InvariantCulture);
        var statsCollection = firestore.Collection(_firestoreOptions.StatsCollection);
        var dailyDocRef = statsCollection.Document(dateKey);
        var totalsDocRef = statsCollection.Document("totals");
        var currentDocRef = statsCollection.Document("current");

        long delta = isEntry ? 1 : -1;

        await firestore.RunTransactionAsync(async transaction =>
        {
            var dailySnapshot = await transaction.GetSnapshotAsync(dailyDocRef).ConfigureAwait(false);
            var totalsSnapshot = await transaction.GetSnapshotAsync(totalsDocRef).ConfigureAwait(false);
            var currentSnapshot = await transaction.GetSnapshotAsync(currentDocRef).ConfigureAwait(false);

            var dailyAggregate = DayAggregate.FromSnapshot(dailySnapshot);
            var totalsAggregate = TotalsAggregate.FromSnapshot(totalsSnapshot);
            long currentCount = currentSnapshot.Exists &&
                                currentSnapshot.TryGetValue("currentCount", out long currentValue)
                ? currentValue
                : 0;

            if (isEntry)
            {
                dailyAggregate.TotalIn++;
                totalsAggregate.TotalIn++;
            }
            else
            {
                dailyAggregate.TotalOut++;
                totalsAggregate.TotalOut++;
            }

            dailyAggregate.ApplyHourlyChange(hourKey, isEntry);
            dailyAggregate.ZoneCounters.AddOrIncrement(zone, isEntry ? 1 : 0, isExit ? 1 : 0);

            dailyAggregate.NetCount = dailyAggregate.TotalIn - dailyAggregate.TotalOut;
            dailyAggregate.LastUpdated = Timestamp.FromDateTime(DateTime.UtcNow);
            dailyAggregate.UpdateBusiest();

            totalsAggregate.NetCount = totalsAggregate.TotalIn - totalsAggregate.TotalOut;
            totalsAggregate.LastUpdated = Timestamp.FromDateTime(DateTime.UtcNow);

            currentCount += delta;
            if (currentCount < 0)
            {
                currentCount = 0;
            }

            transaction.Set(dailyDocRef, dailyAggregate.ToDictionary(dateKey), SetOptions.MergeAll);
            transaction.Set(totalsDocRef, totalsAggregate.ToDictionary(), SetOptions.MergeAll);
            transaction.Set(currentDocRef, new Dictionary<string, object>
            {
                ["currentCount"] = currentCount,
                ["lastUpdated"] = Timestamp.FromDateTime(DateTime.UtcNow)
            }, SetOptions.MergeAll);
        }, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    #endregion

    #region Status processing

    private async Task ProcessStatusAsync(MqttInboundMessage message, string zone, CancellationToken cancellationToken)
    {
        ParkingStatus? status;
        try
        {
            status = ParkingStatus.FromJson(message.Payload);
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Failed to parse parking status payload from topic '{Topic}'.", message.Topic);
            return;
        }

        if (status is null)
        {
            return;
        }

        var firestore = await _firestoreProvider.GetDbAsync(cancellationToken).ConfigureAwait(false);
        if (firestore is null)
        {
            return;
        }

        var statsCollection = firestore.Collection(_firestoreOptions.StatsCollection);
        var statusDocRef = statsCollection.Document($"status-{status.SensorId}");

        var data = new Dictionary<string, object>
        {
            ["sensorId"] = status.SensorId,
            ["zone"] = zone,
            ["status"] = status.Status ?? "unknown",
            ["payload"] = message.Payload,
            ["updatedAt"] = Timestamp.FromDateTime(DateTime.UtcNow)
        };

        if (status.Count.HasValue)
        {
            data["count"] = status.Count.Value;
        }

        await statusDocRef.SetAsync(data, SetOptions.MergeAll, cancellationToken).ConfigureAwait(false);
    }

    #endregion

    #region Helpers

    private bool IsEventTopic(string topic, out string zone)
    {
        zone = string.Empty;
        if (!string.IsNullOrWhiteSpace(_topicAliases.Inside?.Events) &&
            string.Equals(topic, _topicAliases.Inside.Events, StringComparison.OrdinalIgnoreCase))
        {
            zone = "inside";
            return true;
        }

        if (!string.IsNullOrWhiteSpace(_topicAliases.Outside?.Events) &&
            string.Equals(topic, _topicAliases.Outside.Events, StringComparison.OrdinalIgnoreCase))
        {
            zone = "outside";
            return true;
        }

        return false;
    }

    private bool IsStatusTopic(string topic, out string zone)
    {
        zone = string.Empty;
        if (!string.IsNullOrWhiteSpace(_topicAliases.Inside?.Status) &&
            string.Equals(topic, _topicAliases.Inside.Status, StringComparison.OrdinalIgnoreCase))
        {
            zone = "inside";
            return true;
        }

        if (!string.IsNullOrWhiteSpace(_topicAliases.Outside?.Status) &&
            string.Equals(topic, _topicAliases.Outside.Status, StringComparison.OrdinalIgnoreCase))
        {
            zone = "outside";
            return true;
        }

        return false;
    }

    private static string BuildPeriodLabel(string hourKey)
    {
        if (!int.TryParse(hourKey, out var hour))
        {
            return "--";
        }

        var next = (hour + 1) % 24;
        return $"{hour:00}:00-{next:00}:00";
    }

    #endregion

    #region Nested types

    private class DayAggregate
    {
        public long TotalIn { get; set; }
        public long TotalOut { get; set; }
        public long NetCount { get; set; }
        public Timestamp LastUpdated { get; set; } = Timestamp.FromDateTime(DateTime.UtcNow);
        public string BusiestHour { get; set; } = "--";
        public string BusiestPeriod { get; set; } = "--";
        public long BusiestCount { get; set; }
        public Dictionary<string, HourAggregate> HourlyCounts { get; } = new(StringComparer.Ordinal);
        public ZoneCounter ZoneCounters { get; } = new();

        public static DayAggregate FromSnapshot(DocumentSnapshot snapshot)
        {
            var aggregate = new DayAggregate();
            if (!snapshot.Exists)
            {
                return aggregate;
            }

            if (snapshot.TryGetValue("totalIn", out long totalIn))
            {
                aggregate.TotalIn = totalIn;
            }

            if (snapshot.TryGetValue("totalOut", out long totalOut))
            {
                aggregate.TotalOut = totalOut;
            }

            if (snapshot.TryGetValue("netCount", out long netCount))
            {
                aggregate.NetCount = netCount;
            }

            if (snapshot.TryGetValue("busiestHour", out string busiestHour))
            {
                aggregate.BusiestHour = busiestHour;
            }

            if (snapshot.TryGetValue("busiestPeriod", out string busiestPeriod))
            {
                aggregate.BusiestPeriod = busiestPeriod;
            }

            if (snapshot.TryGetValue("busiestCount", out long busiestCount))
            {
                aggregate.BusiestCount = busiestCount;
            }

            if (snapshot.TryGetValue("hourlyCounts", out Dictionary<string, object> hourlyRaw))
            {
                foreach (var kvp in hourlyRaw)
                {
                    if (kvp.Value is IDictionary<string, object> map)
                    {
                        var hourAggregate = new HourAggregate
                        {
                            In = map.TryGetValue("in", out var inObj) ? Convert.ToInt64(inObj, CultureInfo.InvariantCulture) : 0,
                            Out = map.TryGetValue("out", out var outObj) ? Convert.ToInt64(outObj, CultureInfo.InvariantCulture) : 0
                        };
                        aggregate.HourlyCounts[kvp.Key] = hourAggregate;
                    }
                }
            }

            if (snapshot.TryGetValue("zoneTotals", out Dictionary<string, object> zoneRaw))
            {
                foreach (var kvp in zoneRaw)
                {
                    if (kvp.Value is IDictionary<string, object> zoneMap)
                    {
                        var entry = zoneMap.TryGetValue("in", out var inObj)
                            ? Convert.ToInt64(inObj, CultureInfo.InvariantCulture)
                            : 0;
                        var exit = zoneMap.TryGetValue("out", out var outObj)
                            ? Convert.ToInt64(outObj, CultureInfo.InvariantCulture)
                            : 0;
                        aggregate.ZoneCounters.Set(kvp.Key, entry, exit);
                    }
                }
            }

            return aggregate;
        }

        public void ApplyHourlyChange(string hourKey, bool isEntry)
        {
            if (!HourlyCounts.TryGetValue(hourKey, out var agg))
            {
                agg = new HourAggregate();
                HourlyCounts[hourKey] = agg;
            }

            if (isEntry)
            {
                agg.In++;
            }
            else
            {
                agg.Out++;
            }
        }

        public void UpdateBusiest()
        {
            if (HourlyCounts.Count == 0)
            {
                BusiestHour = "--";
                BusiestPeriod = "--";
                BusiestCount = 0;
                return;
            }

            var best = HourlyCounts
                .OrderByDescending(kvp => kvp.Value.Total)
                .ThenBy(kvp => kvp.Key, StringComparer.Ordinal)
                .First();

            BusiestHour = best.Key;
            BusiestPeriod = BuildPeriodLabel(best.Key);
            BusiestCount = best.Value.Total;
        }

        public Dictionary<string, object> ToDictionary(string dateKey)
        {
            return new Dictionary<string, object>
            {
                ["date"] = dateKey,
                ["totalIn"] = TotalIn,
                ["totalOut"] = TotalOut,
                ["netCount"] = NetCount,
                ["busiestHour"] = BusiestHour,
                ["busiestPeriod"] = BusiestPeriod,
                ["busiestCount"] = BusiestCount,
                ["lastUpdated"] = LastUpdated,
                ["hourlyCounts"] = HourlyCounts.ToDictionary(
                    kvp => kvp.Key,
                    kvp => (object)new Dictionary<string, object>
                    {
                        ["in"] = kvp.Value.In,
                        ["out"] = kvp.Value.Out,
                        ["total"] = kvp.Value.Total,
                        ["period"] = BuildPeriodLabel(kvp.Key)
                    }),
                ["zoneTotals"] = ZoneCounters.ToDictionary(),
                ["totalEvents"] = TotalIn + TotalOut
            };
        }
    }

    private class HourAggregate
    {
        public long In { get; set; }
        public long Out { get; set; }
        public long Total => In + Out;
    }

    private class ZoneCounter
    {
        private readonly Dictionary<string, (long In, long Out)> _counts = new(StringComparer.OrdinalIgnoreCase);

        public void AddOrIncrement(string zone, long inDelta, long outDelta)
        {
            zone = string.IsNullOrWhiteSpace(zone) ? "unknown" : zone;
            if (!_counts.TryGetValue(zone, out var tuple))
            {
                tuple = (0, 0);
            }

            tuple.In += inDelta;
            tuple.Out += outDelta;

            _counts[zone] = tuple;
        }

        public void Set(string zone, long inValue, long outValue)
        {
            zone = string.IsNullOrWhiteSpace(zone) ? "unknown" : zone;
            _counts[zone] = (inValue, outValue);
        }

        public Dictionary<string, object> ToDictionary()
        {
            return _counts.ToDictionary(
                kvp => kvp.Key,
                kvp => (object)new Dictionary<string, object>
                {
                    ["in"] = kvp.Value.In,
                    ["out"] = kvp.Value.Out,
                    ["total"] = kvp.Value.In + kvp.Value.Out
                });
        }
    }

    private class TotalsAggregate
    {
        public long TotalIn { get; set; }
        public long TotalOut { get; set; }
        public long NetCount { get; set; }
        public Timestamp LastUpdated { get; set; } = Timestamp.FromDateTime(DateTime.UtcNow);

        public static TotalsAggregate FromSnapshot(DocumentSnapshot snapshot)
        {
            var aggregate = new TotalsAggregate();
            if (!snapshot.Exists)
            {
                return aggregate;
            }

            if (snapshot.TryGetValue("totalIn", out long totalIn))
            {
                aggregate.TotalIn = totalIn;
            }

            if (snapshot.TryGetValue("totalOut", out long totalOut))
            {
                aggregate.TotalOut = totalOut;
            }

            if (snapshot.TryGetValue("netCount", out long netCount))
            {
                aggregate.NetCount = netCount;
            }

            return aggregate;
        }

        public Dictionary<string, object> ToDictionary()
        {
            return new Dictionary<string, object>
            {
                ["totalIn"] = TotalIn,
                ["totalOut"] = TotalOut,
                ["netCount"] = NetCount,
                ["lastUpdated"] = LastUpdated
            };
        }
    }

    private record ParkingEvent(ParkingEventType? EventType, DateTime? TimestampUtc)
    {
        public static ParkingEvent? FromJson(string json)
        {
            using var document = JsonDocument.Parse(json, JsonOptions);
            var root = document.RootElement;

            ParkingEventType? eventType = null;
            if (root.TryGetProperty("event", out var eventElement))
            {
                eventType = eventElement.GetString() switch
                {
                    "vehicle_entered" => ParkingEventType.VehicleEntered,
                    "vehicle_exited" => ParkingEventType.VehicleExited,
                    _ => ParkingEventType.Other
                };
            }

            DateTime? timestampUtc = null;
            if (root.TryGetProperty("timestamp", out var timestampElement) &&
                timestampElement.ValueKind == JsonValueKind.String)
            {
                if (DateTime.TryParse(timestampElement.GetString(), CultureInfo.InvariantCulture,
                        DateTimeStyles.AdjustToUniversal, out var parsed))
                {
                    timestampUtc = parsed.ToUniversalTime();
                }
            }

            return new ParkingEvent(eventType, timestampUtc);
        }
    }

    private record ParkingStatus(string SensorId, string? Status, long? Count)
    {
        public static ParkingStatus? FromJson(string json)
        {
            using var document = JsonDocument.Parse(json, JsonOptions);
            var root = document.RootElement;

            if (!root.TryGetProperty("sensorId", out var sensorElement) ||
                sensorElement.ValueKind != JsonValueKind.String)
            {
                return null;
            }

            var sensorId = sensorElement.GetString() ?? string.Empty;
            var status = root.TryGetProperty("status", out var statusElement)
                ? statusElement.GetString()
                : null;

            long? count = null;
            if (root.TryGetProperty("count", out var countElement))
            {
                switch (countElement.ValueKind)
                {
                    case JsonValueKind.Number when countElement.TryGetInt64(out var number):
                        count = number;
                        break;
                    case JsonValueKind.String when long.TryParse(countElement.GetString(), out var parsed):
                        count = parsed;
                        break;
                }
            }

            return new ParkingStatus(sensorId, status, count);
        }
    }

    private enum ParkingEventType
    {
        VehicleEntered,
        VehicleExited,
        Other
    }

    #endregion
}
