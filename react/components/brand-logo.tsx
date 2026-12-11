import { cn } from '@/lib/utils'

type BrandMarkProps = { className?: string }

export function BrandMark({ className }: BrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative grid size-10 shrink-0 place-items-center rounded-xl bg-brand font-serif text-2xl font-black leading-none text-brand-foreground shadow-md shadow-brand/30',
        className,
      )}
    >
      M
      <span className="absolute -right-1 -top-1 size-3 rounded-full bg-warning ring-2 ring-card" />
    </span>
  )
}

type BrandLogoProps = {
  className?: string
  showTagline?: boolean
}

export function BrandLogo({ className, showTagline = false }: BrandLogoProps) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BrandMark />
      <span className="flex flex-col leading-none">
        <span className="flex items-baseline gap-1">
          <span className="text-sm font-semibold text-foreground/70">Inv.</span>
          <span className="font-serif text-xl font-black tracking-tight text-brand-ink lg:text-2xl">Malpartida</span>
        </span>
        {showTagline && (
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Mercería · Librería · Licores
          </span>
        )}
      </span>
    </span>
  )
}
