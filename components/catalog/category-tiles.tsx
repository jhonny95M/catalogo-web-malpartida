'use client'

import Image from 'next/image'
import { LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_IMAGES, type Category } from '@/lib/products'

type CategoryTilesProps = {
  category: Category | 'Todos'
  onCategoryChange: (value: Category | 'Todos') => void
}

export function CategoryTiles({ category, onCategoryChange }: CategoryTilesProps) {
  const options: (Category | 'Todos')[] = ['Todos', ...CATEGORIES]

  return (
    <nav aria-label="Categorías" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex gap-3 sm:gap-5">
        {options.map((option) => {
          const active = option === category
          return (
            <li key={option}>
              <button
                type="button"
                onClick={() => onCategoryChange(option)}
                aria-pressed={active}
                className="group flex w-20 flex-col items-center gap-1.5 sm:w-28"
              >
                <span
                  className={cn(
                    'relative grid size-20 place-items-center overflow-hidden rounded-xl border-2 bg-card transition sm:size-28',
                    active ? 'border-primary' : 'border-border group-hover:border-primary/40',
                  )}
                >
                  {option === 'Todos' ? (
                    <LayoutGrid className="size-8 text-primary" aria-hidden="true" />
                  ) : (
                    <Image
                      src={CATEGORY_IMAGES[option] || '/placeholder.svg'}
                      alt=""
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  )}
                </span>
                <span
                  className={cn(
                    'text-xs sm:text-sm',
                    active ? 'font-bold text-primary' : 'text-foreground',
                  )}
                >
                  {option}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
