// API contract types, defined next to the server handlers (type-only: nothing server-side is bundled).
export type { PaymentMethod, SaleInput, SaleTicket } from '../../server/actions/sales'
export type { ProductInput, VariantInput } from '../../server/actions/inventory'
export type { RouteClosing, RoutePaymentMethod } from '../../server/actions/routes'
export type { DashboardData, LowStockItem, SeriesPoint, TopProduct } from '../../server/data/dashboard-data'
export type { ActiveRoute, ActiveRouteItem } from '../../server/data/route-data'
