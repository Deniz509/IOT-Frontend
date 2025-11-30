
using System.Linq;
using Microsoft.Extensions.Options;
using MqttListener.Configuration;
using MqttListener.Messaging;
using MqttListener.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<MqttOptions>(builder.Configuration.GetSection("Mqtt"));
builder.Services.Configure<TopicAliasOptions>(builder.Configuration.GetSection("Mqtt:TopicAliases"));
builder.Services.Configure<FirestoreOptions>(builder.Configuration.GetSection("Firestore"));
builder.Services.AddSingleton<MqttMessageStore>();
builder.Services.AddSingleton<FirestoreProvider>();
builder.Services.AddSingleton<ParkingEventProcessor>();
builder.Services.AddHostedService<MqttSubscriberService>();
builder.Services.AddSingleton<FirestoreMessageWriter>();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddHealthChecks();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseHttpsRedirection();

app.MapHealthChecks("/health");

app.MapGet("/mqtt/messages", (MqttMessageStore store) =>
{
    var messages = store.GetAll()
        .OrderByDescending(m => m.ReceivedAt)
        .ToArray();
    return Results.Ok(messages);
})
.WithName("GetMqttMessages")
.WithOpenApi();

app.MapGet("/mqtt/brokers", (IOptions<MqttOptions> options) =>
{
    var brokers = options.Value.Brokers.Select(b => new
    {
        b.Name,
        b.Host,
        b.Port,
        Topics = (b.Topics?.Length ?? 0) == 0 ? new[] { "#" } : b.Topics
    });

    return Results.Ok(brokers);
})
.WithName("GetMqttBrokers")
.WithOpenApi();

app.MapGet("/mqtt/topics", (IOptions<TopicAliasOptions> options) =>
{
    return Results.Ok(options.Value);
})
.WithName("GetMqttTopics")
.WithOpenApi();

app.Run();
