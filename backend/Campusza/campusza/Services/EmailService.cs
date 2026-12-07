using System.Net;
using System.Net.Mail;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;

namespace Campusza.Services.Campusza
{
    public class EmailService : IEmailSender
    {
        private readonly IConfiguration config;
        private readonly IHttpContextAccessor? httpContextAccessor;

        public EmailService(IConfiguration config, IHttpContextAccessor? httpContextAccessor = null)
        {
            this.config = config;
            this.httpContextAccessor = httpContextAccessor;
        }

        private string? Resolve(string envKey, string configKey, string? defaultValue = null, params string[] alternateConfigKeys)
        {
            var fromEnv = Environment.GetEnvironmentVariable(envKey);
            if (!string.IsNullOrWhiteSpace(fromEnv))
                return fromEnv.Trim();

            var keys = new[] { configKey }.Concat(alternateConfigKeys ?? Array.Empty<string>());
            foreach (var key in keys)
            {
                var fromConfig = config[key];
                if (!string.IsNullOrWhiteSpace(fromConfig))
                    return fromConfig.Trim();
            }

            return defaultValue;
        }

        public bool IsConfigured()
            => string.IsNullOrWhiteSpace(GetConfigurationError());

        public string? GetConfigurationError()
        {
            if (string.IsNullOrWhiteSpace(Resolve("CAMPUSZA_SMTP_HOST", "Email:SmtpHost", "smtp.gmail.com", "Mail:Host")))
                return "SMTP host is not configured.";
            if (string.IsNullOrWhiteSpace(Resolve("CAMPUSZA_SMTP_USERNAME", "Email:Username", "appointza@gmail.com", "Mail:User")))
                return "SMTP username is not configured.";
            if (string.IsNullOrWhiteSpace(Resolve("CAMPUSZA_SMTP_APP_PASSWORD", "Email:Password", null, "Mail:Password")))
                return "SMTP app password is not configured. Set CAMPUSZA_SMTP_APP_PASSWORD or Mail:Password.";
            if (string.IsNullOrWhiteSpace(Resolve("CAMPUSZA_SMTP_FROM_EMAIL", "Email:FromEmail", "appointza@gmail.com", "Mail:From")))
                return "SMTP from email is not configured.";
            return null;
        }

        public async Task SendAsync(string toEmail, string subject, string htmlBody, string textBody = "", CancellationToken cancellationToken = default)
        {
            var configError = GetConfigurationError();
            if (configError != null)
                throw new InvalidOperationException(configError);

            string host = Resolve("CAMPUSZA_SMTP_HOST", "Email:SmtpHost", "smtp.gmail.com", "Mail:Host")!;
            int port = int.TryParse(Resolve("CAMPUSZA_SMTP_PORT", "Email:Port", "587", "Mail:Port"), out int parsedPort) ? parsedPort : 587;
            bool enableSsl = !string.Equals(Resolve("CAMPUSZA_SMTP_ENABLE_SSL", "Email:EnableSsl", "true", "Mail:EnableSsl"), "false", StringComparison.OrdinalIgnoreCase);
            string username = Resolve("CAMPUSZA_SMTP_USERNAME", "Email:Username", "appointza@gmail.com", "Mail:User")!;
            string password = Resolve("CAMPUSZA_SMTP_APP_PASSWORD", "Email:Password", null, "Mail:Password")!;
            string fromEmail = Resolve("CAMPUSZA_SMTP_FROM_EMAIL", "Email:FromEmail", "appointza@gmail.com", "Mail:From")!;
            string fromName = Resolve("CAMPUSZA_SMTP_FROM_NAME", "Email:FromName", "Campusza", "Mail:FromName")!;

            using var message = new MailMessage
            {
                From = new MailAddress(fromEmail, fromName),
                Subject = subject,
                Body = htmlBody,
                IsBodyHtml = true
            };
            message.To.Add(toEmail);

            if (!string.IsNullOrWhiteSpace(textBody))
            {
                var plainView = AlternateView.CreateAlternateViewFromString(textBody, null, "text/plain");
                message.AlternateViews.Add(plainView);
            }

            using var client = new SmtpClient(host, port)
            {
                EnableSsl = enableSsl,
                Credentials = new NetworkCredential(username, password),
                DeliveryMethod = SmtpDeliveryMethod.Network
            };

            await client.SendMailAsync(message, cancellationToken);
        }

        public string ResolveFrontendBaseUrl()
        {
            var fromEnv = Environment.GetEnvironmentVariable("CAMPUSZA_PUBLIC_BASE_URL")
                ?? Environment.GetEnvironmentVariable("CAMPUSZA_FRONTEND_BASE_URL");
            if (!string.IsNullOrWhiteSpace(fromEnv))
                return fromEnv.Trim().TrimEnd('/');

            var explicitConfig = config["App:PublicBaseUrl"] ?? config["Frontend:BaseUrl"];
            if (!string.IsNullOrWhiteSpace(explicitConfig))
                return explicitConfig.Trim().TrimEnd('/');

            var fromRequest = ResolvePublicBaseUrlFromRequest(httpContextAccessor?.HttpContext?.Request);
            if (!string.IsNullOrWhiteSpace(fromRequest))
                return fromRequest;

            var fromConfig = config["ApplicationSettings:frontendBaseUrl"]
                ?? config["ApplicationSettings:baseUrl"];
            if (!string.IsNullOrWhiteSpace(fromConfig))
                return fromConfig.Trim().TrimEnd('/');
            return "";
        }

        private string ResolvePublicBaseUrlFromRequest(HttpRequest? request)
        {
            if (request == null)
                return "";

            var forwardedHost = FirstHeaderValue(request.Headers["X-Forwarded-Host"]);
            if (!string.IsNullOrWhiteSpace(forwardedHost))
            {
                var forwardedProto = FirstHeaderValue(request.Headers["X-Forwarded-Proto"]);
                var scheme = !string.IsNullOrWhiteSpace(forwardedProto) ? forwardedProto : request.Scheme;
                if (IsHttpScheme(scheme))
                    return $"{scheme}://{forwardedHost}".TrimEnd('/');
            }

            var origin = FirstHeaderValue(request.Headers["Origin"]);
            if (TryExtractBaseOrigin(origin, out var originBase))
                return originBase;

            var referer = FirstHeaderValue(request.Headers["Referer"]);
            if (TryExtractBaseOrigin(referer, out var refererBase))
                return refererBase;

            if (request.Host.HasValue && IsHttpScheme(request.Scheme))
            {
                var hostOnly = request.Host.Host;
                if (!IsLocalHost(hostOnly))
                    return $"{request.Scheme}://{request.Host.Value}".TrimEnd('/');

                var configuredFrontend = config["ApplicationSettings:frontendBaseUrl"];
                if (string.IsNullOrWhiteSpace(configuredFrontend))
                    return $"{request.Scheme}://{request.Host.Value}".TrimEnd('/');
            }

            return "";
        }

        private static string FirstHeaderValue(Microsoft.Extensions.Primitives.StringValues values)
        {
            var raw = values.ToString();
            if (string.IsNullOrWhiteSpace(raw))
                return "";
            var comma = raw.IndexOf(',');
            return (comma >= 0 ? raw[..comma] : raw).Trim();
        }

        private static bool IsHttpScheme(string? scheme) =>
            string.Equals(scheme, "http", StringComparison.OrdinalIgnoreCase)
            || string.Equals(scheme, "https", StringComparison.OrdinalIgnoreCase);

        private static bool IsLocalHost(string? host) =>
            string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase)
            || string.Equals(host, "127.0.0.1", StringComparison.OrdinalIgnoreCase)
            || string.Equals(host, "::1", StringComparison.OrdinalIgnoreCase);

        private static bool TryExtractBaseOrigin(string? rawUrl, out string baseOrigin)
        {
            baseOrigin = "";
            if (string.IsNullOrWhiteSpace(rawUrl) || string.Equals(rawUrl, "null", StringComparison.OrdinalIgnoreCase))
                return false;
            if (!Uri.TryCreate(rawUrl.Trim(), UriKind.Absolute, out var uri) || !IsHttpScheme(uri.Scheme))
                return false;
            baseOrigin = uri.GetLeftPart(UriPartial.Authority).TrimEnd('/');
            return !string.IsNullOrWhiteSpace(baseOrigin);
        }
    }
}
