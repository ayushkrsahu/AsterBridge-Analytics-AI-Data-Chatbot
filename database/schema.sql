CREATE TABLE IF NOT EXISTS public.orders (
  id BIGSERIAL PRIMARY KEY,
  source_order_id TEXT NOT NULL,
  company_name TEXT NOT NULL DEFAULT 'AsterBridge Analytics',
  product TEXT NOT NULL,
  category TEXT NOT NULL,
  region TEXT NOT NULL,
  order_date DATE NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  revenue NUMERIC(12, 2) NOT NULL CHECK (revenue >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_order_date ON public.orders (order_date);
CREATE INDEX IF NOT EXISTS idx_orders_product ON public.orders (product);
CREATE INDEX IF NOT EXISTS idx_orders_category ON public.orders (category);
CREATE INDEX IF NOT EXISTS idx_orders_region ON public.orders (region);

COMMENT ON TABLE public.orders IS
  'AsterBridge Analytics POC order facts loaded from a public SuperStore-style retail sales dataset.';

COMMENT ON COLUMN public.orders.revenue IS 'Line-item sales amount mapped to Cube measure orders.total_revenue.';
COMMENT ON COLUMN public.orders.quantity IS 'Line-item quantity mapped to Cube measure orders.total_quantity.';
