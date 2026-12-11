use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

#[model]
pub struct Product {
    pub id: i32,
    pub code: String,
    pub name: String,
    pub brand: String,
    pub category: String,
    pub image: Option<String>,
    #[default]
    pub variant_type: String,
    pub discount: Option<i32>,
    #[default]
    pub rating: Decimal,
    #[default]
    pub reviews: i32,
    pub delivery: Option<String>,
    #[default]
    pub pack_size: i32,
    #[default]
    pub box_size: i32,
    #[default]
    pub created_at: Timestamp,
}

#[model]
pub struct Variant {
    pub id: i32,
    pub product_id: i32,
    pub label: String,
    pub swatch: Option<String>,
    pub price: Decimal,
    #[default]
    pub stock: i32,
    #[default]
    pub created_at: Timestamp,
}
