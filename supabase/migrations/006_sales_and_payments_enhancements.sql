-- 006_sales_and_payments_enhancements.sql
-- Additive enhancements for Sales Invoice tracking and Partial/Full Customer Payments.
-- Safe to run on existing databases without deleting or overwriting data.

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status VARCHAR(40) NOT NULL DEFAULT 'Paid',
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

-- Backfill existing sales rows safely if paid_amount has not been initialized yet
UPDATE public.sales s
SET
  paid_amount = COALESCE(
    (SELECT SUM(p.amount) FROM public.payments p WHERE p.sale_id = s.id AND p.status = 'Paid'),
    s.total
  ),
  payment_status = CASE
    WHEN COALESCE(
      (SELECT SUM(p.amount) FROM public.payments p WHERE p.sale_id = s.id AND p.status = 'Paid'),
      s.total
    ) >= s.total THEN 'Paid'
    WHEN COALESCE(
      (SELECT SUM(p.amount) FROM public.payments p WHERE p.sale_id = s.id AND p.status = 'Paid'),
      0
    ) > 0 THEN 'Partial'
    ELSE 'Unpaid'
  END
WHERE s.paid_amount = 0 AND s.total > 0;

CREATE INDEX IF NOT EXISTS idx_sales_payment_status ON public.sales(payment_status);
CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON public.payments(payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_method ON public.payments(method);
