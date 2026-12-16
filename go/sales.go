package main

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type saleTicket struct {
	ID            int32        `json:"id"`
	CreatedAt     string       `json:"createdAt"`
	CustomerName  *string      `json:"customerName"`
	CustomerDoc   *string      `json:"customerDoc"`
	PaymentMethod string       `json:"paymentMethod"`
	Total         float64      `json:"total"`
	Items         []ticketItem `json:"items"`
}

type ticketItem struct {
	ProductName  string  `json:"productName"`
	VariantLabel string  `json:"variantLabel"`
	Unit         string  `json:"unit"`
	Quantity     int64   `json:"quantity"`
	UnitPrice    float64 `json:"unitPrice"`
	Subtotal     float64 `json:"subtotal"`
}

// newSaleItem is one line of a sale about to be stored.
type newSaleItem struct {
	variantID    int32
	productName  string
	variantLabel string
	unit         string
	quantity     int64
	baseUnits    int64
	unitPrice    float64
	subtotal     float64
}

type saleLine struct {
	variantID float64
	unit      string
	quantity  int64
}

var paymentMethods = []string{"Efectivo", "Yape/Plin"}

// registerSale registers a sale and takes its units out of stock in one transaction.
func (s *shop) registerSale(ctx context.Context, input any) (saleTicket, error) {
	lines, ok := array(get(input, "lines"))
	if !ok || len(lines) == 0 {
		return saleTicket{}, invalid("Agrega al menos un producto.")
	}
	if len(lines) > 60 {
		return saleTicket{}, invalid("Demasiados ítems en una sola venta.")
	}
	paymentMethod, ok := oneOf(get(input, "paymentMethod"), paymentMethods)
	if !ok {
		return saleTicket{}, invalid("Medio de pago no válido.")
	}

	customerName := nilIfEmpty(text(get(input, "customerName"), 80))
	customerDoc := nilIfEmpty(text(get(input, "customerDoc"), -1))
	if customerDoc != nil && !isDocument(*customerDoc) {
		return saleTicket{}, invalid("El DNI debe tener 8 dígitos o el RUC 11 dígitos.")
	}

	merged, err := mergeSaleLines(lines)
	if err != nil {
		return saleTicket{}, err
	}

	return inTransaction(s, ctx, "No se pudo registrar la venta. Inténtalo nuevamente.", func(tx pgx.Tx) (saleTicket, error) {
		items, err := priceSaleLines(ctx, tx, merged)
		if err != nil {
			return saleTicket{}, err
		}
		total := 0.0
		for _, item := range items {
			total += item.subtotal
		}
		total = roundMoney(total)

		saleID, createdAt, err := insertSale(ctx, tx, customerName, customerDoc, paymentMethod, total, items)
		if err != nil {
			return saleTicket{}, err
		}

		ticket := saleTicket{
			ID:            saleID,
			CreatedAt:     isoTimestamp(createdAt),
			CustomerName:  customerName,
			CustomerDoc:   customerDoc,
			PaymentMethod: paymentMethod,
			Total:         total,
			Items:         make([]ticketItem, 0, len(items)),
		}
		for _, item := range items {
			ticket.Items = append(ticket.Items, ticketItem{
				item.productName, item.variantLabel, item.unit, item.quantity, item.unitPrice, item.subtotal,
			})
		}
		return ticket, nil
	})
}

// insertSale stores a sale and its items; callers run it inside their own transaction.
func insertSale(
	ctx context.Context,
	tx pgx.Tx,
	customerName, customerDoc *string,
	paymentMethod string,
	total float64,
	items []newSaleItem,
) (int32, time.Time, error) {
	var saleID int32
	var createdAt time.Time
	err := tx.QueryRow(ctx, `
		insert into sales (customer_name, customer_doc, payment_method, total)
		values ($1, $2, $3, $4::text::numeric) returning id, created_at`,
		customerName, customerDoc, paymentMethod, fixedMoney(total),
	).Scan(&saleID, &createdAt)
	if err != nil {
		return 0, time.Time{}, err
	}

	for _, item := range items {
		quantity, err := toInt32(item.quantity)
		if err != nil {
			return 0, time.Time{}, err
		}
		baseUnits, err := toInt32(item.baseUnits)
		if err != nil {
			return 0, time.Time{}, err
		}
		_, err = tx.Exec(ctx, `
			insert into sale_items (sale_id, variant_id, product_name, variant_label, unit, quantity, base_units, unit_price, subtotal)
			values ($1, $2, $3, $4, $5, $6, $7, $8::text::numeric, $9::text::numeric)`,
			saleID, item.variantID, item.productName, item.variantLabel, item.unit, quantity, baseUnits,
			fixedMoney(item.unitPrice), fixedMoney(item.subtotal))
		if err != nil {
			return 0, time.Time{}, err
		}
	}
	return saleID, createdAt, nil
}

// mergeSaleLines validates every line and adds up repeated variant and unit pairs, keeping their first position.
func mergeSaleLines(lines []any) ([]saleLine, error) {
	var merged []saleLine
	for _, line := range lines {
		// The reference reads `line.variantId` without a guard, so a null line is a server error.
		if line == nil {
			return nil, internalFailure()
		}
		variantID, ok := integer(get(line, "variantId"))
		if !ok || variantID <= 0 {
			return nil, invalid("Producto no válido.")
		}
		unit, ok := oneOf(get(line, "unit"), saleUnits)
		if !ok {
			return nil, invalid("Unidad de venta no válida.")
		}
		quantity, ok := intIn(get(line, "quantity"), 1, 1000)
		if !ok {
			return nil, invalid("Las cantidades deben ser enteros entre 1 y 1000.")
		}

		found := false
		for i := range merged {
			if merged[i].variantID == variantID && merged[i].unit == unit {
				merged[i].quantity += quantity
				found = true
				break
			}
		}
		if !found {
			merged = append(merged, saleLine{variantID, unit, quantity})
		}
	}
	return merged, nil
}

type lockedVariant struct {
	id          int32
	label       string
	price       float64
	stock       int32
	productName string
	packSize    int32
	boxSize     int32
}

// priceSaleLines locks the sold variants, prices each line, and takes the units out of stock.
func priceSaleLines(ctx context.Context, tx pgx.Tx, lines []saleLine) ([]newSaleItem, error) {
	var ids []int32
	for _, line := range lines {
		id, err := toInt32(int64(line.variantID))
		if err != nil {
			return nil, err
		}
		if !containsID(ids, id) {
			ids = append(ids, id)
		}
	}

	rows, err := tx.Query(ctx, `
		select v.id, v.label, v.price::float8, v.stock, p.name, p.pack_size, p.box_size
		from variants v join products p on p.id = v.product_id
		where v.id = any($1)
		for update of v`, ids)
	if err != nil {
		return nil, err
	}
	locked := map[int32]lockedVariant{}
	for rows.Next() {
		var v lockedVariant
		if err := rows.Scan(&v.id, &v.label, &v.price, &v.stock, &v.productName, &v.packSize, &v.boxSize); err != nil {
			rows.Close()
			return nil, err
		}
		locked[v.id] = v
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(locked) != len(ids) {
		return nil, reject("Algún producto ya no está disponible.")
	}

	type need struct {
		id    int32
		units int64
	}
	var needed []need
	items := make([]newSaleItem, 0, len(lines))
	for _, line := range lines {
		id := int32(line.variantID)
		v := locked[id]
		factor := unitFactor(v.packSize, v.boxSize, line.unit)
		if line.unit != "Unidad" && factor <= 1 {
			return nil, reject("%s no se vende por %s.", v.productName, strings.ToLower(line.unit))
		}

		unitPrice := roundMoney(v.price * float64(factor))
		baseUnits := int64(factor) * line.quantity
		found := false
		for i := range needed {
			if needed[i].id == id {
				needed[i].units += baseUnits
				found = true
				break
			}
		}
		if !found {
			needed = append(needed, need{id, baseUnits})
		}

		unit := line.unit
		if unit != "Unidad" {
			unit = fmt.Sprintf("%s x%d", line.unit, factor)
		}
		items = append(items, newSaleItem{
			variantID:    id,
			productName:  v.productName,
			variantLabel: v.label,
			unit:         unit,
			quantity:     line.quantity,
			baseUnits:    baseUnits,
			unitPrice:    unitPrice,
			subtotal:     roundMoney(unitPrice * float64(line.quantity)),
		})
	}

	for _, n := range needed {
		v := locked[n.id]
		if n.units > int64(v.stock) {
			return nil, reject("Stock insuficiente: %s (%s). Disponible: %d u.", v.productName, v.label, v.stock)
		}
	}
	for _, n := range needed {
		units, err := toInt32(n.units)
		if err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, "update variants set stock = stock - $1 where id = $2", units, n.id); err != nil {
			return nil, err
		}
	}
	return items, nil
}

// isDocument: a DNI has 8 digits and a RUC 11.
func isDocument(doc string) bool {
	if len(doc) != 8 && len(doc) != 11 {
		return false
	}
	for _, c := range doc {
		if c < '0' || c > '9' {
			return false
		}
	}
	return true
}

func nilIfEmpty(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

func containsID(ids []int32, id int32) bool {
	for _, existing := range ids {
		if existing == id {
			return true
		}
	}
	return false
}
