use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "stock_entries")]
pub struct StockEntry {
    pub id: i32,
    pub variant_id: i32,
    pub unit: String,
    pub quantity: i32,
    pub base_units: i32,
    pub note: Option<String>,
    #[default]
    pub created_at: Timestamp,
}
