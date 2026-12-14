-- 002_indexes_and_triggers.sql
-- Foreign-key, query-performance indexes and timestamp update triggers.

CREATE INDEX IF NOT EXISTS idx_users_role_id ON public.users(role_id);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON public.users(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_auth_user_id ON public.users(auth_user_id);

CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON public.categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_sort_order ON public.categories(sort_order, name);

CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_published_featured ON public.products(published, featured);
CREATE INDEX IF NOT EXISTS idx_products_stock_alert ON public.products(stock, min_stock);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);

CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status_created_at ON public.orders(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items(product_id);

CREATE INDEX IF NOT EXISTS idx_sales_customer_id ON public.sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON public.sales(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON public.sale_items(product_id);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_sale_id ON public.payments(sale_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON public.payments(customer_id);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_id ON public.inventory_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_created_at ON public.inventory_movements(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_purchases_supplier_id ON public.purchases(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase_id ON public.purchase_items(purchase_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_product_id ON public.purchase_items(product_id);

CREATE INDEX IF NOT EXISTS idx_quotations_customer_id ON public.quotations(customer_id);

CREATE INDEX IF NOT EXISTS idx_installation_projects_customer_id ON public.installation_projects(customer_id);
CREATE INDEX IF NOT EXISTS idx_installation_projects_status ON public.installation_projects(status);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(date);

CREATE INDEX IF NOT EXISTS idx_installation_gallery_category ON public.installation_gallery(category, sort_order);

CREATE INDEX IF NOT EXISTS idx_completed_projects_category_id ON public.completed_projects(category_id);
CREATE INDEX IF NOT EXISTS idx_completed_projects_published ON public.completed_projects(published);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs(created_at DESC);

-- Trigger replacing MySQL's ON UPDATE CURRENT_TIMESTAMP on monthly_reports.saved_at
CREATE OR REPLACE FUNCTION public.update_monthly_reports_saved_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.saved_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_monthly_reports_saved_at ON public.monthly_reports;
CREATE TRIGGER trg_monthly_reports_saved_at
  BEFORE UPDATE ON public.monthly_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.update_monthly_reports_saved_at();
