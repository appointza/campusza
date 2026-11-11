using Campusza.Models;
using Campusza.Services.Campusza;
using Campusza.Utils;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Campusza.Tests;

internal sealed class IntegrationDbProvider : IDbProvider
{
    private readonly string _connectionString;

    public IntegrationDbProvider(string connectionString) => _connectionString = connectionString;

    public Task<IDb> GetDb(string? connectionString = null) =>
        Task.FromResult<IDb>(new PostgreSQL(connectionString ?? _connectionString));
}

internal static class EnrollmentIntegrationTestHost
{
    public static StudentEnrollmentService CreateEnrollmentService(
        string connectionString, string organizationId, string? staffEmail = null)
    {
        var env = Options.Create(new ApplicationEnvironment { postgresqlconnection = connectionString });
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        var requestState = new RequestState(accessor, env, NullLogger<RequestState>.Instance);

        requestState.SetUserContext(new UsersContext
        {
            organisationid = long.TryParse(organizationId, out var orgLong) ? orgLong : 0,
            useremail = staffEmail ?? "",
        });

        IDbProvider dbProvider = new IntegrationDbProvider(connectionString);
        var queryBuilder = new QueryBuilderProvider();
        var orgResolver = new OrganizationIdResolver(dbProvider, requestState);
        var cryptography = new CustomCryptography();
        var studentUsers = new StudentUserService(dbProvider, cryptography);
        var studentService = new StudentService(dbProvider, queryBuilder, requestState, studentUsers);
        var admissionNumbers = new AdmissionNumberService(dbProvider, orgResolver);
        var parentAccessGuard = new ParentAccessGuard(orgResolver);

        return new StudentEnrollmentService(
            dbProvider,
            queryBuilder,
            requestState,
            studentService,
            admissionNumbers,
            orgResolver,
            studentUsers,
            parentAccessGuard);
    }
}
