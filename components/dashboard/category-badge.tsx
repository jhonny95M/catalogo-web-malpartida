import { cn } from '@/lib/utils'
import type { Category } from '@/lib/products'

const CATEGORY_STYLES: Record<Category, { badge: string; dot: string }> = {
  Licores: { badge: 'bg-sale/10 text-sale', dot: 'bg-sale' },
  Librería: { badge: 'bg-primary/10 text-primary', dot: 'bg-primary' },
  Mercería: { badge: 'bg-accent/10 text-accent', dot: 'bg-accent' },
  Varios: { badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
}

export function CategoryBadge({ category, className }: { category: Category; className?: string }) {
  const style = CATEGORY_STYLES[category]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
        style.badge,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden="true" />
      {category}
    </span>
  )
}
