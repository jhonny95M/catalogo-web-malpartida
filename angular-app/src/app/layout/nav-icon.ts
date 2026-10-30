import { Component, input } from '@angular/core'

export type NavIconName = 'store' | 'shopping-cart' | 'scan-barcode' | 'truck' | 'boxes' | 'layout-dashboard'

/**
 * Inline Lucide icons (ISC license) for the always-loaded navigation. Importing `@lucide/angular`
 * here would pull every icon used by lazy pages into the initial bundle, because esbuild splits
 * chunks per file and the library ships as a single module.
 */
@Component({
  selector: 'svg[appNavIcon]',
  host: {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  },
  template: `
    @switch (appNavIcon()) {
      @case ('store') {
        <svg:path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5" />
        <svg:path
          d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244"
        />
        <svg:path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05" />
      }
      @case ('shopping-cart') {
        <svg:path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18" />
        <svg:path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25" />
        <svg:circle cx="18" cy="20" r="2" />
        <svg:circle cx="8" cy="20" r="2" />
      }
      @case ('scan-barcode') {
        <svg:path d="M3 7V5a2 2 0 0 1 2-2h2" />
        <svg:path d="M17 3h2a2 2 0 0 1 2 2v2" />
        <svg:path d="M21 17v2a2 2 0 0 1-2 2h-2" />
        <svg:path d="M7 21H5a2 2 0 0 1-2-2v-2" />
        <svg:path d="M8 7v10" />
        <svg:path d="M12 7v10" />
        <svg:path d="M17 7v10" />
      }
      @case ('truck') {
        <svg:path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
        <svg:path d="M15 18H9" />
        <svg:path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        <svg:circle cx="17" cy="18" r="2" />
        <svg:circle cx="7" cy="18" r="2" />
      }
      @case ('boxes') {
        <svg:path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z" />
        <svg:path d="m7 16.5-4.74-2.85" />
        <svg:path d="m7 16.5 5-3" />
        <svg:path d="M7 16.5v5.17" />
        <svg:path
          d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z"
        />
        <svg:path d="m17 16.5-5-3" />
        <svg:path d="m17 16.5 4.74-2.85" />
        <svg:path d="M17 16.5v5.17" />
        <svg:path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z" />
        <svg:path d="M12 8 7.26 5.15" />
        <svg:path d="m12 8 4.74-2.85" />
        <svg:path d="M12 13.5V8" />
      }
      @case ('layout-dashboard') {
        <svg:rect width="7" height="9" x="3" y="3" rx="1" />
        <svg:rect width="7" height="5" x="14" y="3" rx="1" />
        <svg:rect width="7" height="9" x="14" y="12" rx="1" />
        <svg:rect width="7" height="5" x="3" y="16" rx="1" />
      }
    }
  `,
})
export class NavIcon {
  readonly appNavIcon = input.required<NavIconName>()
}
