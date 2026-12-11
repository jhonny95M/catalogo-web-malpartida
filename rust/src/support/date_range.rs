//! Dashboard date ranges, ported from the reference's `domain/date-range.ts`.
//!
//! Dates travel as `YYYY-MM-DD` strings and are computed on a UTC day count, exactly as the
//! reference does with `Date.UTC`, so string comparison and day arithmetic match it.

use serde::Serialize;

pub const TIME_ZONE: &str = "America/Lima";
const MAX_CUSTOM_DAYS: i64 = 366;

const WEEKDAYS: [&str; 7] = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
const MONTHS: [&str; 12] = [
    "ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "set.", "oct.", "nov.", "dic.",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Bucket {
    Day,
    Week,
    Month,
}

impl Bucket {
    /// The unit PostgreSQL's `date_trunc` takes.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Day => "day",
            Self::Week => "week",
            Self::Month => "month",
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct DateRange {
    pub key: &'static str,
    pub from: String,
    pub to: String,
    pub bucket: Bucket,
}

/// The day before a range, covering as many days as have elapsed in it so far.
pub struct PreviousPeriod {
    pub from: String,
    pub to: String,
}

/// Today's calendar date in Lima, read through `laravel::now()` so tests can move the clock.
pub fn today_in_lima() -> laravel::Result<String> {
    Ok(laravel::now().in_tz(TIME_ZONE)?.date().strftime("%Y-%m-%d").to_string())
}

/// Resolves the `range`, `from` and `to` query values like the reference's `resolveRange`.
pub fn resolve(range: Option<&str>, from: Option<&str>, to: Option<&str>, today: &str) -> DateRange {
    match range {
        Some("custom") => {
            let mut from = from
                .filter(|d| is_valid_date(d))
                .map_or_else(|| start_of_month(today), str::to_string);
            let mut to = to
                .filter(|d| is_valid_date(d))
                .map_or_else(|| today.to_string(), str::to_string);
            if from > to {
                std::mem::swap(&mut from, &mut to);
            }
            if days_between(&from, &to) > MAX_CUSTOM_DAYS {
                from = add_days(&to, -MAX_CUSTOM_DAYS);
            }
            let span = days_between(&from, &to);
            let bucket = match span {
                ..=31 => Bucket::Day,
                32..=180 => Bucket::Week,
                _ => Bucket::Month,
            };
            DateRange {
                key: "custom",
                from,
                to,
                bucket,
            }
        }
        Some("month") => DateRange {
            key: "month",
            from: start_of_month(today),
            to: end_of_month(today),
            bucket: Bucket::Week,
        },
        _ => {
            let from = start_of_week(today);
            DateRange {
                key: "week",
                to: add_days(&from, 6),
                from,
                bucket: Bucket::Day,
            }
        }
    }
}

/// Same number of elapsed days, immediately before the range (to-date comparison).
pub fn previous_period(range: &DateRange, today: &str) -> PreviousPeriod {
    let effective_end = if range.to.as_str() < today {
        range.to.as_str()
    } else {
        today
    };
    let length = days_between(&range.from, effective_end).max(0) + 1;
    let to = add_days(&range.from, -1);

    PreviousPeriod {
        from: add_days(&to, -(length - 1)),
        to,
    }
}

pub fn bucket_keys(range: &DateRange) -> Vec<String> {
    let mut keys: Vec<String> = Vec::new();
    let mut date = range.from.clone();
    while date <= range.to {
        let key = bucket_key(&date, range.bucket);
        if keys.last() != Some(&key) {
            keys.push(key);
        }
        date = add_days(&date, 1);
    }
    keys
}

/// The `es-PE` labels `Intl.DateTimeFormat` gives the reference: `lun 7`, `Sem 7 dic.`, `dic. 26`.
pub fn bucket_label(key: &str, bucket: Bucket) -> String {
    let (year, month, day) = civil_from_days(parse(key));
    let month_name = MONTHS[(month - 1) as usize];
    match bucket {
        Bucket::Day => format!("{} {day}", WEEKDAYS[weekday_from_monday(parse(key)) as usize]),
        Bucket::Week => format!("Sem {day} {month_name}"),
        Bucket::Month => format!("{month_name} {:02}", year.rem_euclid(100)),
    }
}

fn bucket_key(date: &str, bucket: Bucket) -> String {
    match bucket {
        Bucket::Day => date.to_string(),
        Bucket::Week => start_of_week(date),
        Bucket::Month => start_of_month(date),
    }
}

/// `/^\d{4}-\d{2}-\d{2}$/` plus a round trip through `Date.UTC`, which maps years 0–99 to 19xx.
fn is_valid_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    let shape = bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit());

    shape && format(parse(value)) == value
}

/// Days since 1970-01-01 for a `YYYY-MM-DD` string, normalizing overflow like `Date.UTC`.
fn parse(date: &str) -> i64 {
    let mut parts = date.split('-').map(|part| part.parse::<i64>().unwrap_or(0));
    let (mut year, month, day) = (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(1),
        parts.next().unwrap_or(1),
    );
    if (0..=99).contains(&year) {
        year += 1900;
    }
    let year = year + (month - 1).div_euclid(12);
    let month = (month - 1).rem_euclid(12) + 1;

    days_from_civil(year, month, 1) + day - 1
}

fn format(days: i64) -> String {
    let (year, month, day) = civil_from_days(days);
    format!("{year:04}-{month:02}-{day:02}")
}

fn add_days(date: &str, days: i64) -> String {
    format(parse(date) + days)
}

fn days_between(from: &str, to: &str) -> i64 {
    parse(to) - parse(from)
}

fn start_of_week(date: &str) -> String {
    add_days(date, -weekday_from_monday(parse(date)))
}

fn start_of_month(date: &str) -> String {
    format!("{}01", &date[..8])
}

fn end_of_month(date: &str) -> String {
    let (year, month, _) = civil_from_days(parse(date));
    let next = if month == 12 { (year + 1, 1) } else { (year, month + 1) };
    format(days_from_civil(next.0, next.1, 1) - 1)
}

/// 0 for Monday through 6 for Sunday; 1970-01-01 was a Thursday.
fn weekday_from_monday(days: i64) -> i64 {
    (days + 3).rem_euclid(7)
}

/// Howard Hinnant's `days_from_civil` for the proleptic Gregorian calendar.
fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let year = if month <= 2 { year - 1 } else { year };
    let era = year.div_euclid(400);
    let yoe = year - era * 400;
    let mp = (month + 9) % 12;
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    (year, month, day)
}
