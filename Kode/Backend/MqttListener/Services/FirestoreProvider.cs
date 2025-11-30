using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using Google.Cloud.Firestore;
using Google.Cloud.Firestore.V1;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MqttListener.Configuration;

namespace MqttListener.Services;

public class FirestoreProvider : IDisposable
{
    private readonly FirestoreOptions _options;
    private readonly ILogger<FirestoreProvider> _logger;
    private readonly SemaphoreSlim _initialiseLock = new(1, 1);
    private FirestoreDb? _firestore;

    public FirestoreProvider(
        IOptions<FirestoreOptions> options,
        ILogger<FirestoreProvider> logger)
    {
        _options = options.Value;
        _logger = logger;
    }

    public async Task<FirestoreDb?> GetDbAsync(CancellationToken cancellationToken = default)
    {
        if (_firestore is not null)
        {
            return _firestore;
        }

        await _initialiseLock.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (_firestore is not null)
            {
                return _firestore;
            }

            if (string.IsNullOrWhiteSpace(_options.ProjectId) ||
                string.IsNullOrWhiteSpace(_options.CredentialsPath))
            {
                _logger.LogWarning("Firestore is not configured. Provide 'Firestore:ProjectId' and 'Firestore:CredentialsPath'.");
                return null;
            }

            var credentialsPath = Environment.ExpandEnvironmentVariables(_options.CredentialsPath);
            if (!File.Exists(credentialsPath))
            {
                _logger.LogError("Firestore credentials file not found at '{Path}'.", credentialsPath);
                return null;
            }

            try
            {
                var client = await new FirestoreClientBuilder
                {
                    CredentialsPath = credentialsPath
                }.BuildAsync(cancellationToken).ConfigureAwait(false);

                _firestore = FirestoreDb.Create(_options.ProjectId, client);
                _logger.LogInformation("Firestore client initialised for project '{ProjectId}'.", _options.ProjectId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to initialise Firestore client.");
                _firestore = null;
            }

            return _firestore;
        }
        finally
        {
            _initialiseLock.Release();
        }
    }

    public void Dispose()
    {
        _initialiseLock.Dispose();
    }
}
