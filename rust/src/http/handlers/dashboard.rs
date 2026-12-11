use laravel::prelude::*;
use serde::Serialize;

use crate::actions::dashboard::{self, DashboardData};
use crate::support::date_range::{self, DateRange, today_in_lima};
use crate::support::input::query_param;
use crate::support::json::api_error;

#[derive(Serialize)]
struct DashboardJson {
    range: DateRange,
    data: DashboardData,
}

pub async fn show(request: Request) -> Response {
    match load(request.uri().query()).await {
        Ok(body) => Json(body).into_response(),
        Err(error) => {
            tracing::error!(%error, "GET /api/dashboard failed");
            api_error(StatusCode::INTERNAL_SERVER_ERROR, "Error interno del servidor.")
        }
    }
}

async fn load(query: Option<&str>) -> laravel::Result<DashboardJson> {
    let param = |name| query_param(query, name);
    let today = today_in_lima()?;
    let range = date_range::resolve(
        param("range").as_deref(),
        param("from").as_deref(),
        param("to").as_deref(),
        &today,
    );
    let data = dashboard::load(&range, &today).await?;

    Ok(DashboardJson { range, data })
}
