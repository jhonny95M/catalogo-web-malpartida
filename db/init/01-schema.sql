-- Esquema equivalente a lib/db/schema.ts
CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  brand text NOT NULL,
  category text NOT NULL,
  image text,
  variant_type text NOT NULL DEFAULT 'Color',
  discount integer,
  rating numeric NOT NULL DEFAULT '0',
  reviews integer NOT NULL DEFAULT 0,
  delivery text,
  pack_size integer NOT NULL DEFAULT 1,
  box_size integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS variants (
  id serial PRIMARY KEY,
  product_id integer NOT NULL,
  label text NOT NULL,
  swatch text,
  price numeric NOT NULL,
  stock integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales (
  id serial PRIMARY KEY,
  customer_name text,
  customer_doc text,
  payment_method text NOT NULL,
  total numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sale_items (
  id serial PRIMARY KEY,
  sale_id integer NOT NULL,
  variant_id integer NOT NULL,
  product_name text NOT NULL,
  variant_label text NOT NULL,
  unit text NOT NULL,
  quantity integer NOT NULL,
  base_units integer NOT NULL,
  unit_price numeric NOT NULL,
  subtotal numeric NOT NULL
);

CREATE TABLE IF NOT EXISTS routes (
  id serial PRIMARY KEY,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  payment_method text,
  sale_id integer,
  total numeric,
  system_total numeric,
  cash_amount numeric,
  yape_amount numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE TABLE IF NOT EXISTS route_items (
  id serial PRIMARY KEY,
  route_id integer NOT NULL,
  variant_id integer NOT NULL,
  product_name text NOT NULL,
  variant_label text NOT NULL,
  unit_price numeric NOT NULL,
  quantity_out integer NOT NULL,
  quantity_returned integer
);

CREATE TABLE IF NOT EXISTS stock_entries (
  id serial PRIMARY KEY,
  variant_id integer NOT NULL,
  unit text NOT NULL,
  quantity integer NOT NULL,
  base_units integer NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
