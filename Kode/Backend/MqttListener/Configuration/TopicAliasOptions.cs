namespace MqttListener.Configuration;

public class TopicAliasOptions
{
    public TopicAlias Inside { get; set; } = new();
    public TopicAlias Outside { get; set; } = new();
}

public class TopicAlias
{
    public string Events { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
}
