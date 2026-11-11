using System.Text.Json;

namespace Campusza.Tests;

/// <summary>
/// Development PostgreSQL connection for integration tests.
/// Override with CAMPUSZA_INTEGRATION_POSTGRES to point at another database.
/// </summary>
internal static class IntegrationPostgresConfig
{
    public static string? TryGetConnectionString()
    {
        var fromEnv = Environment.GetEnvironmentVariable("CAMPUSZA_INTEGRATION_POSTGRES");
        if (!string.IsNullOrWhiteSpace(fromEnv))
            return fromEnv.Trim();

        var appsettings = ResolveAppsettingsPath();
        if (appsettings == null || !File.Exists(appsettings))
            return null;

        using var doc = JsonDocument.Parse(File.ReadAllText(appsettings));
        if (!doc.RootElement.TryGetProperty("ApplicationSettings", out var settings))
            return null;
        if (!settings.TryGetProperty("postgresqlconnection", out var cs))
            return null;
        var value = cs.GetString();
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static string? ResolveAppsettingsPath()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        for (var i = 0; i < 8 && dir != null; i++, dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "Campusza", "appsettings.json");
            if (File.Exists(candidate))
                return candidate;
        }

        return null;
    }
}
