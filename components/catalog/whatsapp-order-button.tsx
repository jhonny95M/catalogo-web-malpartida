'use client'

import Link from 'next/link'
import { ChevronRight, MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ResolvedLine } from '@/lib/cart'
import { formatPrice } from '@/lib/products'
import { buildWhatsAppMessage, whatsappUrl } from '@/lib/quote'

type Props = { lines: ResolvedLine[]; count: number; total: number }

export function WhatsAppOrderButton({ lines, count, total }: Props) {
  const empty = count === 0
  const href = whatsappUrl(buildWhatsAppMessage(lines, total))

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-16 z-30 bg-gradient-to-t from-background via-background/90 to-transparent px-3 pb-3 pt-6 lg:bottom-0 lg:left-24 lg:pb-5">
      <div className="pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-2xl bg-card p-2 shadow-lg ring-1 ring-border">
        <Link href="/carrito" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1 transition hover:bg-muted">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold tabular-nums text-primary">
            {count}
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-xs text-muted-foreground">
              {empty ? 'Tu pedido está vacío' : `${lines.length} ${lines.length === 1 ? 'producto' : 'productos'} · Ver cotización`}
            </span>
            <span className="text-base font-bold tabular-nums text-foreground">{formatPrice(total)}</span>
          </span>
          <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
        <a
          href={empty ? undefined : href}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={empty}
          onClick={(e) => empty && e.preventDefault()}
          className={cn(
            'flex h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-bold transition',
            empty ? 'cursor-not-allowed bg-muted text-muted-foreground' : 'bg-whatsapp text-white hover:brightness-95 active:scale-[0.99]',
          )}
        >
          <MessageCircle className="size-5" aria-hidden="true" />
          Pedir por WhatsApp
        </a>
      </div>
    </div>
  )
}
