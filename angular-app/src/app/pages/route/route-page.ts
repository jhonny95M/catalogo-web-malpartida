import { Component, computed, signal } from '@angular/core'
import { httpResource } from '@angular/common/http'
import { LucideDynamicIcon, LucideMoonStar, LucideSunrise } from '@lucide/angular'
import { productsResource } from '../../core/api'
import type { ActiveRoute } from '../../core/api-types'
import { ThemeToggle } from '../../layout/theme-toggle'
import { ClosingTab } from './closing-tab'
import { DispatchTab } from './dispatch-tab'

type Tab = 'salida' | 'cierre'

const TABS = [
  { value: 'salida' as Tab, label: 'Salida', hint: 'Mañana', icon: LucideSunrise.icon },
  { value: 'cierre' as Tab, label: 'Cierre', hint: 'Noche', icon: LucideMoonStar.icon },
]

@Component({
  selector: 'app-route-page',
  imports: [ThemeToggle, DispatchTab, ClosingTab, LucideDynamicIcon],
  templateUrl: './route-page.html',
})
export default class RoutePage {
  private readonly productsRes = productsResource()
  private readonly activeRouteRes = httpResource<ActiveRoute | null>(() => '/api/routes/active', { defaultValue: null })

  protected readonly tabs = TABS
  protected readonly products = computed(() => (this.productsRes.hasValue() ? this.productsRes.value() : []))
  protected readonly activeRoute = computed(() => (this.activeRouteRes.hasValue() ? this.activeRouteRes.value() : null))

  /** Explicit tab choice; until the user picks one, open closing when a route is out. */
  private readonly chosenTab = signal<Tab | null>(null)
  protected readonly tab = computed(() => this.chosenTab() ?? (this.activeRoute() ? 'cierre' : 'salida'))

  protected select(tab: Tab) {
    this.chosenTab.set(tab)
  }

  /** Stock and the active route changed on the server (replaces Next's router.refresh()). */
  protected refresh(nextTab: Tab) {
    this.chosenTab.set(nextTab)
    this.productsRes.reload()
    this.activeRouteRes.reload()
  }
}
