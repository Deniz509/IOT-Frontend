using System;
using System.Collections.Generic;

namespace MqttListener.Configuration;

public class MqttOptions
{
    public IList<MqttBrokerOptions> Brokers { get; set; } = new List<MqttBrokerOptions>();
    public int ReconnectDelaySeconds { get; set; } = 5;
}

public class MqttBrokerOptions
{
    public string Name { get; set; } = string.Empty;
    public string Host { get; set; } = "127.0.0.1";
    public int Port { get; set; } = 1883;
    public string ClientId { get; set; } = string.Empty;
    public string[] Topics { get; set; } = Array.Empty<string>();
    public bool UseTls { get; set; }
    public string? Username { get; set; }
    public string? Password { get; set; }
}
