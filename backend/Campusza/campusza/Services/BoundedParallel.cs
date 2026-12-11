namespace Campusza.Services.Campusza
{
    /// <summary>
    /// Runs independent lookups in parallel with a small concurrency cap. Each call must open its own
    /// IDb (as the services' public Select/Get methods do): an NpgsqlConnection must never be shared
    /// between concurrent commands.
    /// </summary>
    internal static class BoundedParallel
    {
        public const int DefaultMaxConcurrency = 4;

        public static async Task<List<TResult>> MapAsync<TItem, TResult>(
            IEnumerable<TItem> items,
            Func<TItem, Task<TResult>> work,
            int maxConcurrency = DefaultMaxConcurrency)
        {
            var list = items.ToList();
            if (list.Count == 0) return new List<TResult>();
            if (list.Count == 1) return new List<TResult> { await work(list[0]) };

            using var gate = new SemaphoreSlim(Math.Max(1, maxConcurrency));
            var tasks = list.Select(async item =>
            {
                await gate.WaitAsync();
                try { return await work(item); }
                finally { gate.Release(); }
            }).ToList();
            return (await Task.WhenAll(tasks)).ToList();
        }
    }
}
