import { integer, numeric, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core'

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  brand: text('brand').notNull(),
  category: text('category').notNull(),
  image: text('image'),
  variantType: text('variant_type').notNull().default('Color'),
  discount: integer('discount'),
  rating: numeric('rating').notNull().default('0'),
  reviews: integer('reviews').notNull().default(0),
  delivery: text('delivery'),
  packSize: integer('pack_size').notNull().default(1),
  boxSize: integer('box_size').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const variants = pgTable('variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull(),
  label: text('label').notNull(),
  swatch: text('swatch'),
  price: numeric('price').notNull(),
  stock: integer('stock').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const sales = pgTable('sales', {
  id: serial('id').primaryKey(),
  customerName: text('customer_name'),
  customerDoc: text('customer_doc'),
  paymentMethod: text('payment_method').notNull(),
  total: numeric('total').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const saleItems = pgTable('sale_items', {
  id: serial('id').primaryKey(),
  saleId: integer('sale_id').notNull(),
  variantId: integer('variant_id').notNull(),
  productName: text('product_name').notNull(),
  variantLabel: text('variant_label').notNull(),
  unit: text('unit').notNull(),
  quantity: integer('quantity').notNull(),
  baseUnits: integer('base_units').notNull(),
  unitPrice: numeric('unit_price').notNull(),
  subtotal: numeric('subtotal').notNull(),
})

export const routes = pgTable('routes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  status: text('status').notNull().default('active'),
  paymentMethod: text('payment_method'),
  saleId: integer('sale_id'),
  total: numeric('total'),
  systemTotal: numeric('system_total'),
  cashAmount: numeric('cash_amount'),
  yapeAmount: numeric('yape_amount'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
})

export const routeItems = pgTable('route_items', {
  id: serial('id').primaryKey(),
  routeId: integer('route_id').notNull(),
  variantId: integer('variant_id').notNull(),
  productName: text('product_name').notNull(),
  variantLabel: text('variant_label').notNull(),
  unitPrice: numeric('unit_price').notNull(),
  quantityOut: integer('quantity_out').notNull(),
  quantityReturned: integer('quantity_returned'),
})

export const stockEntries = pgTable('stock_entries', {
  id: serial('id').primaryKey(),
  variantId: integer('variant_id').notNull(),
  unit: text('unit').notNull(),
  quantity: integer('quantity').notNull(),
  baseUnits: integer('base_units').notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
