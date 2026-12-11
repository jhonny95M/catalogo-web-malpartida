use laravel::model::model;
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

/// A street route; named `ShopRoute` so it never shadows the router's `Route`...
#[model(table = "routes")]
pub struct ShopRoute {
    pub id: i32,
    pub name: String,
    #[default]
    pub status: String,
    pub payment_method: Option<String>,
    pub sale_id: Option<i32>,
    pub total: Option<Decimal>,
    pub system_total: Option<Decimal>,
    pub cash_amount: Option<Decimal>,
    pub yape_amount: Option<Decimal>,
    #[default]
    pub created_at: Timestamp,
    pub closed_at: Option<Timestamp>,
}

#[model(table = "route_items")]
pub struct RouteItem {
    pub id: i32,
    pub route_id: i32,
    pub variant_id: i32,
    pub product_name: String,
    pub variant_label: String,
    pub unit_price: Decimal,
    pub quantity_out: i32,
    pub quantity_returned: Option<i32>,
}
