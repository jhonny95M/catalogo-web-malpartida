package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"
)

// maxBodyBytes matches express.json()'s default limit.
const maxBodyBytes = 100 * 1024

// actionError is why an action did not complete, answered like the reference's { ok: false, error } results.
type actionError struct {
	status  int
	message string
}

func (e *actionError) Error() string { return e.message }

func invalid(message string) error { return &actionError{http.StatusBadRequest, message} }

// internalFailure is where the reference would throw a TypeError outside its try block.
func internalFailure() error {
	return &actionError{http.StatusInternalServerError, "Error interno del servidor."}
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

type errorBody struct {
	Ok    bool   `json:"ok"`
	Error string `json:"error"`
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, errorBody{Ok: false, Error: message})
}

func writeNotFound(w http.ResponseWriter) {
	writeError(w, http.StatusNotFound, "Recurso no encontrado.")
}

func writeInternalError(w http.ResponseWriter) {
	writeError(w, http.StatusInternalServerError, "Error interno del servidor.")
}

// isoTimestamp has the shape of JavaScript's Date#toISOString(), for example 2026-12-02T15:04:05.123Z.
func isoTimestamp(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05.000Z")
}

// readBody returns the request body as the Express reference sees it: nil unless it is a JSON object or array.
// Malformed JSON, or JSON that is neither an object nor an array, is answered like express.json() in strict mode.
func readBody(w http.ResponseWriter, r *http.Request) (body any, ok bool) {
	tooLarge := func() (any, bool) {
		writeError(w, http.StatusRequestEntityTooLarge, "Solicitud demasiado grande.")
		return nil, false
	}
	if r.ContentLength > maxBodyBytes {
		return tooLarge()
	}

	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	if err != nil {
		var maxBytes *http.MaxBytesError
		if errors.As(err, &maxBytes) {
			return tooLarge()
		}
		writeError(w, http.StatusBadRequest, "Solicitud no válida.")
		return nil, false
	}

	if !isJSON(r) {
		return nil, true
	}

	trimmed := bytes.TrimLeft(raw, " \t\n\r\f")
	if len(trimmed) == 0 {
		return nil, true
	}
	if trimmed[0] != '{' && trimmed[0] != '[' {
		writeError(w, http.StatusBadRequest, "Solicitud no válida.")
		return nil, false
	}
	if !json.Valid(raw) {
		writeError(w, http.StatusBadRequest, "Solicitud no válida.")
		return nil, false
	}

	// Numbers stay json.Number so huge values become ±Inf (like JSON.parse) instead of a decode error.
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if err := decoder.Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "Solicitud no válida.")
		return nil, false
	}
	return body, true
}

func isJSON(r *http.Request) bool {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil {
		return false
	}
	mediaType = strings.ToLower(mediaType)
	return mediaType == "application/json" || strings.HasSuffix(mediaType, "+json")
}

// writeAction answers an API write: the action's result as JSON, or its { ok: false, error } failure.
func writeAction(w http.ResponseWriter, r *http.Request, action func(body any) (any, error)) {
	body, ok := readBody(w, r)
	if !ok {
		return
	}

	result, err := action(body)
	if err != nil {
		var failure *actionError
		if errors.As(err, &failure) {
			writeError(w, failure.status, failure.message)
			return
		}
		panic(err)
	}
	writeJSON(w, http.StatusOK, result)
}
