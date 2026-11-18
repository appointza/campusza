using Campusza.Services.Campusza;
using Xunit;

namespace Campusza.Tests;

public class InrWordsTests
{
    [Fact]
    public void Amount_uses_lakhs_and_paise()
    {
        Assert.Equal("one lakh twenty three thousand four hundred fifty six rupees and seventy eight paise", InrWords.Format(123456.78m));
    }

    [Fact]
    public void Due_date_keeps_the_calendar_day()
    {
        var utc = new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc);
        var stored = FeeDate.Unspecified(utc);
        Assert.NotNull(stored);
        Assert.Equal(DateTimeKind.Unspecified, stored!.Value.Kind);
        Assert.Equal(new DateTime(2026, 6, 1), stored.Value);
    }
}
