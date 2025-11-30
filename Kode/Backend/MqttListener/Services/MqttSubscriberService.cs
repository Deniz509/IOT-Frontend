using System;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MQTTnet;
using MQTTnet.Client;
using MQTTnet.Protocol;
using MqttListener.Configuration;
using MqttListener.Messaging;

namespace MqttListener.Services;

public class MqttSubscriberService : BackgroundService
{
    private readonly ILogger<MqttSubscriberService> _logger;
    private readonly MqttMessageStore _store;
    private readonly FirestoreMessageWriter _firestoreWriter;
    private readonly ParkingEventProcessor _parkingEventProcessor;
    private readonly MqttOptions _options;
    private readonly MqttFactory _factory = new();

    public MqttSubscriberService(
        ILogger<MqttSubscriberService> logger,
        MqttMessageStore store,
        FirestoreMessageWriter firestoreWriter,
        ParkingEventProcessor parkingEventProcessor,
        IOptions<MqttOptions> options)
    {
        _logger = logger;
        _store = store;
        _firestoreWriter = firestoreWriter;
        _parkingEventProcessor = parkingEventProcessor;
        _options = options.Value;
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (_options.Brokers == null || !_options.Brokers.Any())
        {
            _logger.LogWarning("No MQTT brokers configured. Add at least one entry under 'Mqtt:Brokers'.");
            return Task.CompletedTask;
        }

        var tasks = _options.Brokers.Select(broker => RunClientLoopAsync(broker, stoppingToken));
        return Task.WhenAll(tasks);
    }

    private async Task RunClientLoopAsync(MqttBrokerOptions broker, CancellationToken stoppingToken)
    {
        var client = _factory.CreateMqttClient();

        client.ApplicationMessageReceivedAsync += async args =>
        {
            try
            {
                var payloadSegment = args.ApplicationMessage?.PayloadSegment ?? ReadOnlyMemory<byte>.Empty;
                var payload = payloadSegment.IsEmpty
                    ? string.Empty
                    : Encoding.UTF8.GetString(payloadSegment.Span);

                var topic = args.ApplicationMessage?.Topic ?? string.Empty;
                var message = new MqttInboundMessage(
                    broker.Name,
                    topic,
                    payload,
                    DateTimeOffset.UtcNow);

                _store.Add(message);
                _logger.LogInformation("[{Broker}] {Topic} => {Payload}", broker.Name, topic, payload);

                // Skip raw message logging to Firestore to reduce write volume/quota pressure.
                // await _firestoreWriter.WriteAsync(message, stoppingToken).ConfigureAwait(false);
                await _parkingEventProcessor.ProcessAsync(message, stoppingToken).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to process MQTT message from broker '{Broker}'.", broker.Name);
            }
        };

        client.DisconnectedAsync += args =>
        {
            if (args.Exception != null)
            {
                _logger.LogWarning(args.Exception, "MQTT client '{Broker}' disconnected due to error.", broker.Name);
            }
            else
            {
                _logger.LogInformation("MQTT client '{Broker}' disconnected.", broker.Name);
            }

            return Task.CompletedTask;
        };

        var reconnectDelay = TimeSpan.FromSeconds(Math.Max(1, _options.ReconnectDelaySeconds));

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (!client.IsConnected)
                {
                    await ConnectAndSubscribeAsync(client, broker, stoppingToken);
                }
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error while connecting to broker '{Broker}'. Retrying in {Delay}s.", broker.Name, reconnectDelay.TotalSeconds);
                await Task.Delay(reconnectDelay, stoppingToken);
                continue;
            }

            try
            {
                await Task.Delay(TimeSpan.FromSeconds(1), stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }

        if (client.IsConnected)
        {
            try
            {
                await client.DisconnectAsync(new MqttClientDisconnectOptions(), CancellationToken.None);
            }
            catch (Exception ex)
            {
                _logger.LogDebug(ex, "Error while disconnecting client '{Broker}'.", broker.Name);
            }
        }

        client.Dispose();
    }

    private async Task ConnectAndSubscribeAsync(IMqttClient client, MqttBrokerOptions broker, CancellationToken stoppingToken)
    {
        var clientId = string.IsNullOrWhiteSpace(broker.ClientId)
            ? $"aspnet-sub-{broker.Name}-{Guid.NewGuid():N}"
            : broker.ClientId;

        var builder = new MqttClientOptionsBuilder()
            .WithClientId(clientId)
            .WithTcpServer(broker.Host, broker.Port)
            .WithCleanSession();

        if (!string.IsNullOrEmpty(broker.Username))
        {
            builder = builder.WithCredentials(broker.Username, broker.Password ?? string.Empty);
        }

        if (broker.UseTls)
        {
            builder = builder.WithTlsOptions(o =>
            {
                o.UseTls();
            });
        }

        _logger.LogInformation("Connecting to MQTT broker '{Broker}' at {Host}:{Port}", broker.Name, broker.Host, broker.Port);
        await client.ConnectAsync(builder.Build(), stoppingToken);

        var topics = (broker.Topics?.Length ?? 0) == 0
            ? new[] { "#" }
            : broker.Topics!;

        foreach (var topic in topics)
        {
            await client.SubscribeAsync(topic, MqttQualityOfServiceLevel.AtMostOnce, stoppingToken);
            _logger.LogInformation("Subscribed to '{Topic}' on broker '{Broker}'.", topic, broker.Name);
        }
    }
}
