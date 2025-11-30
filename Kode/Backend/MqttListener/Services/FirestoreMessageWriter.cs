using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Google.Cloud.Firestore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MqttListener.Configuration;
using MqttListener.Messaging;

namespace MqttListener.Services;

public class FirestoreMessageWriter
{
    private readonly FirestoreProvider _provider;
    private readonly FirestoreOptions _options;
    private readonly ILogger<FirestoreMessageWriter> _logger;

    public FirestoreMessageWriter(
        FirestoreProvider provider,
        IOptions<FirestoreOptions> options,
        ILogger<FirestoreMessageWriter> logger)
    {
        _provider = provider;
        _options = options.Value;
        _logger = logger;
    }

    public async Task WriteAsync(MqttInboundMessage message, CancellationToken cancellationToken = default)
    {
        var firestore = await _provider.GetDbAsync(cancellationToken).ConfigureAwait(false);
        if (firestore is null)
        {
            return;
        }

        try
        {
            var document = firestore.Collection(_options.Collection).Document();

            var data = new Dictionary<string, object>
            {
                ["broker"] = message.BrokerName,
                ["topic"] = message.Topic,
                ["payload"] = message.Payload,
                ["receivedAtUtc"] = message.ReceivedAt.UtcDateTime,
                ["receivedAt"] = Timestamp.FromDateTime(message.ReceivedAt.UtcDateTime)
            };

            await document.SetAsync(data, cancellationToken: cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex,
                "Failed to write MQTT message from broker '{Broker}' and topic '{Topic}' to Firestore.",
                message.BrokerName,
                message.Topic);
        }
    }
}
