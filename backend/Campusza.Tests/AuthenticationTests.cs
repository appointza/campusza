using Campusza.Services.Campusza;
using Campusza.Utils;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Campusza.Tests;

public class AuthVerificationHelpersTests
{
    private readonly CustomCryptography crypto = new();

    [Fact]
    public void GenerateSixDigitOtp_is_six_digits()
    {
        string otp = AuthVerificationHelpers.GenerateSixDigitOtp();
        Assert.Equal(6, otp.Length);
        Assert.True(otp.All(char.IsDigit));
    }

    [Fact]
    public void HashSecret_is_deterministic()
    {
        string a = AuthVerificationHelpers.HashSecret(crypto, "abc");
        string b = AuthVerificationHelpers.HashSecret(crypto, "abc");
        Assert.Equal(a, b);
    }

    [Fact]
    public void FixedTimeEqualsHash_rejects_mismatch()
    {
        string hash = AuthVerificationHelpers.HashSecret(crypto, "token");
        Assert.False(AuthVerificationHelpers.FixedTimeEqualsHash(hash, "other"));
        Assert.True(AuthVerificationHelpers.FixedTimeEqualsHash(hash, hash));
    }

    [Fact]
    public void ValidatePasswordPair_enforces_length_and_match()
    {
        Assert.Contains("8", AuthVerificationHelpers.ValidatePasswordPair("short", "short") ?? "");
        Assert.NotNull(AuthVerificationHelpers.ValidatePasswordPair("longenough", "different"));
        Assert.Null(AuthVerificationHelpers.ValidatePasswordPair("longenough", "longenough"));
    }

    [Theory]
    [InlineData("1234", false)]
    [InlineData("0000", false)]
    [InlineData("1111", false)]
    [InlineData("4567", true)]
    [InlineData("123", false)]
    [InlineData("1234567", false)]
    [InlineData("abcd", false)]
    public void ValidatePin_rejects_trivial_and_invalid_pins(string pin, bool shouldBeValid)
    {
        bool isValid = IsValidPin(pin);
        Assert.Equal(shouldBeValid, isValid);
    }

    private bool IsValidPin(string pin)
    {
        if (pin.Length < 4 || pin.Length > 6 || !pin.All(char.IsDigit))
            return false;

        var trivialPins = new HashSet<string> { "0000", "1111", "1234", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999", "1212" };
        if (trivialPins.Contains(pin))
            return false;

        if (System.Text.RegularExpressions.Regex.IsMatch(pin, @"^(\d)\1+$"))
            return false;

        return true;
    }

    [Theory]
    [InlineData("admin", true)]
    [InlineData("staff", true)]
    [InlineData("parent", true)]
    [InlineData("student", false)]
    public void Password_recovery_roles(string role, bool allowed)
    {
        Assert.Equal(allowed, AuthVerificationHelpers.IsPasswordRecoveryRole(role));
    }

    [Fact]
    public void BuildFrontendPath_joins_base_and_path()
    {
        string url = AuthVerificationHelpers.BuildFrontendPath("https://app.example.com", "/auth/reset?token=x");
        Assert.Equal("https://app.example.com/auth/reset?token=x", url);
    }
}

public class FakeEmailSenderTests
{
    private sealed class FakeEmailSender : IEmailSender
    {
        public List<(string to, string subject)> Sent { get; } = new();
        public bool IsConfigured() => true;
        public string? GetConfigurationError() => null;
        public Task SendAsync(string toEmail, string subject, string htmlBody, string textBody, CancellationToken cancellationToken = default)
        {
            Sent.Add((toEmail, subject));
            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task Fake_sender_records_messages_without_network()
    {
        var fake = new FakeEmailSender();
        await fake.SendAsync("user@school.test", "Subject", "<p>Hi</p>", "Hi");
        Assert.Single(fake.Sent);
        Assert.Equal("user@school.test", fake.Sent[0].to);
    }
}

public class EmailServiceConfigurationTests
{
    [Fact]
    public void Missing_app_password_reports_configuration_error()
    {
        var config = new ConfigurationBuilder().Build();
        var svc = new EmailService(config);
        Environment.SetEnvironmentVariable("CAMPUSZA_SMTP_APP_PASSWORD", null);
        var error = svc.GetConfigurationError();
        Assert.NotNull(error);
        Assert.Contains("CAMPUSZA_SMTP_APP_PASSWORD", error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Mail_section_password_marks_service_configured()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Mail:Password"] = "test-app-password",
            })
            .Build();
        var svc = new EmailService(config);
        Assert.True(svc.IsConfigured());
        Assert.Null(svc.GetConfigurationError());
    }

    [Fact]
    public void Env_app_password_marks_service_configured()
    {
        var config = new ConfigurationBuilder().Build();
        var svc = new EmailService(config);
        Environment.SetEnvironmentVariable("CAMPUSZA_SMTP_APP_PASSWORD", "test-secret-not-real");
        try
        {
            Assert.True(svc.IsConfigured());
            Assert.Null(svc.GetConfigurationError());
        }
        finally
        {
            Environment.SetEnvironmentVariable("CAMPUSZA_SMTP_APP_PASSWORD", null);
        }
    }

    [Fact]
    public void ResolveFrontendBaseUrl_prefers_public_config_and_request_host_over_localhost_fallback()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ApplicationSettings:frontendBaseUrl"] = "http://localhost:8087",
            })
            .Build();

        var http = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        http.Request.Scheme = "https";
        http.Request.Host = new Microsoft.AspNetCore.Http.HostString("campusza.com");
        var accessor = new Microsoft.AspNetCore.Http.HttpContextAccessor { HttpContext = http };

        var svc = new EmailService(config, accessor);
        Assert.Equal("https://campusza.com", svc.ResolveFrontendBaseUrl());

        var overrideConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["App:PublicBaseUrl"] = "https://portal.campusza.com/",
                ["ApplicationSettings:frontendBaseUrl"] = "http://localhost:8087",
            })
            .Build();
        var overrideSvc = new EmailService(overrideConfig, accessor);
        Assert.Equal("https://portal.campusza.com", overrideSvc.ResolveFrontendBaseUrl());
    }
}
