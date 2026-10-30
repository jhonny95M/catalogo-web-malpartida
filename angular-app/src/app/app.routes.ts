import { Routes } from '@angular/router'

// Pages are migrated one task at a time (T4-T8); routes not migrated yet render a placeholder.
const pending = () => import('./pages/pending-page').then((m) => m.PendingPage)

export const routes: Routes = [
  { path: '', title: 'Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa', loadComponent: () => import('./pages/catalog/catalog-page') },
  { path: 'carrito', title: 'Cotizador y carrito — Inv. Malpartida', loadComponent: () => import('./pages/quote/quote-page') },
  { path: 'pos', title: 'POS · Ventas mostrador — Inv. Malpartida', loadComponent: () => import('./pages/pos/pos-page') },
  { path: 'ruta', title: 'Control de Ventas de Calle y Ruta — Inv. Malpartida', loadComponent: () => import('./pages/route/route-page') },
  { path: 'inventario', title: 'Inventario y stock — Inv. Malpartida', loadComponent: () => import('./pages/inventory/inventory-page') },
  { path: 'dashboard', title: 'Dashboard de ventas — Inv. Malpartida', loadComponent: pending },
  { path: '**', redirectTo: '' },
]
