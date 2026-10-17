-- Productos de ejemplo (solo se cargan la primera vez que se crea la base de datos)
INSERT INTO products (id, code, name, brand, category, image, variant_type, discount, rating, reviews, delivery, pack_size, box_size) VALUES
  (1,  'MER-001', 'Hilo de coser 100 m',     'Sinfín',    'Mercería', '/products/hilo.png',       'Color',  NULL, 4.7, 32, 'Entrega hoy',    12, 144),
  (2,  'MER-002', 'Botones de camisa x12',   'Corona',    'Mercería', '/products/botones.png',    'Color',  10,   4.5, 18, 'Entrega hoy',    10, 100),
  (3,  'MER-003', 'Cinta raso 1 cm x 10 m',  'Primavera', 'Mercería', '/products/cinta.png',      'Color',  NULL, 4.6, 11, 'Entrega mañana', 6,  60),
  (4,  'LIB-001', 'Cuaderno cuadriculado A4','Justus',    'Librería', '/products/cuaderno.png',   'Tamaño', NULL, 4.8, 54, 'Entrega hoy',    5,  50),
  (5,  'LIB-002', 'Lápices de colores x12',  'Faber-Castell','Librería','/products/lapices.png',  'Tipo',   15,   4.9, 76, 'Entrega hoy',    6,  48),
  (6,  'LIB-003', 'Bolígrafo punta fina',    'Pilot',     'Librería', '/products/boligrafos.png', 'Color',  NULL, 4.4, 40, 'Entrega hoy',    12, 144),
  (7,  'LIC-001', 'Ron añejo 750 ml',        'Cartavio',  'Licores',  '/products/ron.png',        'Tipo',   NULL, 4.6, 22, 'Entrega hoy',    1,  12),
  (8,  'LIC-002', 'Vino tinto 750 ml',       'Tabernero', 'Licores',  '/products/vino.png',       'Tipo',   5,    4.3, 15, 'Entrega mañana', 1,  12),
  (9,  'LIC-003', 'Cerveza lata 355 ml',     'Cusqueña',  'Licores',  '/products/cerveza.png',    'Tipo',   NULL, 4.7, 61, 'Entrega hoy',    6,  24),
  (10, 'VAR-001', 'Velas blancas x6',        'Luz',       'Varios',   '/products/velas.png',      'Tamaño', NULL, 4.2, 9,  'Entrega hoy',    6,  60),
  (11, 'VAR-002', 'Pilas AA x4',             'Duracell',  'Varios',   '/products/pilas.png',      'Tipo',   NULL, 4.8, 37, 'Entrega hoy',    4,  48);

INSERT INTO variants (product_id, label, swatch, price, stock) VALUES
  (1,  'Blanco',      '#f5f5f5', 2.50,  120),
  (1,  'Negro',       '#1f1f1f', 2.50,  95),
  (1,  'Rojo',        '#c0392b', 2.50,  8),
  (2,  'Blanco',      '#f5f5f5', 3.00,  60),
  (2,  'Negro',       '#1f1f1f', 3.00,  0),
  (3,  'Rosado',      '#f4a6c0', 4.50,  25),
  (3,  'Azul',        '#2e5aac', 4.50,  30),
  (4,  '100 hojas',   NULL,      6.50,  80),
  (4,  '200 hojas',   NULL,      11.00, 40),
  (5,  'Largos',      NULL,      14.90, 35),
  (5,  'Cortos',      NULL,      8.90,  50),
  (6,  'Azul',        '#2e5aac', 3.50,  150),
  (6,  'Negro',       '#1f1f1f', 3.50,  110),
  (6,  'Rojo',        '#c0392b', 3.50,  5),
  (7,  'Añejo',       NULL,      32.00, 18),
  (7,  'Blanco',      NULL,      25.00, 12),
  (8,  'Borgoña',     NULL,      22.00, 20),
  (8,  'Rosé',        NULL,      22.00, 3),
  (9,  'Lata',        NULL,      4.50,  240),
  (10, 'Pequeñas',    NULL,      5.00,  45),
  (10, 'Grandes',     NULL,      9.00,  22),
  (11, 'AA',          NULL,      16.00, 30),
  (11, 'AAA',         NULL,      16.00, 0);

SELECT setval('products_id_seq', (SELECT max(id) FROM products));
