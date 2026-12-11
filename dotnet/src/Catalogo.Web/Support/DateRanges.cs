namespace Catalogo.Web.Support;

/// <summary>The range a dashboard shows; serialized as <c>{ key, from, to, bucket }</c>.</summary>
public sealed record DateRange(string Key, string From, string To, string Bucket);

/// <summary>
/// Dashboard date ranges, ported from the reference's <c>domain/date-range.ts</c>. Dates travel as <c>YYYY-MM-DD</c>
/// strings and are computed on a UTC day count, as the reference does with <c>Date.UTC</c>.
/// </summary>
public static class DateRanges
{
    public const string TimeZoneId = "America/Lima";
    private const long MaxCustomDays = 366;

    private static readonly string[] Weekdays = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
    private static readonly string[] Months =
        ["ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "set.", "oct.", "nov.", "dic."];

    private static readonly TimeZoneInfo Lima = TimeZoneInfo.FindSystemTimeZoneById(TimeZoneId);

    public static DateTime NowInLima(TimeProvider clock) => TimeZoneInfo.ConvertTime(clock.GetUtcNow(), Lima).DateTime;

    public static string TodayInLima(TimeProvider clock) => NowInLima(clock).ToString("yyyy-MM-dd");

    /// <summary>Resolves the <c>range</c>, <c>from</c> and <c>to</c> query values like the reference's <c>resolveRange</c>.</summary>
    public static DateRange Resolve(string? range, string? from, string? to, string today)
    {
        switch (range)
        {
            case "custom":
            {
                var start = from is not null && IsValidDate(from) ? from : StartOfMonth(today);
                var end = to is not null && IsValidDate(to) ? to : today;
                if (string.CompareOrdinal(start, end) > 0)
                {
                    (start, end) = (end, start);
                }
                if (DaysBetween(start, end) > MaxCustomDays)
                {
                    start = AddDays(end, -MaxCustomDays);
                }
                var span = DaysBetween(start, end);
                var bucket = span <= 31 ? "day" : span <= 180 ? "week" : "month";
                return new DateRange("custom", start, end, bucket);
            }
            case "month":
                return new DateRange("month", StartOfMonth(today), EndOfMonth(today), "week");
            default:
            {
                var start = StartOfWeek(today);
                return new DateRange("week", start, AddDays(start, 6), "day");
            }
        }
    }

    /// <summary>Same number of elapsed days, immediately before the range (to-date comparison).</summary>
    public static (string From, string To) PreviousPeriod(DateRange range, string today)
    {
        var effectiveEnd = string.CompareOrdinal(range.To, today) < 0 ? range.To : today;
        var length = Math.Max(DaysBetween(range.From, effectiveEnd), 0) + 1;
        var to = AddDays(range.From, -1);
        return (AddDays(to, -(length - 1)), to);
    }

    public static List<string> BucketKeys(DateRange range)
    {
        var keys = new List<string>();
        for (var date = range.From; string.CompareOrdinal(date, range.To) <= 0; date = AddDays(date, 1))
        {
            var key = BucketKey(date, range.Bucket);
            if (keys.Count == 0 || keys[^1] != key)
            {
                keys.Add(key);
            }
        }
        return keys;
    }

    /// <summary>The <c>es-PE</c> labels <c>Intl.DateTimeFormat</c> gives the reference: <c>lun 7</c>, <c>Sem 7 dic.</c>, <c>dic. 26</c>.</summary>
    public static string BucketLabel(string key, string bucket)
    {
        var days = Parse(key);
        var (year, month, day) = CivilFromDays(days);
        var monthName = Months[month - 1];
        return bucket switch
        {
            "day" => $"{Weekdays[WeekdayFromMonday(days)]} {day}",
            "week" => $"Sem {day} {monthName}",
            _ => $"{monthName} {Mod(year, 100):00}",
        };
    }

    private static string BucketKey(string date, string bucket) => bucket switch
    {
        "day" => date,
        "week" => StartOfWeek(date),
        _ => StartOfMonth(date),
    };

    /// <summary><c>/^\d{4}-\d{2}-\d{2}$/</c> plus a round trip through <c>Date.UTC</c>, which maps years 0–99 to 19xx.</summary>
    private static bool IsValidDate(string value)
    {
        var shape = value.Length == 10
            && value[4] == '-'
            && value[7] == '-'
            && value.Select((c, i) => i is 4 or 7 || char.IsAsciiDigit(c)).All(ok => ok);

        return shape && Format(Parse(value)) == value;
    }

    /// <summary>Days since 1970-01-01 for a <c>YYYY-MM-DD</c> string, normalizing overflow like <c>Date.UTC</c>.</summary>
    private static long Parse(string date)
    {
        var parts = date.Split('-').Select(part => long.TryParse(part, out var n) ? n : 0).ToArray();
        var year = parts.Length > 0 ? parts[0] : 0;
        var month = parts.Length > 1 ? parts[1] : 1;
        var day = parts.Length > 2 ? parts[2] : 1;
        if (year is >= 0 and <= 99)
        {
            year += 1900;
        }
        year += FloorDiv(month - 1, 12);
        month = Mod(month - 1, 12) + 1;
        return DaysFromCivil(year, month, 1) + day - 1;
    }

    private static string Format(long days)
    {
        var (year, month, day) = CivilFromDays(days);
        return $"{year:0000}-{month:00}-{day:00}";
    }

    private static string AddDays(string date, long days) => Format(Parse(date) + days);

    private static long DaysBetween(string from, string to) => Parse(to) - Parse(from);

    private static string StartOfWeek(string date) => AddDays(date, -WeekdayFromMonday(Parse(date)));

    private static string StartOfMonth(string date) => $"{date[..8]}01";

    private static string EndOfMonth(string date)
    {
        var (year, month, _) = CivilFromDays(Parse(date));
        var (nextYear, nextMonth) = month == 12 ? (year + 1, 1L) : (year, month + 1);
        return Format(DaysFromCivil(nextYear, nextMonth, 1) - 1);
    }

    /// <summary>0 for Monday through 6 for Sunday; 1970-01-01 was a Thursday.</summary>
    private static int WeekdayFromMonday(long days) => (int)Mod(days + 3, 7);

    /// <summary>Howard Hinnant's <c>days_from_civil</c> for the proleptic Gregorian calendar.</summary>
    private static long DaysFromCivil(long year, long month, long day)
    {
        year = month <= 2 ? year - 1 : year;
        var era = FloorDiv(year, 400);
        var yoe = year - era * 400;
        var mp = (month + 9) % 12;
        var doy = (153 * mp + 2) / 5 + day - 1;
        var doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        return era * 146_097 + doe - 719_468;
    }

    private static (long Year, int Month, int Day) CivilFromDays(long days)
    {
        var z = days + 719_468;
        var era = FloorDiv(z, 146_097);
        var doe = z - era * 146_097;
        var yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        var doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        var mp = (5 * doy + 2) / 153;
        var day = (int)(doy - (153 * mp + 2) / 5 + 1);
        var month = (int)(mp < 10 ? mp + 3 : mp - 9);
        var year = yoe + era * 400 + (month <= 2 ? 1 : 0);
        return (year, month, day);
    }

    private static long FloorDiv(long a, long b) => a / b - (a % b != 0 && (a < 0) != (b < 0) ? 1 : 0);

    private static long Mod(long a, long b) => ((a % b) + b) % b;
}
