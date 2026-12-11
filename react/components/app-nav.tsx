'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Boxes, LayoutDashboard, ScanBarcode, ShoppingCart, Store, Truck, type LucideIcon } from 'lucide-react'
import { BrandMark } from '@/components/brand-logo'
import { cn } from '@/lib/utils'
import { useCart } from '@/lib/cart-context'

type NavLink = { href: string; label: string; icon: LucideIcon; group: 'Cliente' | 'Admin' }

const LINKS: NavLink[] = [
  { href: '/', label: 'Catálogo', icon: Store, group: 'Cliente' },
  { href: '/carrito', label: 'Cotizador', icon: ShoppingCart, group: 'Cliente' },
  { href: '/pos', label: 'POS', icon: ScanBarcode, group: 'Admin' },
  { href: '/ruta', label: 'Ruta', icon: Truck, group: 'Admin' },
  { href: '/inventario', label: 'Inventario', icon: Boxes, group: 'Admin' },
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Admin' },
]

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href)
}

export function AppNav() {
  const pathname = usePathname()
  const { lines } = useCart()
  const cartCount = lines.reduce((sum, l) => sum + l.quantity, 0)

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-24 flex-col items-center bg-primary py-5 text-primary-foreground lg:flex print:hidden">
        <Link href="/" className="flex flex-col items-center gap-1.5" aria-label="Inversiones Malpartida, inicio">
          <BrandMark className="size-12 ring-2 ring-primary-foreground/20" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-primary-foreground/90">Malpartida</span>
        </Link>
        <nav aria-label="Principal" className="mt-8 flex w-full flex-1 flex-col gap-1 px-2">
          {(['Cliente', 'Admin'] as const).map((group) => (
            <div key={group} className="flex flex-col gap-1 border-t border-primary-foreground/15 pt-3 first:border-t-0 first:pt-0 [&+&]:mt-3">
              <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-widest text-primary-foreground/60">{group}</p>
              {LINKS.filter((l) => l.group === group).map((link) => {
                const active = isActive(pathname, link.href)
                const Icon = link.icon
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-medium transition',
                      active ? 'bg-primary-foreground text-primary' : 'text-primary-foreground/85 hover:bg-primary-foreground/10',
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                    {link.label}
                    {link.href === '/carrito' && cartCount > 0 && (
                      <span className="absolute right-2 top-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                        {cartCount}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>
      </aside>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-6 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        {LINKS.map((link) => {
          const active = isActive(pathname, link.href)
          const Icon = link.icon
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <span className={cn('grid h-7 w-12 place-items-center rounded-full', active && 'bg-primary/10')}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              {link.label}
              {link.href === '/carrito' && cartCount > 0 && (
                <span className="absolute left-1/2 top-1 ml-2 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                  {cartCount}
                </span>
              )}
            </Link>
          )
        })}
      </nav>
    </>
  )
}
