//! Input checks with the same semantics as the JavaScript reference actions.

use serde_json::Value;

/// JavaScript's `Number.MAX_SAFE_INTEGER`.
pub const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;

/// `typeof value === 'string' ? value.trim().slice(0, max) : ''`.
pub fn text(value: Option<&Value>, max: usize) -> String {
    match value {
        Some(Value::String(text)) => text.trim().chars().take(max).collect(),
        _ => String::new(),
    }
}

/// The value when it is a JSON number that `Number.isInteger` accepts.
pub fn integer(value: Option<&Value>) -> Option<f64> {
    let number = value?.as_f64()?;

    (number.is_finite() && number.fract() == 0.0).then_some(number)
}

/// An integer within `min..=max`, like the reference's `isInt` helper.
pub fn int_in(value: Option<&Value>, min: f64, max: f64) -> Option<i64> {
    integer(value)
        .filter(|number| (min..=max).contains(number))
        .map(|number| number as i64)
}

/// The string value when it is one of `allowed`.
pub fn one_of<'a>(value: Option<&Value>, allowed: &[&'a str]) -> Option<&'a str> {
    let text = value?.as_str()?;

    allowed.iter().copied().find(|candidate| *candidate == text)
}

/// JavaScript's `Number(text)` for a route parameter, `NaN` when it isn't numeric.
pub fn js_number(text: &str) -> f64 {
    let text = text.trim();
    if text.is_empty() {
        return 0.0;
    }

    let radix = match text.get(..2).map(str::to_ascii_lowercase).as_deref() {
        Some("0x") => Some(16),
        Some("0o") => Some(8),
        Some("0b") => Some(2),
        _ => None,
    };
    if let Some(radix) = radix {
        return u64::from_str_radix(&text[2..], radix).map_or(f64::NAN, |number| number as f64);
    }

    let is_numeric = text
        .chars()
        .all(|c| c.is_ascii_digit() || matches!(c, '.' | 'e' | 'E' | '+' | '-'));
    if !is_numeric {
        return f64::NAN;
    }

    text.parse().unwrap_or(f64::NAN)
}

/// The first value of `name` in a query string, parsed like Express 5's default `querystring` parser.
pub fn query_param(query: Option<&str>, name: &str) -> Option<String> {
    query?
        .split('&')
        .filter(|pair| !pair.is_empty())
        .map(|pair| pair.split_once('=').unwrap_or((pair, "")))
        .find(|(key, _)| unescape(key) == name)
        .map(|(_, value)| unescape(value))
}

/// `+` as a space and lenient percent-decoding: malformed escapes stay as written.
fn unescape(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = |at: usize| bytes.get(at).and_then(|b| (*b as char).to_digit(16));
        match (bytes[i], hex(i + 1), hex(i + 2)) {
            (b'%', Some(high), Some(low)) => {
                decoded.push((high * 16 + low) as u8);
                i += 3;
            }
            (b'+', _, _) => {
                decoded.push(b' ');
                i += 1;
            }
            (byte, _, _) => {
                decoded.push(byte);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&decoded).into_owned()
}
