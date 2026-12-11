using System.Text.Json;
using Catalogo.Web.Support;
using Npgsql;
using static Catalogo.Web.Actions.ActionSupport;

namespace Catalogo.Web.Actions;

public sealed class Inventory(NpgsqlDataSource db, ILogger<Inventory> logger)
{
    private static readonly string[] Categories = ["Mercería", "Librería", "Licores", "Varios"];
    private static readonly string[] VariantTypes = ["Color", "Tamaño", "Medida", "Tipo", "Sabor"];

    private sealed record ProductData(
        string Code,
        string Name,
        string Brand,
        string Category,
        string VariantType,
        string? Image,
        int? Discount,
        int PackSize,
        int BoxSize,
        List<VariantData> Variants);

    private sealed record VariantData(long? Id, string Label, string? Swatch, decimal Price, int InitialStock);

    /// <summary>Where the reference would throw a <c>TypeError</c> inside its try block: answered with the action's fallback.</summary>
    private sealed class UnexpectedInput : Exception;

    /// <summary>Creates a product with its variants, recording each variant's initial stock.</summary>
    public async Task Create(JsonElement? input)
    {
        const string fallback = "No se pudo registrar el producto.";
        var data = Validate(input, fallback);

        await InTransaction(db, logger, fallback, async (connection, transaction) =>
        {
            await using (var exists = Command(connection, transaction, "select 1 from products where code = @code limit 1", ("code", data.Code)))
            {
                if (await exists.ExecuteScalarAsync() is not null)
                {
                    throw new RejectedException($"El código {data.Code} ya existe.");
                }
            }

            int productId;
            await using (var insert = Command(connection, transaction,
                """
                insert into products (code, name, brand, category, variant_type, image, discount, pack_size, box_size)
                values (@code, @name, @brand, @category, @variantType, @image, @discount, @packSize, @boxSize)
                returning id
                """,
                ProductParameters(data)))
            {
                productId = (int)(await insert.ExecuteScalarAsync())!;
            }

            foreach (var variant in data.Variants)
            {
                await AddVariant(connection, transaction, productId, variant);
            }
            return true;
        });
    }

    /// <summary>Updates a product and its variants; existing variants keep their stock, new ones record it.</summary>
    public async Task Update(string id, JsonElement? input)
    {
        const string fallback = "No se pudo actualizar el producto.";
        var number = Input.JsNumber(id);
        if (double.IsNaN(number) || Math.Floor(number) != number || number < 1 || number > Input.MaxSafeInteger)
        {
            throw ActionException.Invalid("Producto no válido.");
        }
        var data = Validate(input, fallback);

        await InTransaction(db, logger, fallback, async (connection, transaction) =>
        {
            var productId = ToInt32((long)number);

            await using (var taken = Command(connection, transaction,
                "select 1 from products where code = @code and id <> @id limit 1", ("code", data.Code), ("id", productId)))
            {
                if (await taken.ExecuteScalarAsync() is not null)
                {
                    throw new RejectedException($"El código {data.Code} ya pertenece a otro producto.");
                }
            }

            await using (var update = Command(connection, transaction,
                """
                update products set code = @code, name = @name, brand = @brand, category = @category,
                    variant_type = @variantType, image = @image, discount = @discount, pack_size = @packSize, box_size = @boxSize
                where id = @id
                """,
                [.. ProductParameters(data), ("id", productId)]))
            {
                if (await update.ExecuteNonQueryAsync() == 0)
                {
                    throw new RejectedException("El producto ya no existe.");
                }
            }

            foreach (var variant in data.Variants)
            {
                if (variant.Id is { } variantId)
                {
                    await using var command = Command(connection, transaction,
                        "update variants set label = @label, swatch = @swatch, price = @price where id = @id and product_id = @product",
                        ("label", variant.Label), ("swatch", variant.Swatch), ("price", variant.Price),
                        ("id", ToInt32(variantId)), ("product", productId));
                    await command.ExecuteNonQueryAsync();
                }
                else
                {
                    await AddVariant(connection, transaction, productId, variant);
                }
            }
            return true;
        });
    }

    /// <summary>Receives merchandise: records the entry and adds its base units to the variant's stock.</summary>
    public async Task AddStockEntry(JsonElement? input)
    {
        const string fallback = "No se pudo registrar la entrada de mercadería.";
        if (Input.IntIn(input.Get("variantId"), 1, Input.MaxSafeInteger) is not { } variantId)
        {
            throw ActionException.Invalid("Selecciona un producto.");
        }
        if (Input.OneOf(input.Get("unit"), SaleUnits) is not { } unit)
        {
            throw ActionException.Invalid("Unidad no válida.");
        }
        if (Input.IntIn(input.Get("quantity"), 1, 100_000) is not { } quantity)
        {
            throw ActionException.Invalid("La cantidad debe ser un entero mayor a 0.");
        }
        var note = Input.Text(input.Get("note"), 140) is { Length: > 0 } text ? text : null;

        await InTransaction(db, logger, fallback, async (connection, transaction) =>
        {
            var id = ToInt32(variantId);
            int packSize, boxSize;
            await using (var command = Command(connection, transaction,
                "select p.pack_size, p.box_size from variants v join products p on p.id = v.product_id where v.id = @id",
                ("id", id)))
            await using (var reader = await command.ExecuteReaderAsync())
            {
                if (!await reader.ReadAsync())
                {
                    throw new RejectedException("El producto ya no existe.");
                }
                (packSize, boxSize) = (reader.GetInt32(0), reader.GetInt32(1));
            }

            var factor = UnitFactor(packSize, boxSize, unit);
            if (unit != "Unidad" && factor <= 1)
            {
                throw new RejectedException($"Este producto no maneja {unit.ToLowerInvariant()}s.");
            }
            var baseUnits = ToInt32(factor * quantity);

            await using (var update = Command(connection, transaction,
                "update variants set stock = stock + @units where id = @id", ("units", baseUnits), ("id", id)))
            {
                await update.ExecuteNonQueryAsync();
            }
            await using (var insert = Command(connection, transaction,
                "insert into stock_entries (variant_id, unit, quantity, base_units, note) values (@id, @unit, @quantity, @base, @note)",
                ("id", id), ("unit", unit), ("quantity", ToInt32(quantity)), ("base", baseUnits), ("note", note)))
            {
                await insert.ExecuteNonQueryAsync();
            }
            return true;
        });
    }

    private static (string, object?)[] ProductParameters(ProductData data) =>
    [
        ("code", data.Code), ("name", data.Name), ("brand", data.Brand), ("category", data.Category),
        ("variantType", data.VariantType), ("image", data.Image), ("discount", data.Discount),
        ("packSize", data.PackSize), ("boxSize", data.BoxSize),
    ];

    private static async Task AddVariant(NpgsqlConnection connection, NpgsqlTransaction transaction, int productId, VariantData variant)
    {
        int variantId;
        await using (var insert = Command(connection, transaction,
            "insert into variants (product_id, label, swatch, price, stock) values (@product, @label, @swatch, @price, @stock) returning id",
            ("product", productId), ("label", variant.Label), ("swatch", variant.Swatch), ("price", variant.Price), ("stock", variant.InitialStock)))
        {
            variantId = (int)(await insert.ExecuteScalarAsync())!;
        }

        if (variant.InitialStock > 0)
        {
            await using var entry = Command(connection, transaction,
                "insert into stock_entries (variant_id, unit, quantity, base_units, note) values (@id, 'Unidad', @stock, @stock, 'Stock inicial')",
                ("id", variantId), ("stock", variant.InitialStock));
            await entry.ExecuteNonQueryAsync();
        }
    }

    /// <summary>The reference's <c>validateProduct</c>, with its checks in the same order.</summary>
    private static ProductData Validate(JsonElement? input, string fallback)
    {
        try
        {
            return ValidateProduct(input);
        }
        catch (UnexpectedInput)
        {
            throw ActionException.Invalid(fallback);
        }
    }

    private static ProductData ValidateProduct(JsonElement? input)
    {
        var code = Input.Text(input.Get("code"), 20).ToUpperInvariant();
        var name = Input.Text(input.Get("name"), 120);
        var brand = Input.Text(input.Get("brand"), 60);
        if (!IsProductCode(code))
        {
            throw ActionException.Invalid("El código solo admite letras, números y guiones.");
        }
        if (name.EnumerateRunes().Count() < 2)
        {
            throw ActionException.Invalid("Ingresa el nombre del producto.");
        }
        if (brand.Length == 0)
        {
            throw ActionException.Invalid("Ingresa la marca.");
        }
        if (Input.OneOf(input.Get("category"), Categories) is not { } category)
        {
            throw ActionException.Invalid("Categoría no válida.");
        }
        if (Input.OneOf(input.Get("variantType"), VariantTypes) is not { } variantType)
        {
            throw ActionException.Invalid("Tipo de atributo no válido.");
        }
        var image = input.Get("image") is { ValueKind: JsonValueKind.String } imageValue && IsProductImage(imageValue.GetString()!)
            ? imageValue.GetString()
            : null;

        int? discount = null;
        var discountValue = input.Get("discount");
        if (!discountValue.IsNull())
        {
            discount = Input.IntIn(discountValue, 1, 90) is { } percent
                ? (int)percent
                : throw ActionException.Invalid("El descuento debe estar entre 1% y 90%.");
        }

        if (Input.IntIn(input.Get("packSize"), 1, 10_000) is not { } packSize
            || Input.IntIn(input.Get("boxSize"), 1, 100_000) is not { } boxSize)
        {
            throw ActionException.Invalid("Las equivalencias de paquete y caja deben ser números enteros positivos.");
        }
        if (boxSize > 1 && boxSize < packSize)
        {
            throw ActionException.Invalid("La caja debe contener al menos un paquete.");
        }
        if (Input.Array(input.Get("variants")) is not { Count: >= 1 and <= 20 } variants)
        {
            throw ActionException.Invalid("Agrega entre 1 y 20 variantes.");
        }

        return new ProductData(
            code, name, brand, category, variantType, image, discount, (int)packSize, (int)boxSize,
            variants.Select(ValidateVariant).ToList());
    }

    private static VariantData ValidateVariant(JsonElement? variant)
    {
        if (variant.IsNull())
        {
            throw new UnexpectedInput();
        }

        var label = Input.Text(variant.Get("label"), 40);
        if (label.Length == 0)
        {
            throw ActionException.Invalid("Cada variante necesita un nombre (ej. color o medida).");
        }
        var swatch = variant.Get("swatch") is { ValueKind: JsonValueKind.String } swatchValue && IsSwatch(swatchValue.GetString()!)
            ? swatchValue.GetString()
            : null;
        if (Input.Number(variant.Get("price")) is not (> 0 and <= 100_000 and var price))
        {
            throw ActionException.Invalid($"Precio no válido para \"{label}\".");
        }
        if (Input.IntIn(variant.Get("initialStock"), 0, 1_000_000) is not { } initialStock)
        {
            throw ActionException.Invalid($"Stock inicial no válido para \"{label}\".");
        }

        long? id = null;
        if (variant.Get("id") is { } idValue)
        {
            id = Input.IntIn(idValue, 1, Input.MaxSafeInteger) ?? throw ActionException.Invalid("Variante no válida.");
        }

        return new VariantData(id, label, swatch, FixedMoney(Math.Round(price * 100, MidpointRounding.AwayFromZero) / 100), (int)initialStock);
    }

    /// <summary><c>/^[A-Z0-9-]{2,20}$/</c>.</summary>
    private static bool IsProductCode(string code) =>
        code.Length is >= 2 and <= 20 && code.All(c => char.IsAsciiLetterUpper(c) || char.IsAsciiDigit(c) || c == '-');

    /// <summary><c>/^\/products\/[a-z0-9-]+\.png$/</c>.</summary>
    private static bool IsProductImage(string image)
    {
        if (!image.StartsWith("/products/", StringComparison.Ordinal) || !image.EndsWith(".png", StringComparison.Ordinal))
        {
            return false;
        }
        var name = image["/products/".Length..^".png".Length];
        return name.Length > 0 && name.All(c => char.IsAsciiLetterLower(c) || char.IsAsciiDigit(c) || c == '-');
    }

    /// <summary><c>/^#[0-9a-f]{6}$/i</c>.</summary>
    private static bool IsSwatch(string swatch) => swatch.Length == 7 && swatch[0] == '#' && swatch[1..].All(char.IsAsciiHexDigit);
}
