//! The route currently on the street, shared by `/api/routes/active` and the `/ruta` page.

use serde::Serialize;

use crate::models::{RouteItem, ShopRoute};
use crate::support::json::{iso_timestamp, money};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveRoute {
    id: i32,
    name: String,
    created_at: String,
    items: Vec<ActiveRouteItem>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveRouteItem {
    id: i32,
    variant_id: i32,
    product_name: String,
    variant_label: String,
    unit_price: f64,
    quantity_out: i32,
}

pub async fn active_route() -> laravel::Result<Option<ActiveRoute>> {
    let Some(route) = ShopRoute::query()
        .filter(ShopRoute::status.eq("active"))
        .order_by(ShopRoute::created_at.desc())
        .first()
        .await?
    else {
        return Ok(None);
    };

    let items = RouteItem::query()
        .filter(RouteItem::route_id.eq(route.id))
        .order_by(RouteItem::id.asc())
        .get()
        .await?;

    Ok(Some(ActiveRoute {
        id: route.id,
        name: route.name,
        created_at: iso_timestamp(&route.created_at),
        items: items
            .into_iter()
            .map(|item| ActiveRouteItem {
                id: item.id,
                variant_id: item.variant_id,
                product_name: item.product_name,
                variant_label: item.variant_label,
                unit_price: money(&item.unit_price),
                quantity_out: item.quantity_out,
            })
            .collect(),
    }))
}
