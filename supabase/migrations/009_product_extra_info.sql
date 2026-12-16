-- Add optional extra_info text column for detailed product notes & customer information
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS extra_info TEXT NOT NULL DEFAULT '';
