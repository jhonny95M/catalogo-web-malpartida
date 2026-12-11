use laravel::prelude::*;

use crate::actions::active_route::{ActiveRoute, active_route};

pub async fn show() -> laravel::Result<Json<Option<ActiveRoute>>> {
    Ok(Json(active_route().await?))
}
