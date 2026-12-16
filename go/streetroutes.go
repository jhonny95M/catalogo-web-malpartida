package main

import (
	"context"
	"errors"
	"fmt"
	"math"

	"github.com/jackc/pgx/v5"
)

// Street routes, ported from the reference's server/actions/routes.ts.

const (
	maxRouteQuantity = 5000
	maxAmount        = 1_000_000
)

type dispatched struct {
	RouteID int32 `json:"routeId"`
}

type routeClosing struct {
	RouteID       int32   `json:"routeId"`
	SaleID        *int32  `json:"saleId"`
	Total         float64 `json:"total"`
	SystemTotal   float64 `json:"systemTotal"`
	CashAmount    float64 `json:"cashAmount"`
	YapeAmount    float64 `json:"yapeAmount"`
	UnitsSold     int64   `json:"unitsSold"`
	UnitsReturned int64   `json:"unitsReturned"`
	PaymentMethod string  `json:"paymentMethod"`
}

// dispatchRoute takes the listed units out of stock and opens the shop's single active route.
func (s *shop) dispatchRoute(ctx context.Context, input any) (dispatched, error) {
	name := text(get(input, "name"), 60)
	lines, ok := array(get(input, "lines"))
	if !ok || len(lines) == 0 {
		return dispatched{}, invalid("Agrega al menos un producto.")
	}
	if len(lines) > 200 {
		return dispatched{}, invalid("Demasiados productos en una sola ruta.")
	}

	type wanted struct {
		variantID float64
		quantity  int64
	}
	var merged []wanted
	for _, line := range lines {
		// The reference reads `line.variantId` without a guard, so a null line is a server error.
		if line == nil {
			return dispatched{}, internalFailure()
		}
		variantID, ok := integer(get(line, "variantId"))
		if !ok || variantID <= 0 {
			return dispatched{}, invalid("Producto no válido.")
		}
		quantity, ok := intIn(get(line, "quantity"), 1, maxRouteQuantity)
		if !ok {
			return dispatched{}, invalid("Las cantidades deben ser enteros positivos.")
		}
		found := false
		for i := range merged {
			if merged[i].variantID == variantID {
				merged[i].quantity += quantity
				found = true
				break
			}
		}
		if !found {
			merged = append(merged, wanted{variantID, quantity})
		}
	}

	return inTransaction(s, ctx, "No se pudo registrar la salida. Inténtalo nuevamente.", func(tx pgx.Tx) (dispatched, error) {
		var activeID int32
		err := tx.QueryRow(ctx, "select id from routes where status = 'active' limit 1 for update").Scan(&activeID)
		if err == nil {
			return dispatched{}, reject("Ya hay una ruta activa. Ciérrala antes de iniciar otra.")
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return dispatched{}, err
		}

		ids := make([]int32, 0, len(merged))
		quantities := map[int32]int32{}
		for _, entry := range merged {
			id, err := toInt32(int64(entry.variantID))
			if err != nil {
				return dispatched{}, err
			}
			quantity, err := toInt32(entry.quantity)
			if err != nil {
				return dispatched{}, err
			}
			ids = append(ids, id)
			quantities[id] = quantity
		}

		type locked struct {
			id          int32
			label       string
			price       string
			stock       int32
			productName string
			quantity    int32
		}
		rows, err := tx.Query(ctx, `
			select v.id, v.label, v.price::text, v.stock, p.name
			from variants v join products p on p.id = v.product_id
			where v.id = any($1)
			order by v.id
			for update of v`, ids)
		if err != nil {
			return dispatched{}, err
		}
		lockedRows, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (locked, error) {
			var v locked
			err := row.Scan(&v.id, &v.label, &v.price, &v.stock, &v.productName)
			v.quantity = quantities[v.id]
			return v, err
		})
		if err != nil {
			return dispatched{}, err
		}
		if len(lockedRows) != len(ids) {
			return dispatched{}, reject("Algún producto ya no está disponible.")
		}
		for _, v := range lockedRows {
			if v.quantity > v.stock {
				return dispatched{}, reject("Stock insuficiente: %s (%s). Disponible: %d u.", v.productName, v.label, v.stock)
			}
		}

		if name == "" {
			today := s.now().In(lima)
			name = fmt.Sprintf("Ruta %d/%d/%d", today.Day(), int(today.Month()), today.Year())
		}
		var routeID int32
		if err := tx.QueryRow(ctx, "insert into routes (name) values ($1) returning id", name).Scan(&routeID); err != nil {
			return dispatched{}, err
		}

		for _, v := range lockedRows {
			if _, err := tx.Exec(ctx, "update variants set stock = stock - $1 where id = $2", v.quantity, v.id); err != nil {
				return dispatched{}, err
			}
		}
		for _, v := range lockedRows {
			_, err := tx.Exec(ctx, `
				insert into route_items (route_id, variant_id, product_name, variant_label, unit_price, quantity_out)
				values ($1, $2, $3, $4, $5::text::numeric, $6)`,
				routeID, v.id, v.productName, v.label, v.price, v.quantity)
			if err != nil {
				return dispatched{}, err
			}
		}
		return dispatched{routeID}, nil
	})
}

// closeRoute closes the active route: restocks returns, records what was sold as one sale, and stores the payment
// split.
func (s *shop) closeRoute(ctx context.Context, input any) (routeClosing, error) {
	routeIDInput, ok := integer(get(input, "routeId"))
	if !ok || routeIDInput <= 0 {
		return routeClosing{}, invalid("Ruta no válida.")
	}
	collectedInput, collectedOk := amount(get(input, "collectedTotal"))
	cashInput, cashOk := amount(get(input, "cashAmount"))
	yapeInput, yapeOk := amount(get(input, "yapeAmount"))
	if !collectedOk || !cashOk || !yapeOk {
		return routeClosing{}, invalid("Los montos deben ser números válidos de 0 o más.")
	}
	collected, cash, yape := roundMoney(collectedInput), roundMoney(cashInput), roundMoney(yapeInput)
	if math.Round((cash+yape)*100) != math.Round(collected*100) {
		return routeClosing{}, invalid("Efectivo + Yape debe ser igual al Total Real Cobrado.")
	}
	paymentMethod := "Efectivo"
	switch {
	case cash > 0 && yape > 0:
		paymentMethod = "Mixto"
	case yape > 0:
		paymentMethod = "Yape/Plin"
	}
	returns, ok := array(get(input, "returns"))
	if !ok {
		return routeClosing{}, invalid("Datos de retorno no válidos.")
	}

	type returnedEntry struct{ itemID, back float64 }
	var returned []returnedEntry
	for _, entry := range returns {
		// The reference reads `r.itemId` without a guard, so a null entry is a server error.
		if entry == nil {
			return routeClosing{}, internalFailure()
		}
		itemID, itemOk := integer(get(entry, "itemId"))
		back, backOk := integer(get(entry, "returned"))
		if !itemOk || !backOk || back < 0 {
			return routeClosing{}, invalid("Las cantidades de retorno deben ser enteros de 0 o más.")
		}
		found := false
		for i := range returned {
			if returned[i].itemID == itemID {
				returned[i].back = back
				found = true
				break
			}
		}
		if !found {
			returned = append(returned, returnedEntry{itemID, back})
		}
	}

	return inTransaction(s, ctx, "No se pudo cerrar la ruta. Inténtalo nuevamente.", func(tx pgx.Tx) (routeClosing, error) {
		routeIDParam, err := toInt32(int64(routeIDInput))
		if err != nil {
			return routeClosing{}, err
		}
		var routeID int32
		var routeName string
		err = tx.QueryRow(ctx, "select id, name from routes where id = $1 and status = 'active' for update", routeIDParam).
			Scan(&routeID, &routeName)
		if errors.Is(err, pgx.ErrNoRows) {
			return routeClosing{}, reject("Esta ruta ya fue cerrada o no existe.")
		}
		if err != nil {
			return routeClosing{}, err
		}

		type routeItem struct {
			id, variantID int32
			productName   string
			variantLabel  string
			unitPrice     float64
			quantityOut   int32
		}
		rows, err := tx.Query(ctx, `
			select id, variant_id, product_name, variant_label, unit_price::float8, quantity_out
			from route_items where route_id = $1 order by id`, routeID)
		if err != nil {
			return routeClosing{}, err
		}
		items, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (routeItem, error) {
			var item routeItem
			err := row.Scan(&item.id, &item.variantID, &item.productName, &item.variantLabel, &item.unitPrice, &item.quantityOut)
			return item, err
		})
		if err != nil {
			return routeClosing{}, err
		}

		var unitsSold, unitsReturned int64
		var soldItems []newSaleItem
		for _, item := range items {
			back := 0.0
			for _, r := range returned {
				if r.itemID == float64(item.id) {
					back = r.back
					break
				}
			}
			if back > float64(item.quantityOut) {
				return routeClosing{}, reject("%s (%s): no pueden regresar más de %d u.", item.productName, item.variantLabel, item.quantityOut)
			}
			backUnits := int32(back)
			sold := int64(item.quantityOut - backUnits)
			unitsSold += sold
			unitsReturned += int64(backUnits)

			if _, err := tx.Exec(ctx, "update route_items set quantity_returned = $1 where id = $2", backUnits, item.id); err != nil {
				return routeClosing{}, err
			}
			if backUnits > 0 {
				if _, err := tx.Exec(ctx, "update variants set stock = stock + $1 where id = $2", backUnits, item.variantID); err != nil {
					return routeClosing{}, err
				}
			}
			if sold > 0 {
				soldItems = append(soldItems, newSaleItem{
					variantID:    item.variantID,
					productName:  item.productName,
					variantLabel: item.variantLabel,
					unit:         "Unidad",
					quantity:     sold,
					baseUnits:    sold,
					unitPrice:    item.unitPrice,
					subtotal:     roundMoney(item.unitPrice * float64(sold)),
				})
			}
		}

		systemTotal := 0.0
		for _, item := range soldItems {
			systemTotal += item.subtotal
		}
		systemTotal = roundMoney(systemTotal)
		if len(soldItems) == 0 && collected > 0 {
			return routeClosing{}, reject("No hay unidades vendidas: el total cobrado debe ser S/ 0.00.")
		}

		var saleID *int32
		if len(soldItems) > 0 {
			id, _, err := insertSale(ctx, tx, &routeName, nil, paymentMethod, collected, soldItems)
			if err != nil {
				return routeClosing{}, err
			}
			saleID = &id
		}

		_, err = tx.Exec(ctx, `
			update routes set status = 'closed', payment_method = $1, sale_id = $2, total = $3::text::numeric,
				system_total = $4::text::numeric, cash_amount = $5::text::numeric, yape_amount = $6::text::numeric,
				closed_at = $7
			where id = $8`,
			paymentMethod, saleID, fixedMoney(collected), fixedMoney(systemTotal), fixedMoney(cash), fixedMoney(yape),
			s.now().UTC(), routeID)
		if err != nil {
			return routeClosing{}, err
		}

		return routeClosing{routeID, saleID, collected, systemTotal, cash, yape, unitsSold, unitsReturned, paymentMethod}, nil
	})
}

// amount is isMoney: a finite JSON number from 0 to 1,000,000.
func amount(value any) (float64, bool) {
	n, ok := number(value)
	if !ok || n < 0 || n > maxAmount {
		return 0, false
	}
	return n, true
}
