import Image from 'next/image'

export function PromoBanner() {
  return (
    <section className="relative overflow-hidden rounded-xl bg-primary">
      <Image
        src="/selva-banner.png"
        alt=""
        fill
        priority
        sizes="(min-width: 1280px) 1248px, 100vw"
        className="object-cover"
      />
      <div className="relative bg-gradient-to-r from-primary via-primary/85 to-transparent px-5 py-6 sm:px-8 sm:py-10">
        <p className="text-xs font-bold uppercase tracking-widest text-warning">Hecho en la Amazonía</p>
        <h2 className="mt-1 max-w-xs text-balance text-2xl font-extrabold leading-tight text-primary-foreground sm:max-w-md sm:text-3xl">
          Todo para tu casa, tu fiesta y el cole
        </h2>
        <p className="mt-2 max-w-xs text-sm text-primary-foreground/85 sm:max-w-sm">
          Arma tu pedido y envíalo por WhatsApp. Te respondemos al toque.
        </p>
      </div>
    </section>
  )
}
