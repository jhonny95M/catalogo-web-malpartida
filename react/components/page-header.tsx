import { cn } from '@/lib/utils'

type PageHeaderProps = {
  eyebrow: string
  title: string
  description?: string
  actions?: React.ReactNode
  className?: string
}

export function PageHeader({ eyebrow, title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('border-b border-border bg-card', className)}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 py-5 lg:px-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-accent">{eyebrow}</p>
          <h1 className="mt-0.5 text-balance text-2xl font-extrabold tracking-tight text-foreground lg:text-3xl">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-pretty text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
