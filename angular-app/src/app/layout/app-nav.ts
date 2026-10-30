import { Component, inject } from '@angular/core'
import { RouterLink, RouterLinkActive } from '@angular/router'
import { CartService } from '../core/cart.service'
import { BrandMark } from './brand-logo'
import { NavIcon, type NavIconName } from './nav-icon'

type NavGroup = 'Cliente' | 'Admin'
type NavLink = { href: string; label: string; icon: NavIconName; group: NavGroup }

const LINKS: NavLink[] = [
  { href: '/', label: 'Catálogo', icon: 'store', group: 'Cliente' },
  { href: '/carrito', label: 'Cotizador', icon: 'shopping-cart', group: 'Cliente' },
  { href: '/pos', label: 'POS', icon: 'scan-barcode', group: 'Admin' },
  { href: '/ruta', label: 'Ruta', icon: 'truck', group: 'Admin' },
  { href: '/inventario', label: 'Inventario', icon: 'boxes', group: 'Admin' },
  { href: '/dashboard', label: 'Dashboard', icon: 'layout-dashboard', group: 'Admin' },
]

@Component({
  selector: 'app-nav',
  imports: [RouterLink, RouterLinkActive, NavIcon, BrandMark],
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
