import { Routes } from '@angular/router'

// Pages are migrated one task at a time (T4-T8); routes not migrated yet render a placeholder.
const pending = () => import('./pages/pending-page').then((m) => m.PendingPage)

export const routes: Routes = [
  { path: '', title: 'Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa', loadComponent: pending },
  { path: 'carrito', title: 'Cotizador — Inv. Malpartida', loadComponent: pending },
  { path: 'pos', title: 'POS — Inv. Malpartida', loadComponent: pending },
  { path: 'ruta', title: 'Ruta — Inv. Malpartida', loadComponent: pending },
  { path: 'inventario', title: 'Inventario — Inv. Malpartida', loadComponent: pending },
  { path: 'dashboard', title: 'Dashboard de ventas — Inv. Malpartida', loadComponent: pending },
  { path: '**', redirectTo: '' },
]
