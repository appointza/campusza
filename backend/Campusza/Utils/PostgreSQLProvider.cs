
namespace Campusza.Utils
{
    public class PostgreSQLProvider : IDbProvider
    {
        private readonly RequestState _requestState;
        public PostgreSQLProvider(IConfiguration configuration, RequestState requestState)
        {
            _requestState = requestState;   
        }
        public async Task<IDb> GetDb(String? connectionString = null)
        {
            // Every call returns a new IDb with its own pooled NpgsqlConnection, so independent
            // service calls can safely run in parallel (Task.WhenAll) - they never share a connection.
            var configured = await _requestState.GetDBConnectionString();
            IDb db;
            try
            {
                if (connectionString == null)
                {
                    db = new PostgreSQL(configured);
                }
                else
                {
                    db = new PostgreSQL(connectionString);
                }
            }
            catch (Exception)
            {

                throw;
            }
            return db;
        }
    }
}
