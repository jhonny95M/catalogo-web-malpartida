import { DOCUMENT } from '@angular/common'
import { Service, inject } from '@angular/core'

export const THEME_STORAGE_KEY = 'theme'

/**
 * Light/dark theme toggle. The initial theme (stored choice or system preference) is applied
 * before first paint by the inline script in index.html, so the server never needs to know it.
 */
@Service()
export class ThemeService {
  private readonly document = inject(DOCUMENT)

  toggle() {
    const root = this.document.documentElement
    const next = root.classList.contains('dark') ? 'light' : 'dark'
    root.classList.toggle('dark', next === 'dark')
    root.style.colorScheme = next
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Storage can be unavailable (private mode); the toggle still works for this visit.
    }
  }
}
