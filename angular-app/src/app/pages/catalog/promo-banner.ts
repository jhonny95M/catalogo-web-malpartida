import { Component } from '@angular/core'
import { NgOptimizedImage } from '@angular/common'

@Component({
  selector: 'app-promo-banner',
  imports: [NgOptimizedImage],
  host: { class: 'relative block overflow-hidden rounded-xl bg-primary' },
  template: `
    <img ngSrc="/selva-banner.png" alt="" fill priority sizes="100vw" class="object-cover" />
    <div class="relative bg-gradient-to-r from-primary via-primary/85 to-transparent px-5 py-6 sm:px-8 sm:py-10">
      <p class="text-xs font-bold uppercase tracking-widest text-warning">Hecho en la Amazonía</p>
      <h2
        class="mt-1 max-w-xs text-balance text-2xl font-extrabold leading-tight text-primary-foreground sm:max-w-md sm:text-3xl"
      >
        Todo para tu casa, tu fiesta y el cole
      </h2>
      <p class="mt-2 max-w-xs text-sm text-primary-foreground/85 sm:max-w-sm">
        Arma tu pedido y envíalo por WhatsApp. Te respondemos al toque.
      </p>
    </div>
  `,
})
export class PromoBanner {}
