import { Component, input } from '@angular/core'

@Component({
  selector: 'app-brand-mark',
  host: {
    'aria-hidden': 'true',
    class:
      'relative grid shrink-0 place-items-center rounded-xl bg-brand font-serif font-black leading-none text-brand-foreground shadow-md shadow-brand/30',
    '[class]': "large() ? 'size-12 text-3xl ring-2 ring-primary-foreground/20' : 'size-10 text-2xl'",
  },
  template: `M<span class="absolute -right-1 -top-1 size-3 rounded-full bg-warning ring-2 ring-card"></span>`,
})
export class BrandMark {
  readonly large = input(false)
}

@Component({
  selector: 'app-brand-logo',
  imports: [BrandMark],
  host: { class: 'flex items-center gap-2.5' },
  template: `
    <app-brand-mark />
    <span class="flex flex-col leading-none">
      <span class="flex items-baseline gap-1">
        <span class="text-sm font-semibold text-foreground/70">Inv.</span>
        <span class="font-serif text-xl font-black tracking-tight text-brand-ink lg:text-2xl">Malpartida</span>
      </span>
      @if (showTagline()) {
        <span class="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Mercería · Librería · Licores
        </span>
      }
    </span>
  `,
})
export class BrandLogo {
  readonly showTagline = input(false)
}
