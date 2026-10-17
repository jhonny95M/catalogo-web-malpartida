'use client'

import Image from 'next/image'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES, PRODUCT_IMAGES, VARIANT_TYPES, type Product } from '@/lib/products'
import { createProduct, updateProduct } from '@/app/actions/inventory'
import { Modal } from '@/components/modal'

type VariantDraft = { key: string; id?: number; label: string; swatch: string; useSwatch: boolean; price: string; initialStock: string }

let counter = 0
const newKey = () => `v${++counter}`

const field =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20'
const labelCls = 'mb-1 block text-xs font-semibold text-muted-foreground'

export function ProductFormModal({ product, onClose }: { product?: Product; onClose: () => void }) {
  const router = useRouter()
  const editing = Boolean(product)
  const [code, setCode] = useState(product?.code ?? '')
  const [name, setName] = useState(product?.name ?? '')
  const [brand, setBrand] = useState(product?.brand ?? '')
  const [category, setCategory] = useState<string>(product?.category ?? CATEGORIES[0])
  const [variantType, setVariantType] = useState(product?.variantType ?? 'Color')
  const [image, setImage] = useState<string | null>(product?.image ?? PRODUCT_IMAGES[0])
  const [discount, setDiscount] = useState(product?.discount ? String(product.discount) : '')
  const [packSize, setPackSize] = useState(String(product?.packSize ?? 12))
  const [boxSize, setBoxSize] = useState(String(product?.boxSize ?? 144))
  const [variants, setVariants] = useState<VariantDraft[]>(
    product?.variants.map((v) => ({
      key: newKey(),
      id: v.id,
      label: v.label,
      swatch: v.swatch ?? '#2f6b45',
      useSwatch: Boolean(v.swatch),
      price: String(v.price),
      initialStock: String(v.stock),
    })) ?? [{ key: newKey(), label: '', swatch: '#2f6b45', useSwatch: true, price: '', initialStock: '0' }],
  )
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const updateVariant = (key: string, patch: Partial<VariantDraft>) =>
    setVariants((prev) => prev.map((v) => (v.key === key ? { ...v, ...patch } : v)))

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const input = {
      code,
      name,
      brand,
      category,
      variantType,
      image,
      discount: discount ? Number(discount) : null,
      packSize: Number(packSize),
      boxSize: Number(boxSize),
      variants: variants.map((v) => ({
        id: v.id,
        label: v.label,
        swatch: v.useSwatch ? v.swatch : null,
        price: Number(v.price),
        initialStock: v.id ? 0 : Number(v.initialStock || 0),
      })),
    }
    startTransition(async () => {
      const result = product ? await updateProduct(product.id, input) : await createProduct(input)
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
      onClose()
    })
  }

  return (
    <Modal
      title={editing ? 'Editar producto' : 'Registrar nuevo producto'}
      description="Define variantes y equivalencias: 1 paquete y 1 caja en unidades base."
      onClose={onClose}
      className="w-[min(96vw,760px)]"
    >
      <form onSubmit={submit} className="flex flex-col gap-5 p-5">
        <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <div>
            <label htmlFor="p-code" className={labelCls}>
              Código
            </label>
            <input id="p-code" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MER-010" className={cn(field, 'font-mono')} />
          </div>
          <div>
            <label htmlFor="p-name" className={labelCls}>
              Nombre
            </label>
            <input id="p-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Hilo de algodón 100 m" className={field} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="p-brand" className={labelCls}>
              Marca
            </label>
            <input id="p-brand" required value={brand} onChange={(e) => setBrand(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="p-cat" className={labelCls}>
              Categoría
            </label>
            <select id="p-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="p-disc" className={labelCls}>
              Descuento %
            </label>
            <input id="p-disc" type="number" min={1} max={90} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="—" className={field} />
          </div>
        </div>

        <fieldset className="rounded-xl border border-border p-4">
          <legend className="px-1 text-sm font-bold">Unidades de medida</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <span className={labelCls}>Unidad base</span>
              <p className="flex h-10 items-center rounded-lg bg-secondary px-3 text-sm font-semibold">1 unidad</p>
            </div>
            <div>
              <label htmlFor="p-pack" className={labelCls}>
                1 paquete = unidades
              </label>
              <input id="p-pack" type="number" min={1} required value={packSize} onChange={(e) => setPackSize(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="p-box" className={labelCls}>
                1 caja = unidades
              </label>
              <input id="p-box" type="number" min={1} required value={boxSize} onChange={(e) => setBoxSize(e.target.value)} className={field} />
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Usa 1 si el producto no se vende por paquete o caja.</p>
        </fieldset>

        <fieldset className="rounded-xl border border-border p-4">
          <legend className="px-1 text-sm font-bold">Variantes</legend>
          <div className="mb-3 flex items-center gap-2">
            <label htmlFor="p-vtype" className="text-xs font-semibold text-muted-foreground">
              Atributo
            </label>
            <select id="p-vtype" value={variantType} onChange={(e) => setVariantType(e.target.value)} className={cn(field, 'h-9 w-auto')}>
              {VARIANT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <ul className="flex flex-col gap-2">
            {variants.map((v, index) => (
              <li key={v.key} className="grid grid-cols-[auto_1fr_100px_100px_auto] items-end gap-2">
                <div>
                  {index === 0 && <span className={labelCls}>Color</span>}
                  <div className="flex h-10 items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={v.useSwatch}
                      onChange={(e) => updateVariant(v.key, { useSwatch: e.target.checked })}
                      aria-label="Usar muestra de color"
                      className="size-4 accent-primary"
                    />
                    <input
                      type="color"
                      value={v.swatch}
                      disabled={!v.useSwatch}
                      onChange={(e) => updateVariant(v.key, { swatch: e.target.value })}
                      aria-label="Muestra de color"
                      className="size-8 cursor-pointer rounded border border-border bg-card disabled:opacity-30"
                    />
                  </div>
                </div>
                <div>
                  {index === 0 && <span className={labelCls}>Nombre ({variantType.toLowerCase()})</span>}
                  <input required value={v.label} onChange={(e) => updateVariant(v.key, { label: e.target.value })} aria-label="Nombre de variante" placeholder="Verde selva" className={field} />
                </div>
                <div>
                  {index === 0 && <span className={labelCls}>Precio u. S/</span>}
                  <input required type="number" min={0.01} step={0.01} value={v.price} onChange={(e) => updateVariant(v.key, { price: e.target.value })} aria-label="Precio por unidad" className={field} />
                </div>
                <div>
                  {index === 0 && <span className={labelCls}>Stock inicial</span>}
                  <input
                    type="number"
                    min={0}
                    value={v.initialStock}
                    disabled={Boolean(v.id)}
                    title={v.id ? 'Usa "Entrada de mercadería" para modificar stock' : undefined}
                    onChange={(e) => updateVariant(v.key, { initialStock: e.target.value })}
                    aria-label="Stock inicial en unidades"
                    className={cn(field, 'disabled:bg-secondary disabled:text-muted-foreground')}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setVariants((prev) => prev.filter((x) => x.key !== v.key))}
                  disabled={variants.length === 1 || Boolean(v.id)}
                  className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-30"
                  aria-label="Quitar variante"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setVariants((prev) => [...prev, { key: newKey(), label: '', swatch: '#b4362f', useSwatch: variantType === 'Color', price: prev.at(-1)?.price ?? '', initialStock: '0' }])}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <Plus className="size-4" aria-hidden="true" />
            Agregar variante
          </button>
        </fieldset>

        <fieldset>
          <legend className={labelCls}>Imagen</legend>
          <div className="flex flex-wrap gap-2">
            {PRODUCT_IMAGES.map((src) => (
              <label
                key={src}
                className={cn(
                  'relative size-14 cursor-pointer overflow-hidden rounded-lg border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40',
                  image === src ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100',
                )}
              >
                <input type="radio" name="image" value={src} checked={image === src} onChange={() => setImage(src)} className="sr-only" />
                <span className="sr-only">{src.split('/').pop()}</span>
                <Image src={src} alt="" fill sizes="56px" className="object-cover" />
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {editing ? 'Guardar cambios' : 'Registrar producto'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
