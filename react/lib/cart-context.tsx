'use client'

import { createContext, useContext, useMemo, useState } from 'react'
import { setLineQuantity, switchLineUnit, type CartLine } from './cart'
import type { Product, SaleUnit } from './products'

type CartContextValue = {
  lines: CartLine[]
  setQuantity: (variantId: number, unit: SaleUnit, quantity: number) => void
  changeUnit: (products: Product[], variantId: number, from: SaleUnit, to: SaleUnit) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([])

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      setQuantity: (variantId, unit, quantity) =>
        setLines((prev) => setLineQuantity(prev, variantId, unit, quantity)),
      changeUnit: (products, variantId, from, to) =>
        setLines((prev) => switchLineUnit(prev, products, variantId, from, to)),
      clear: () => setLines([]),
    }),
    [lines],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used within CartProvider')
  return context
}
