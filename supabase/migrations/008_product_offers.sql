-- 008_product_offers.sql
-- Additive columns for editable product offers/discounts (e.g. 10% OFF) and shareable offer labels.
-- Preserves all existing products and data.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS offer_percent INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offer_label VARCHAR(80) NOT NULL DEFAULT '';
