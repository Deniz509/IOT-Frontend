using System;
using System.Collections.Concurrent;
using System.Collections.Generic;

namespace MqttListener.Messaging;

public record MqttInboundMessage(
    string BrokerName,
    string Topic,
    string Payload,
    DateTimeOffset ReceivedAt);

public class MqttMessageStore
{
    private readonly ConcurrentQueue<MqttInboundMessage> _messages = new();
    private readonly int _maxItems;

    public MqttMessageStore(int maxItems = 100)
    {
        _maxItems = Math.Max(1, maxItems);
    }

    public void Add(MqttInboundMessage message)
    {
        _messages.Enqueue(message);

        while (_messages.Count > _maxItems && _messages.TryDequeue(out _))
        {
            // intentionally discard oldest messages to cap memory usage
        }
    }

    public IReadOnlyCollection<MqttInboundMessage> GetAll() => _messages.ToArray();
}
