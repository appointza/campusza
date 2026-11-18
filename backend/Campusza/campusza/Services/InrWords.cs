namespace Campusza.Services.Campusza
{
    public static class InrWords
    {
        public static string Format(decimal amount)
        {
            var rounded = decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
            if (rounded < 0)
                rounded = 0;
            var rupees = (long)decimal.Truncate(rounded);
            var paise = (int)decimal.Round((rounded - rupees) * 100, 0, MidpointRounding.AwayFromZero);
            if (paise == 100)
            {
                rupees += 1;
                paise = 0;
            }
            var text = Group(rupees) + " rupees";
            if (paise > 0)
                text += " and " + Group(paise) + " paise";
            return text;
        }

        private static string Group(long value)
        {
            if (value == 0)
                return "zero";
            var crore = value / 10000000;
            value %= 10000000;
            var lakh = value / 100000;
            value %= 100000;
            var thousand = value / 1000;
            value %= 1000;
            var parts = new List<string>();
            if (crore > 0) parts.Add(BelowThousand(crore) + " crore");
            if (lakh > 0) parts.Add(BelowThousand(lakh) + " lakh");
            if (thousand > 0) parts.Add(BelowThousand(thousand) + " thousand");
            if (value > 0) parts.Add(BelowThousand(value));
            return string.Join(" ", parts);
        }

        private static string BelowThousand(long value)
        {
            string[] ones =
            {
                "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
                "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
            };
            string[] tens = { "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety" };
            if (value < 20)
                return ones[value];
            if (value < 100)
            {
                var rest = value % 10;
                return tens[value / 10] + (rest == 0 ? "" : " " + ones[rest]);
            }
            var rem = value % 100;
            return ones[value / 100] + " hundred" + (rem == 0 ? "" : " " + BelowThousand(rem));
        }
    }

    public static class FeeDate
    {
        public static DateTime? Unspecified(DateTime? value)
        {
            if (!value.HasValue || value.Value.Year < 1900)
                return null;
            return DateTime.SpecifyKind(value.Value.Date, DateTimeKind.Unspecified);
        }
    }
}
