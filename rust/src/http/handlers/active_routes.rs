use laravel::prelude::*;
use serde::Serialize;

use crate::models::{RouteItem, ShopRoute};
use crate::support::json::{iso_timestamp, money};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveRouteJson {
    id: i32,
    name: String,
    created_at: String,
    items: Vec<ActiveRouteItemJson>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveRouteItemJson {
    id: i32,
    variant_id: i32,
    product_name: String,
    variant_label: String,
    unit_price: f64,
    quantity_out: i32,
}

pub async fn show() -> laravel::Result<Json<Option<ActiveRouteJson>>> {
    let Some(route) = ShopRoute::query()
        .filter(ShopRoute::status.eq("active"))
        .order_by(ShopRoute::created_at.desc())
        .first()
        .await?
    else {
        return Ok(Json(None));
    };

    let items = RouteItem::query()
        .filter(RouteItem::route_id.eq(route.id))
        .order_by(RouteItem::id.asc())
        .get()
        .await?;

    Ok(Json(Some(ActiveRouteJson {
        id: route.id,
        name: route.name,
        created_at: iso_timestamp(&route.created_at),
        items: items
            .into_iter()
            .map(|item| ActiveRouteItemJson {
                id: item.id,
                variant_id: item.variant_id,
                product_name: item.product_name,
                variant_label: item.variant_label,
                unit_price: money(&item.unit_price),
                quantity_out: item.quantity_out,
            })
            .collect(),
    })))
}
