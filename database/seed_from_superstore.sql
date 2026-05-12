\set ON_ERROR_STOP on

CREATE TEMP TABLE superstore_raw (
  order_id TEXT,
  order_date TEXT,
  ship_date TEXT,
  customer TEXT,
  manufactory TEXT,
  product_name TEXT,
  segment TEXT,
  category TEXT,
  subcategory TEXT,
  region TEXT,
  zip TEXT,
  city TEXT,
  state TEXT,
  country TEXT,
  discount TEXT,
  profit TEXT,
  quantity TEXT,
  sales TEXT,
  profit_margin TEXT
);

\copy superstore_raw FROM '__CSV_PATH__' WITH (FORMAT csv, HEADER true, QUOTE '"', ESCAPE '"')

TRUNCATE TABLE public.orders RESTART IDENTITY;

INSERT INTO public.orders (
  source_order_id,
  company_name,
  product,
  category,
  region,
  order_date,
  quantity,
  revenue
)
SELECT
  order_id,
  'AsterBridge Analytics',
  product_name,
  category,
  region,
  to_date(order_date, 'MM/DD/YYYY') AS order_date,
  quantity::INTEGER,
  ROUND(sales::NUMERIC, 2) AS revenue
FROM superstore_raw
WHERE
  NULLIF(TRIM(order_id), '') IS NOT NULL
  AND NULLIF(TRIM(product_name), '') IS NOT NULL
  AND NULLIF(TRIM(category), '') IS NOT NULL
  AND NULLIF(TRIM(region), '') IS NOT NULL
  AND NULLIF(TRIM(order_date), '') IS NOT NULL
  AND NULLIF(TRIM(quantity), '') IS NOT NULL
  AND NULLIF(TRIM(sales), '') IS NOT NULL;

ANALYZE public.orders;

SELECT
  COUNT(*) AS loaded_rows,
  MIN(order_date) AS first_order_date,
  MAX(order_date) AS last_order_date,
  ROUND(SUM(revenue), 2) AS total_revenue,
  SUM(quantity) AS total_quantity
FROM public.orders;
