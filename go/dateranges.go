package main

import (
	"fmt"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata" // America/Lima without relying on the host's zoneinfo (Windows has none).
)

// Dashboard date ranges, ported from the reference's domain/date-range.ts. Dates travel as YYYY-MM-DD strings and
// are computed on a UTC day count, as the reference does with Date.UTC.

// dateRange is the range a dashboard shows.
type dateRange struct {
	Key    string `json:"key"`
	From   string `json:"from"`
	To     string `json:"to"`
	Bucket string `json:"bucket"`
}

const maxCustomDays = 366

var (
	lima     = mustLoadLocation("America/Lima")
	weekdays = []string{"lun", "mar", "mié", "jue", "vie", "sáb", "dom"}
	months   = []string{"ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "set.", "oct.", "nov.", "dic."}
)

func mustLoadLocation(name string) *time.Location {
	location, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return location
}

func todayInLima(now time.Time) string { return now.In(lima).Format("2006-01-02") }

// resolveRange resolves the range, from and to query values like the reference's resolveRange.
func resolveRange(rangeKey, from, to, today string) dateRange {
	switch rangeKey {
	case "custom":
		start := startOfMonth(today)
		if isValidDate(from) {
			start = from
		}
		end := today
		if isValidDate(to) {
			end = to
		}
		if start > end {
			start, end = end, start
		}
		if daysBetween(start, end) > maxCustomDays {
			start = addDays(end, -maxCustomDays)
		}
		span := daysBetween(start, end)
		bucket := "month"
		if span <= 31 {
			bucket = "day"
		} else if span <= 180 {
			bucket = "week"
		}
		return dateRange{"custom", start, end, bucket}
	case "month":
		return dateRange{"month", startOfMonth(today), endOfMonth(today), "week"}
	default:
		start := startOfWeek(today)
		return dateRange{"week", start, addDays(start, 6), "day"}
	}
}

// previousPeriod is the same number of elapsed days immediately before the range (to-date comparison).
func previousPeriod(r dateRange, today string) (from, to string) {
	effectiveEnd := min(r.To, today)
	length := max(daysBetween(r.From, effectiveEnd), 0) + 1
	to = addDays(r.From, -1)
	return addDays(to, -(length - 1)), to
}

func bucketKeys(r dateRange) []string {
	var keys []string
	for date := r.From; date <= r.To; date = addDays(date, 1) {
		key := bucketKey(date, r.Bucket)
		if len(keys) == 0 || keys[len(keys)-1] != key {
			keys = append(keys, key)
		}
	}
	return keys
}

// bucketLabel is the es-PE label Intl.DateTimeFormat gives the reference: lun 7, Sem 7 dic., dic. 26.
func bucketLabel(key, bucket string) string {
	days := parseDate(key)
	year, month, day := civilFromDays(days)
	monthName := months[month-1]
	switch bucket {
	case "day":
		return fmt.Sprintf("%s %d", weekdays[weekdayFromMonday(days)], day)
	case "week":
		return fmt.Sprintf("Sem %d %s", day, monthName)
	default:
		return fmt.Sprintf("%s %02d", monthName, mod(year, 100))
	}
}

func bucketKey(date, bucket string) string {
	switch bucket {
	case "day":
		return date
	case "week":
		return startOfWeek(date)
	default:
		return startOfMonth(date)
	}
}

// isValidDate is /^\d{4}-\d{2}-\d{2}$/ plus a round trip through Date.UTC, which maps years 0–99 to 19xx.
func isValidDate(value string) bool {
	if len(value) != 10 || value[4] != '-' || value[7] != '-' {
		return false
	}
	for i, c := range []byte(value) {
		if i != 4 && i != 7 && (c < '0' || c > '9') {
			return false
		}
	}
	return formatDate(parseDate(value)) == value
}

// parseDate is the days since 1970-01-01 for a YYYY-MM-DD string, normalizing overflow like Date.UTC.
func parseDate(date string) int64 {
	parts := strings.Split(date, "-")
	part := func(i int, fallback int64) int64 {
		if i >= len(parts) {
			return fallback
		}
		n, err := strconv.ParseInt(parts[i], 10, 64)
		if err != nil {
			return 0
		}
		return n
	}
	year, month, day := part(0, 0), part(1, 1), part(2, 1)
	if year >= 0 && year <= 99 {
		year += 1900
	}
	year += floorDiv(month-1, 12)
	month = mod(month-1, 12) + 1
	return daysFromCivil(year, month, 1) + day - 1
}

func formatDate(days int64) string {
	year, month, day := civilFromDays(days)
	return fmt.Sprintf("%04d-%02d-%02d", year, month, day)
}

func addDays(date string, days int64) string { return formatDate(parseDate(date) + days) }

func daysBetween(from, to string) int64 { return parseDate(to) - parseDate(from) }

func startOfWeek(date string) string { return addDays(date, -weekdayFromMonday(parseDate(date))) }

func startOfMonth(date string) string { return date[:8] + "01" }

func endOfMonth(date string) string {
	year, month, _ := civilFromDays(parseDate(date))
	if month == 12 {
		return formatDate(daysFromCivil(year+1, 1, 1) - 1)
	}
	return formatDate(daysFromCivil(year, month+1, 1) - 1)
}

// weekdayFromMonday is 0 for Monday through 6 for Sunday; 1970-01-01 was a Thursday.
func weekdayFromMonday(days int64) int64 { return mod(days+3, 7) }

// daysFromCivil is Howard Hinnant's days_from_civil for the proleptic Gregorian calendar.
func daysFromCivil(year, month, day int64) int64 {
	if month <= 2 {
		year--
	}
	era := floorDiv(year, 400)
	yoe := year - era*400
	mp := (month + 9) % 12
	doy := (153*mp+2)/5 + day - 1
	doe := yoe*365 + yoe/4 - yoe/100 + doy
	return era*146_097 + doe - 719_468
}

func civilFromDays(days int64) (year, month, day int64) {
	z := days + 719_468
	era := floorDiv(z, 146_097)
	doe := z - era*146_097
	yoe := (doe - doe/1460 + doe/36_524 - doe/146_096) / 365
	doy := doe - (365*yoe + yoe/4 - yoe/100)
	mp := (5*doy + 2) / 153
	day = doy - (153*mp+2)/5 + 1
	month = mp + 3
	if mp >= 10 {
		month = mp - 9
	}
	year = yoe + era*400
	if month <= 2 {
		year++
	}
	return year, month, day
}

func floorDiv(a, b int64) int64 {
	q := a / b
	if a%b != 0 && (a < 0) != (b < 0) {
		q--
	}
	return q
}

func mod(a, b int64) int64 { return ((a % b) + b) % b }
