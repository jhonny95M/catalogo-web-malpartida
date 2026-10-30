import { Component, inject } from '@angular/core'
import { RouterLink, RouterLinkActive } from '@angular/router'
import {
  LucideBoxes,
  LucideDynamicIcon,
  LucideLayoutDashboard,
  LucideScanBarcode,
  LucideShoppingCart,
  LucideStore,
  LucideTruck,
  type LucideIconData,
} from '@lucide/angular'
import { CartService } from '../core/cart.service'
import { BrandMark } from './brand-logo'

type NavGroup = 'Cliente' | 'Admin'
type NavLink = { href: string; label: string; icon: LucideIconData; group: NavGroup }

const LINKS: NavLink[] = [
  { href: '/', label: 'Catálogo', icon: LucideStore.icon, group: 'Cliente' },
  { href: '/carrito', label: 'Cotizador', icon: LucideShoppingCart.icon, group: 'Cliente' },
  { href: '/pos', label: 'POS', icon: LucideScanBarcode.icon, group: 'Admin' },
  { href: '/ruta', label: 'Ruta', icon: LucideTruck.icon, group: 'Admin' },
  { href: '/inventario', label: 'Inventario', icon: LucideBoxes.icon, group: 'Admin' },
  { href: '/dashboard', label: 'Dashboard', icon: LucideLayoutDashboard.icon, group: 'Admin' },
]

@Component({
  selector: 'app-nav',
  imports: [RouterLink, RouterLinkActive, LucideDynamicIcon, BrandMark],
  templateUrl: './app-nav.html',
})
export class AppNav {
  protected readonly cart = inject(CartService)
  protected readonly links = LINKS
  protected readonly groups: { name: NavGroup; links: NavLink[] }[] = (['Cliente', 'Admin'] as const).map((name) => ({
    name,
    links: LINKS.filter((link) => link.group === name),
  }))
}
