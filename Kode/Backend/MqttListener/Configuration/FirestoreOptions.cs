namespace MqttListener.Configuration;

public class FirestoreOptions
{
    public string ProjectId { get; set; } = string.Empty;
    public string CredentialsPath { get; set; } = string.Empty;
    public string Collection { get; set; } = "mqttMessages";
    public string StatsCollection { get; set; } = "parkingStats";
}
