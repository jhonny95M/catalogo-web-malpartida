use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

#[model]
pub struct Sale {
    pub id: i32,
    pub customer_name: Option<String>,
    pub customer_doc: Option<String>,
    pub payment_method: String,
    pub total: Decimal,
    #[default]
    pub created_at: Timestamp,
}

#[model(table = "sale_items")]
pub struct SaleItem {
    pub id: i32,
    pub sale_id: i32,
    pub variant_id: i32,
    pub product_name: String,
    pub variant_label: String,
    pub unit: String,
    pub quantity: i32,
    pub base_units: i32,
    pub unit_price: Decimal,
    pub subtotal: Decimal,
}
