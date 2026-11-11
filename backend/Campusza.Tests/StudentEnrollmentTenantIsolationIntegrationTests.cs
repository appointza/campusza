using Campusza;
using Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Campusza.Utils;
using Npgsql;
using Xunit;

namespace Campusza.Tests;

[Trait("Category", "Integration")]
[Trait("Category", "PostgreSQL")]
public class StudentEnrollmentTenantIsolationIntegrationTests
{
    [Fact]
    public async Task SelectTransaction_without_organization_throws()
    {
        var cs = IntegrationPostgresConfig.TryGetConnectionString();
        if (string.IsNullOrWhiteSpace(cs))
            return;

        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();

        var dbProvider = new IntegrationDbProvider(cs);
        var accessor = new Microsoft.AspNetCore.Http.HttpContextAccessor();
        var env = Microsoft.Extensions.Options.Options.Create(new ApplicationEnvironment { postgresqlconnection = cs });
        var requestState = new RequestState(
            accessor,
            env,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<RequestState>.Instance);
        var orgResolver = new OrganizationIdResolver(dbProvider, requestState);
        var parentGuard = new ParentAccessGuard(orgResolver);
        var crypto = new CustomCryptography();
        var studentUsers = new StudentUserService(dbProvider, crypto);
        var studentService = new StudentService(dbProvider, new QueryBuilderProvider(), requestState, studentUsers);
        var admissionNumbers = new AdmissionNumberService(dbProvider, orgResolver);
        var service = new StudentEnrollmentService(
            dbProvider,
            new QueryBuilderProvider(),
            requestState,
            studentService,
            admissionNumbers,
            orgResolver,
            studentUsers,
            parentGuard);

        using var db = await dbProvider.GetDb();
        await db.Connect();

        var ex = await Assert.ThrowsAsync<AppException>(async () =>
            await service.SelectTransaction(db, new StudentEnrollmentSelectReq()));
        Assert.Contains("Organization scope", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Direct_insert_is_blocked()
    {
        var cs = IntegrationPostgresConfig.TryGetConnectionString();
        if (string.IsNullOrWhiteSpace(cs))
            return;

        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(cs, "1");
        await Assert.ThrowsAsync<AppException>(() => service.Insert(new StudentEnrollment()));
    }
}
