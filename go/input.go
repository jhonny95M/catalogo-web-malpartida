package main

import (
	"encoding/json"
	"math"
	"slices"
	"strconv"
	"strings"
	"unicode"
)

// Input checks with the same semantics as the JavaScript reference actions. Request bodies are decoded into
// map[string]any, []any, string, json.Number, bool or nil.

// maxSafeInteger is JavaScript's Number.MAX_SAFE_INTEGER.
const maxSafeInteger = 9_007_199_254_740_991.0

// field is the property of a JSON object; present is false when the value is not an object or lacks it
// (a JSON null is present).
func field(value any, name string) (property any, present bool) {
	object, ok := value.(map[string]any)
	if !ok {
		return nil, false
	}
	property, present = object[name]
	return property, present
}

// get is field without the presence flag: a missing property reads as nil, like undefined does in JavaScript.
func get(value any, name string) any {
	property, _ := field(value, name)
	return property
}

func isJSSpace(r rune) bool { return unicode.IsSpace(r) || r == '\uFEFF' }

// text is typeof value === 'string' ? value.trim().slice(0, max) : ”, counting Unicode scalar values.
func text(value any, max int) string {
	s, ok := value.(string)
	if !ok {
		return ""
	}
	s = strings.TrimFunc(s, isJSSpace)
	count := 0
	for i := range s {
		if count == max {
			return s[:i]
		}
		count++
	}
	return s
}

// number is the value when it is a finite JSON number.
func number(value any) (float64, bool) {
	n, ok := value.(json.Number)
	if !ok {
		return 0, false
	}
	// Out-of-range numbers come back as ±Inf (or 0) with ErrRange, like JSON.parse would read them.
	f, err := strconv.ParseFloat(string(n), 64)
	if err != nil {
		if numErr, isNumErr := err.(*strconv.NumError); !isNumErr || numErr.Err != strconv.ErrRange {
			return 0, false
		}
	}
	if math.IsInf(f, 0) || math.IsNaN(f) {
		return 0, false
	}
	return f, true
}

// integer is the value when it is a JSON number that Number.isInteger accepts.
func integer(value any) (float64, bool) {
	n, ok := number(value)
	if !ok || math.Floor(n) != n {
		return 0, false
	}
	return n, true
}

// intIn is an integer within min..=max, like the reference's isInt helper.
func intIn(value any, min, max float64) (int64, bool) {
	n, ok := integer(value)
	if !ok || n < min || n > max {
		return 0, false
	}
	return int64(n), true
}

// oneOf is the string value when it is one of allowed.
func oneOf(value any, allowed []string) (string, bool) {
	s, ok := value.(string)
	if !ok || !slices.Contains(allowed, s) {
		return "", false
	}
	return s, true
}

// array is the items of a JSON array.
func array(value any) ([]any, bool) {
	items, ok := value.([]any)
	return items, ok
}

// jsNumber is JavaScript's Number(text) for a route parameter, NaN when it isn't numeric.
func jsNumber(s string) float64 {
	s = strings.TrimFunc(s, isJSSpace)
	if s == "" {
		return 0
	}

	if len(s) >= 2 {
		radix := map[string]int{"0x": 16, "0o": 8, "0b": 2}[strings.ToLower(s[:2])]
		if radix != 0 {
			n, err := strconv.ParseUint(s[2:], radix, 64)
			if err != nil {
				return math.NaN()
			}
			return float64(n)
		}
	}

	for _, c := range s {
		if !(c >= '0' && c <= '9') && !strings.ContainsRune(".eE+-", c) {
			return math.NaN()
		}
	}
	n, err := strconv.ParseFloat(s, 64)
	if err != nil {
		if numErr, ok := err.(*strconv.NumError); ok && numErr.Err == strconv.ErrRange {
			return n
		}
		return math.NaN()
	}
	return n
}
