use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::actions::dashboard;
use crate::support::date_range::{self, today_in_lima};
use crate::support::input::query_param;

/// Same range resolution and data as `GET /api/dashboard`, delivered as page props.
pub async fn index(request: Request) -> laravel::Result<Page> {
    head::merge(Head::new().exact_title("Dashboard de ventas — Inv. Malpartida"));

    let query = request.uri().query();
    let param = |name| query_param(query, name);
    let today = today_in_lima()?;
    let range = date_range::resolve(
        param("range").as_deref(),
        param("from").as_deref(),
        param("to").as_deref(),
        &today,
    );
    let data = dashboard::load(&range, &today).await?;

    Ok(inertia::render("Dashboard/Index", props! { range, data }))
}
