package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// shop holds what the actions share: the database, the clock and the logger.
type shop struct {
	db     *pgxpool.Pool
	now    func() time.Time
	logger *slog.Logger
}

var saleUnits = []string{"Unidad", "Paquete", "Caja"}

// rejected is a business rule failure raised inside a transaction so the transaction rolls back.
type rejected struct{ message string }

func (e *rejected) Error() string { return e.message }

func reject(format string, args ...any) error { return &rejected{fmt.Sprintf(format, args...)} }

// inTransaction runs work in one transaction. A rejection keeps its message; any other failure is logged and
// hidden behind fallback, like the reference's catch blocks.
func inTransaction[T any](s *shop, ctx context.Context, fallback string, work func(tx pgx.Tx) (T, error)) (T, error) {
	var zero T
	result, err := func() (T, error) {
		tx, err := s.db.Begin(ctx)
		if err != nil {
			return zero, err
		}
		defer func() { _ = tx.Rollback(context.WithoutCancel(ctx)) }()

		result, err := work(tx)
		if err != nil {
			return zero, err
		}
		return result, tx.Commit(ctx)
	}()
	if err == nil {
		return result, nil
	}

	var failure *rejected
	if errors.As(err, &failure) {
		return zero, invalid(failure.message)
	}
	s.logger.Error(fallback, "error", err)
	return zero, invalid(fallback)
}

// unitFactor is how many base units one unit holds, like the reference's unitFactor.
func unitFactor(packSize, boxSize int32, unit string) int32 {
	switch unit {
	case "Paquete":
		return packSize
	case "Caja":
		return boxSize
	default:
		return 1
	}
}

// toInt32 fails the transaction for an id or quantity the reference accepted but PostgreSQL's integer columns
// would refuse.
func toInt32(value int64) (int32, error) {
	if value < math.MinInt32 || value > math.MaxInt32 {
		return 0, fmt.Errorf("%d is out of range for an integer column", value)
	}
	return int32(value), nil
}

// roundMoney rounds half away from zero to cents, like Math.round on positive amounts.
func roundMoney(value float64) float64 { return math.Round(value*100) / 100 }

// fixedMoney is value.toFixed(2) stored as a numeric: always two decimals (3.00, not 3). Bind it as $n::text::numeric.
func fixedMoney(value float64) string { return strconv.FormatFloat(value, 'f', 2, 64) }
