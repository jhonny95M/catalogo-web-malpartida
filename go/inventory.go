package main

import (
	"context"
	"errors"
	"math"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

var (
	categories   = []string{"Mercería", "Librería", "Licores", "Varios"}
	variantTypes = []string{"Color", "Tamaño", "Medida", "Tipo", "Sabor"}
)

type productData struct {
	code        string
	name        string
	brand       string
	category    string
	variantType string
	image       *string
	discount    *int32
	packSize    int32
	boxSize     int32
	variants    []variantData
}

type variantData struct {
	id           *int64
	label        string
	swatch       *string
	price        string // fixedMoney text, bound as $n::text::numeric
	initialStock int32
}

// errUnexpectedInput is where the reference would throw a TypeError inside its try block: answered with the
// action's fallback.
var errUnexpectedInput = errors.New("unexpected input")

type okResult struct {
	Ok bool `json:"ok"`
}

// createProduct creates a product with its variants, recording each variant's initial stock.
func (s *shop) createProduct(ctx context.Context, input any) error {
	const fallback = "No se pudo registrar el producto."
	data, err := validateProductInput(input, fallback)
	if err != nil {
		return err
	}

	_, err = inTransaction(s, ctx, fallback, func(tx pgx.Tx) (bool, error) {
		var exists int
		err := tx.QueryRow(ctx, "select 1 from products where code = $1 limit 1", data.code).Scan(&exists)
		if err == nil {
			return false, reject("El código %s ya existe.", data.code)
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return false, err
		}

		var productID int32
		err = tx.QueryRow(ctx, `
			insert into products (code, name, brand, category, variant_type, image, discount, pack_size, box_size)
			values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
			returning id`,
			data.code, data.name, data.brand, data.category, data.variantType, data.image, data.discount,
			data.packSize, data.boxSize,
		).Scan(&productID)
		if err != nil {
			return false, err
		}

		for _, v := range data.variants {
			if err := addVariant(ctx, tx, productID, v); err != nil {
				return false, err
			}
		}
		return true, nil
	})
	return err
}

// updateProduct updates a product and its variants; existing variants keep their stock, new ones record it.
func (s *shop) updateProduct(ctx context.Context, id string, input any) error {
	const fallback = "No se pudo actualizar el producto."
	n := jsNumber(id)
	if math.IsNaN(n) || math.Floor(n) != n || n < 1 || n > maxSafeInteger {
		return invalid("Producto no válido.")
	}
	data, err := validateProductInput(input, fallback)
	if err != nil {
		return err
	}

	_, err = inTransaction(s, ctx, fallback, func(tx pgx.Tx) (bool, error) {
		productID, err := toInt32(int64(n))
		if err != nil {
			return false, err
		}

		var taken int
		err = tx.QueryRow(ctx, "select 1 from products where code = $1 and id <> $2 limit 1", data.code, productID).Scan(&taken)
		if err == nil {
			return false, reject("El código %s ya pertenece a otro producto.", data.code)
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return false, err
		}

		updated, err := tx.Exec(ctx, `
			update products set code = $1, name = $2, brand = $3, category = $4,
				variant_type = $5, image = $6, discount = $7, pack_size = $8, box_size = $9
			where id = $10`,
			data.code, data.name, data.brand, data.category, data.variantType, data.image, data.discount,
			data.packSize, data.boxSize, productID)
		if err != nil {
			return false, err
		}
		if updated.RowsAffected() == 0 {
			return false, reject("El producto ya no existe.")
		}

		for _, v := range data.variants {
			if v.id == nil {
				if err := addVariant(ctx, tx, productID, v); err != nil {
					return false, err
				}
				continue
			}
			variantID, err := toInt32(*v.id)
			if err != nil {
				return false, err
			}
			_, err = tx.Exec(ctx,
				"update variants set label = $1, swatch = $2, price = $3::text::numeric where id = $4 and product_id = $5",
				v.label, v.swatch, v.price, variantID, productID)
			if err != nil {
				return false, err
			}
		}
		return true, nil
	})
	return err
}

// addStockEntry receives merchandise: records the entry and adds its base units to the variant's stock.
func (s *shop) addStockEntry(ctx context.Context, input any) error {
	const fallback = "No se pudo registrar la entrada de mercadería."
	variantID, ok := intIn(get(input, "variantId"), 1, maxSafeInteger)
	if !ok {
		return invalid("Selecciona un producto.")
	}
	unit, ok := oneOf(get(input, "unit"), saleUnits)
	if !ok {
		return invalid("Unidad no válida.")
	}
	quantity, ok := intIn(get(input, "quantity"), 1, 100_000)
	if !ok {
		return invalid("La cantidad debe ser un entero mayor a 0.")
	}
	note := nilIfEmpty(text(get(input, "note"), 140))

	_, err := inTransaction(s, ctx, fallback, func(tx pgx.Tx) (bool, error) {
		id, err := toInt32(variantID)
		if err != nil {
			return false, err
		}

		var packSize, boxSize int32
		err = tx.QueryRow(ctx,
			"select p.pack_size, p.box_size from variants v join products p on p.id = v.product_id where v.id = $1", id,
		).Scan(&packSize, &boxSize)
		if errors.Is(err, pgx.ErrNoRows) {
			return false, reject("El producto ya no existe.")
		}
		if err != nil {
			return false, err
		}

		factor := unitFactor(packSize, boxSize, unit)
		if unit != "Unidad" && factor <= 1 {
			return false, reject("Este producto no maneja %ss.", strings.ToLower(unit))
		}
		baseUnits, err := toInt32(int64(factor) * quantity)
		if err != nil {
			return false, err
		}
		count, err := toInt32(quantity)
		if err != nil {
			return false, err
		}

		if _, err := tx.Exec(ctx, "update variants set stock = stock + $1 where id = $2", baseUnits, id); err != nil {
			return false, err
		}
		_, err = tx.Exec(ctx,
			"insert into stock_entries (variant_id, unit, quantity, base_units, note) values ($1, $2, $3, $4, $5)",
			id, unit, count, baseUnits, note)
		return true, err
	})
	return err
}

func addVariant(ctx context.Context, tx pgx.Tx, productID int32, v variantData) error {
	var variantID int32
	err := tx.QueryRow(ctx,
		"insert into variants (product_id, label, swatch, price, stock) values ($1, $2, $3, $4::text::numeric, $5) returning id",
		productID, v.label, v.swatch, v.price, v.initialStock,
	).Scan(&variantID)
	if err != nil {
		return err
	}

	if v.initialStock > 0 {
		_, err = tx.Exec(ctx,
			"insert into stock_entries (variant_id, unit, quantity, base_units, note) values ($1, 'Unidad', $2, $2, 'Stock inicial')",
			variantID, v.initialStock)
	}
	return err
}

// validateProductInput is the reference's validateProduct, with its checks in the same order.
func validateProductInput(input any, fallback string) (productData, error) {
	data, err := validateProduct(input)
	if errors.Is(err, errUnexpectedInput) {
		return productData{}, invalid(fallback)
	}
	return data, err
}

func validateProduct(input any) (productData, error) {
	code := strings.ToUpper(text(get(input, "code"), 20))
	name := text(get(input, "name"), 120)
	brand := text(get(input, "brand"), 60)
	if !isProductCode(code) {
		return productData{}, invalid("El código solo admite letras, números y guiones.")
	}
	if utf8.RuneCountInString(name) < 2 {
		return productData{}, invalid("Ingresa el nombre del producto.")
	}
	if brand == "" {
		return productData{}, invalid("Ingresa la marca.")
	}
	category, ok := oneOf(get(input, "category"), categories)
	if !ok {
		return productData{}, invalid("Categoría no válida.")
	}
	variantType, ok := oneOf(get(input, "variantType"), variantTypes)
	if !ok {
		return productData{}, invalid("Tipo de atributo no válido.")
	}
	var image *string
	if value, ok := get(input, "image").(string); ok && isProductImage(value) {
		image = &value
	}

	var discount *int32
	if value := get(input, "discount"); value != nil {
		percent, ok := intIn(value, 1, 90)
		if !ok {
			return productData{}, invalid("El descuento debe estar entre 1% y 90%.")
		}
		p := int32(percent)
		discount = &p
	}

	packSize, packOk := intIn(get(input, "packSize"), 1, 10_000)
	boxSize, boxOk := intIn(get(input, "boxSize"), 1, 100_000)
	if !packOk || !boxOk {
		return productData{}, invalid("Las equivalencias de paquete y caja deben ser números enteros positivos.")
	}
	if boxSize > 1 && boxSize < packSize {
		return productData{}, invalid("La caja debe contener al menos un paquete.")
	}
	variants, ok := array(get(input, "variants"))
	if !ok || len(variants) < 1 || len(variants) > 20 {
		return productData{}, invalid("Agrega entre 1 y 20 variantes.")
	}

	data := productData{
		code: code, name: name, brand: brand, category: category, variantType: variantType, image: image,
		discount: discount, packSize: int32(packSize), boxSize: int32(boxSize),
	}
	for _, v := range variants {
		variant, err := validateVariant(v)
		if err != nil {
			return productData{}, err
		}
		data.variants = append(data.variants, variant)
	}
	return data, nil
}

func validateVariant(input any) (variantData, error) {
	if input == nil {
		return variantData{}, errUnexpectedInput
	}

	label := text(get(input, "label"), 40)
	if label == "" {
		return variantData{}, invalid("Cada variante necesita un nombre (ej. color o medida).")
	}
	var swatch *string
	if value, ok := get(input, "swatch").(string); ok && isSwatch(value) {
		swatch = &value
	}
	price, ok := number(get(input, "price"))
	if !ok || price <= 0 || price > 100_000 {
		return variantData{}, invalid(`Precio no válido para "` + label + `".`)
	}
	initialStock, ok := intIn(get(input, "initialStock"), 0, 1_000_000)
	if !ok {
		return variantData{}, invalid(`Stock inicial no válido para "` + label + `".`)
	}

	var id *int64
	if value, present := field(input, "id"); present {
		variantID, ok := intIn(value, 1, maxSafeInteger)
		if !ok {
			return variantData{}, invalid("Variante no válida.")
		}
		id = &variantID
	}

	return variantData{id, label, swatch, fixedMoney(roundMoney(price)), int32(initialStock)}, nil
}

// isProductCode is /^[A-Z0-9-]{2,20}$/.
func isProductCode(code string) bool {
	if len(code) < 2 || len(code) > 20 {
		return false
	}
	for _, c := range code {
		if !(c >= 'A' && c <= 'Z') && !(c >= '0' && c <= '9') && c != '-' {
			return false
		}
	}
	return true
}

// isProductImage is /^\/products\/[a-z0-9-]+\.png$/.
func isProductImage(image string) bool {
	name, ok := strings.CutPrefix(image, "/products/")
	if !ok {
		return false
	}
	name, ok = strings.CutSuffix(name, ".png")
	if !ok || name == "" {
		return false
	}
	for _, c := range name {
		if !(c >= 'a' && c <= 'z') && !(c >= '0' && c <= '9') && c != '-' {
			return false
		}
	}
	return true
}

// isSwatch is /^#[0-9a-f]{6}$/i.
func isSwatch(swatch string) bool {
	if len(swatch) != 7 || swatch[0] != '#' {
		return false
	}
	for _, c := range swatch[1:] {
		if !(c >= '0' && c <= '9') && !(c >= 'a' && c <= 'f') && !(c >= 'A' && c <= 'F') {
			return false
		}
	}
	return true
}
