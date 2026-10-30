import { Component, input, output } from '@angular/core'
import { RouterLink } from '@angular/router'
import { LucideMapPin, LucideSearch, LucideShoppingBag, LucideX } from '@lucide/angular'
import { BrandLogo } from '../../layout/brand-logo'

@Component({
  selector: 'app-catalog-header',
  imports: [RouterLink, BrandLogo, LucideMapPin, LucideSearch, LucideShoppingBag, LucideX],
  host: { class: 'sticky top-0 z-20 block bg-card shadow-sm' },
  template: `
    <header>
      <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 lg:flex-nowrap lg:py-4">
        <a routerLink="/" aria-label="Inversiones Malpartida, inicio">
          <app-brand-logo [showTagline]="true" />
        </a>

        <div class="order-3 w-full lg:order-none lg:flex-1">
          <form role="search" (submit)="$event.preventDefault()" class="relative">
            <label for="search" class="sr-only">Buscar productos</label>
            <input
              id="search"
              type="search"
              [value]="query()"
              (input)="queryChange.emit($any($event.target).value)"
              placeholder="Buscar en Inv. Malpartida"
              class="h-11 w-full rounded-full border border-foreground/70 bg-card pl-5 pr-24 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
            />
            @if (query()) {
              <button
                type="button"
                (click)="queryChange.emit('')"
                class="absolute right-12 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label="Limpiar búsqueda"
              >
                <svg lucideX class="size-4" aria-hidden="true"></svg>
              </button>
            }
            <button
              type="submit"
              class="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-foreground text-background"
              aria-label="Buscar"
            >
              <svg lucideSearch class="size-4" aria-hidden="true"></svg>
            </button>
          </form>
        </div>

        <div class="ml-auto flex items-center gap-4 lg:ml-0">
          <p class="hidden text-sm leading-tight text-foreground md:block">
            <span class="block font-bold">Hola, vecino</span>
            <span class="text-xs text-muted-foreground">Pide por WhatsApp</span>
          </p>
          <a routerLink="/carrito" class="relative text-foreground" [attr.aria-label]="'Ver cotización: ' + cartCount() + ' productos'">
            <svg lucideShoppingBag class="size-7" aria-hidden="true"></svg>
            <span
              class="absolute -right-2 -top-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-foreground"
            >
              {{ cartCount() }}
            </span>
          </a>
        </div>
      </div>

      <div class="border-t border-border">
        <div class="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 text-sm text-foreground">
          <svg lucideMapPin class="size-4 text-primary" aria-hidden="true"></svg>
          <span class="min-w-0 truncate"><strong>Calle Brasil con 28 de Julio</strong>, San Martín - Pangoa</span>
          <span class="ml-auto hidden shrink-0 text-xs text-muted-foreground md:inline">
            Delivery gratis desde S/ 80 en San Martín de Pangoa
          </span>
        </div>
      </div>
    </header>
  `,
})
export class CatalogHeader {
  readonly query = input.required<string>()
  readonly cartCount = input.required<number>()
  readonly queryChange = output<string>()
}
