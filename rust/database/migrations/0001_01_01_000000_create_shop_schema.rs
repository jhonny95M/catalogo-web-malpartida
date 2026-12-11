use laravel::db::Transaction;

// The shared schema in db/init is the single source of truth; this only builds test databases...
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(include_str!("../../../db/init/01-schema.sql"))
        .unprepared()
        .await?;

    Ok(())
}
