using System.Reflection;
using PdfSharpCore.Fonts;

namespace Campusza.Services.Campusza
{
    /// <summary>
    /// Font setup for PDFs (fee receipts). PdfSharpCore has no fonts of its own and "Arial" does not exist on
    /// Linux servers, so receipts failed there. Every font request resolves to DejaVu Sans, which is embedded
    /// in the assembly (Fonts/DejaVuSans*.ttf, Bitstream Vera licence, see Fonts/LICENSE-DejaVu.txt) and
    /// covers the rupee sign. If the embedded files are missing, common system fonts are used instead.
    /// </summary>
    public static class PdfFonts
    {
        public const string Family = "DejaVu Sans";
        private static readonly object Gate = new();
        private static bool configured;

        public static void EnsureConfigured()
        {
            if (configured) return;
            lock (Gate)
            {
                if (configured) return;
                if (GlobalFontSettings.FontResolver is not CampuszaFontResolver)
                    GlobalFontSettings.FontResolver = new CampuszaFontResolver();
                configured = true;
            }
        }

        private sealed class CampuszaFontResolver : IFontResolver
        {
            private const string Regular = "DejaVuSans";
            private const string Bold = "DejaVuSans-Bold";
            private static readonly Dictionary<string, byte[]> Cache = new(StringComparer.OrdinalIgnoreCase);

            public string DefaultFontName => Family;

            public FontResolverInfo ResolveTypeface(string familyName, bool isBold, bool isItalic)
            {
                // One family for everything; italic is simulated.
                return new FontResolverInfo(isBold ? Bold : Regular, false, isItalic);
            }

            public byte[] GetFont(string faceName)
            {
                lock (Cache)
                {
                    if (Cache.TryGetValue(faceName, out var cached)) return cached;
                    var bytes = LoadEmbedded(faceName) ?? LoadFromSystem(faceName == Bold)
                        ?? throw new InvalidOperationException(
                            "No font available for PDF receipts. Install fonts-dejavu-core (Linux) or keep the embedded Fonts folder.");
                    Cache[faceName] = bytes;
                    return bytes;
                }
            }

            private static byte[]? LoadEmbedded(string faceName)
            {
                var assembly = typeof(PdfFonts).Assembly;
                var name = assembly.GetManifestResourceNames()
                    .FirstOrDefault(n => n.EndsWith("." + faceName + ".ttf", StringComparison.OrdinalIgnoreCase));
                if (name == null) return null;
                using var stream = assembly.GetManifestResourceStream(name);
                if (stream == null) return null;
                using var memory = new MemoryStream();
                stream.CopyTo(memory);
                return memory.ToArray();
            }

            private static byte[]? LoadFromSystem(bool bold)
            {
                var candidates = bold
                    ? new[]
                    {
                        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                        "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
                        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
                        @"C:\Windows\Fonts\arialbd.ttf",
                    }
                    : new[]
                    {
                        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                        "/usr/share/fonts/dejavu/DejaVuSans.ttf",
                        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
                        @"C:\Windows\Fonts\arial.ttf",
                    };
                foreach (var path in candidates)
                {
                    try
                    {
                        if (File.Exists(path)) return File.ReadAllBytes(path);
                    }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
                return null;
            }
        }
    }
}
