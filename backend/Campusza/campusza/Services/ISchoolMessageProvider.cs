namespace Campusza.Services.Campusza
{
    public sealed class SchoolMessage
    {
        public string OrganizationId { get; set; } = "";
        public string Channel { get; set; } = "in-app";
        public string To { get; set; } = "";
        public string Body { get; set; } = "";
    }

    /// <summary>
    /// Outgoing SMS, WhatsApp, and email go through this. The default does not send anything.
    /// </summary>
    public interface ISchoolMessageProvider
    {
        bool DeliversMessages { get; }
        Task SendAsync(SchoolMessage message);
    }

    public sealed class NoOpSchoolMessageProvider : ISchoolMessageProvider
    {
        public bool DeliversMessages => false;
        public Task SendAsync(SchoolMessage message) => Task.CompletedTask;
    }
}
