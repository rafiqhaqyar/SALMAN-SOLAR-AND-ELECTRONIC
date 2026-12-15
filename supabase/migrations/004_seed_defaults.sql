-- 004_seed_defaults.sql
-- Idempotent seed data for roles, default store settings, categories, products, and showcase content.
-- Safe to run on a fresh Supabase database without overwriting existing data.

INSERT INTO public.roles (id, name) VALUES
  (1, 'Super Admin'),
  (2, 'Manager'),
  (3, 'Sales Staff'),
  (4, 'Inventory Staff'),
  (5, 'Accountant'),
  (6, 'Installation Staff'),
  (7, 'Editor')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.settings ("key", "value") VALUES
  ('company_name', 'Salman Solar & Electronics'),
  ('tagline', 'Solar & Electronics'),
  ('logo_url', ''),
  ('public_url', ''),
  ('whatsapp', '+923052617230'),
  ('phone', '03052617230'),
  ('email', 'salmansolarandelectronics@gmail.com'),
  ('address', 'Pashat Bazar, Tehsile Salarazi, Distric Bajaur'),
  ('currency', 'PKR'),
  ('tax', '0'),
  ('delivery', '500')
ON CONFLICT ("key") DO NOTHING;

DO $$
DECLARE
  v_solar_panels_id INTEGER;
  v_solar_inverters_id INTEGER;
  v_lithium_batteries_id INTEGER;
  v_solar_accessories_id INTEGER;
  v_electronic_parent_id INTEGER;
  v_sub_id INTEGER;
BEGIN
  IF (SELECT COUNT(*) FROM public.categories) = 0 THEN
    INSERT INTO public.categories (name, slug, description, icon, image_url, sort_order) VALUES
      ('Solar Panels', 'solar-panels', 'High-efficiency monocrystalline & bifacial modules', 'sun', 'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=700&q=85', 1),
      ('Solar Inverters', 'solar-inverters', 'On-grid, off-grid and hybrid inverter systems', 'zap', 'https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=700&q=85', 2),
      ('Lithium Batteries', 'lithium-batteries', 'Long-life LiFePO4 energy storage solutions', 'battery', 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=700&q=85', 3),
      ('Solar Accessories', 'solar-accessories', 'DC cables, breakers, MC4 connectors and mounts', 'grid', 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?auto=format&fit=crop&w=700&q=85', 4),
      ('Electrical Equipment', 'electrical-equipment', 'Distribution panels, protection and switchgear', 'shield', 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=700&q=85', 5),
      ('Electronic Products', 'electronic-products', 'Home appliances, smart meters and electronics', 'package', 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=700&q=85', 6)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_solar_panels_id FROM public.categories WHERE slug = 'solar-panels' LIMIT 1;
    SELECT id INTO v_solar_inverters_id FROM public.categories WHERE slug = 'solar-inverters' LIMIT 1;
    SELECT id INTO v_lithium_batteries_id FROM public.categories WHERE slug = 'lithium-batteries' LIMIT 1;
    SELECT id INTO v_solar_accessories_id FROM public.categories WHERE slug = 'solar-accessories' LIMIT 1;

    INSERT INTO public.products (
      name, slug, category_id, brand, model, sku, short_description, description, specifications,
      purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published
    ) VALUES
      (
        'Longi 550W Mono Solar Panel',
        'longi-550w-mono-solar-panel',
        v_solar_panels_id,
        'Longi',
        'LR5-550M',
        'SOL-LNG-550',
        'High-efficiency monocrystalline module',
        'Premium 550W solar module built for high yield and durable long-term performance.',
        E'Type: Monocrystalline\nPower: 550W\nEfficiency: 21.1%\nWarranty: 12 years product',
        42000, 48500, 46900, 18, 5, '12-year product / 25-year performance',
        '["https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=900&q=85"]'::jsonb,
        '[]'::jsonb, TRUE, TRUE, TRUE
      ),
      (
        'Growatt 6kW Hybrid Inverter',
        'growatt-6kw-hybrid-inverter',
        v_solar_inverters_id,
        'Growatt',
        'SPH 6000',
        'INV-GRW-6000',
        'Smart hybrid inverter for solar and battery systems',
        'Reliable six-kilowatt hybrid inverter with intelligent battery management and Wi-Fi monitoring.',
        E'Capacity: 6kW\nSystem: Hybrid\nVoltage: 48V\nWarranty: 5 years',
        215000, 255000, 248000, 9, 3, '5 years',
        '["https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=900&q=85"]'::jsonb,
        '[]'::jsonb, TRUE, TRUE, TRUE
      ),
      (
        'Pytes 10kWh Lithium Battery',
        'pytes-10kwh-lithium-battery',
        v_lithium_batteries_id,
        'Pytes',
        'V5',
        'BAT-PYT-10',
        'Long-life LiFePO4 energy storage',
        'Safe, modular lithium battery with strong depth-of-discharge and long cycle life.',
        E'Capacity: 10kWh\nChemistry: LiFePO4\nVoltage: 51.2V\nCycles: 6000+',
        780000, 895000, 865000, 6, 2, '5 years',
        '["https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=900&q=85"]'::jsonb,
        '[]'::jsonb, TRUE, TRUE, TRUE
      ),
      (
        'Solar DC Cable 6mm',
        'solar-dc-cable-6mm',
        v_solar_accessories_id,
        'Generic',
        'DC-6',
        'ACC-CBL-6',
        'Weather-resistant photovoltaic cable',
        'UV-resistant twin DC cable for dependable solar connections.',
        E'Cross section: 6mm²\nType: Twin DC\nLength: 100m\nRating: 1500V',
        9500, 12500, 11900, 42, 10, '1 year',
        '["https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?auto=format&fit=crop&w=900&q=85"]'::jsonb,
        '[]'::jsonb, FALSE, FALSE, TRUE
      )
    ON CONFLICT (slug) DO NOTHING;
  END IF;

  SELECT id INTO v_electronic_parent_id FROM public.categories WHERE slug IN ('electronic-products', 'electronic-devices') LIMIT 1;
  IF v_electronic_parent_id IS NOT NULL THEN
    INSERT INTO public.categories (parent_id, name, slug, description, icon, image_url, sort_order) VALUES
      (v_electronic_parent_id, 'Bulbs & LED Lights', 'bulbs-led-lights', 'AC/DC solar LED bulbs, floodlights & tube lights', 'lightbulb', 'https://images.unsplash.com/photo-1558089687-f282ffcbc126?auto=format&fit=crop&w=700&q=85', 11),
      (v_electronic_parent_id, 'Chargers & Adapters', 'chargers-adapters', 'Battery chargers, fast USB adapters & DC power supplies', 'plug', 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=700&q=85', 12),
      (v_electronic_parent_id, 'Cables & Wires', 'cables-wires', 'Pure copper AC/DC power cables, extension wires & leads', 'plug', 'https://images.unsplash.com/photo-1601524909162-ae8725290836?auto=format&fit=crop&w=700&q=85', 13),
      (v_electronic_parent_id, 'Solar & DC Fans', 'solar-dc-fans', '12V DC brushless ceiling, pedestal & table fans', 'fan', 'https://images.unsplash.com/photo-1618941716939-553df3c6c278?auto=format&fit=crop&w=700&q=85', 14),
      (v_electronic_parent_id, 'Switches & Breakers', 'switches-breakers', 'MCB breakers, Wi-Fi smart switches & surge protectors', 'shield', 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=700&q=85', 15),
      (v_electronic_parent_id, 'Extension Boards & Plugs', 'extension-boards-plugs', 'Surge-protected power strips, multi-sockets & travel plugs', 'plug', 'https://images.unsplash.com/photo-1544724569-5f546fd6f2b5?auto=format&fit=crop&w=700&q=85', 16),
      (v_electronic_parent_id, 'Meters & Voltage Testers', 'meters-voltage-testers', 'Digital clamp meters, multimeters & solar watt meters', 'cpu', 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=700&q=85', 17)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_sub_id FROM public.categories WHERE slug = 'bulbs-led-lights' LIMIT 1;
    INSERT INTO public.products (name, slug, category_id, brand, model, sku, short_description, description, specifications, purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published)
    VALUES ('12W AC/DC Solar LED Bulb', '12w-ac-dc-solar-led-bulb', v_sub_id, 'Philips / SolarLite', 'SL-12W-ACDC', 'ELC-BLB-12W', 'Bright 12W rechargeable & DC-compatible LED bulb', 'Energy-saving 12W AC/DC LED bulb ideal for solar home systems and backup lighting.', E'Power: 12W\nVoltage: 12V DC / 220V AC\nColor: Cool Daylight 6500K\nWarranty: 1 year', 420, 650, 580, 60, 15, '1 year', '["https://images.unsplash.com/photo-1558089687-f282ffcbc126?auto=format&fit=crop&w=700&q=85"]'::jsonb, '[]'::jsonb, FALSE, TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_sub_id FROM public.categories WHERE slug = 'chargers-adapters' LIMIT 1;
    INSERT INTO public.products (name, slug, category_id, brand, model, sku, short_description, description, specifications, purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published)
    VALUES ('Smart 12V/24V 20A Battery Charger', 'smart-12v-24v-20a-battery-charger', v_sub_id, 'Suoer', 'SON-20A', 'ELC-CHG-20A', 'Automatic multi-stage smart charger for lithium & lead-acid batteries', 'Fast automatic 12V/24V battery charger with LCD display, reverse polarity & overcharge protection.', E'Output: 12V / 24V Auto\nCurrent: 20A\nDisplay: Digital LCD\nProtection: Short-circuit & Reverse', 4800, 6500, 6100, 22, 5, '1 year', '["https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=700&q=85"]'::jsonb, '[]'::jsonb, FALSE, TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_sub_id FROM public.categories WHERE slug = 'cables-wires' LIMIT 1;
    INSERT INTO public.products (name, slug, category_id, brand, model, sku, short_description, description, specifications, purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published)
    VALUES ('Heavy Duty 3-Core Copper Power Cable', 'heavy-duty-3-core-copper-power-cable', v_sub_id, 'Pakistan Cables', 'PC-3C-4MM', 'ELC-CBL-3C4', '100% pure copper flexible power & inverter wiring cable', 'Flame-retardant pure copper 3-core cable suitable for inverters, AC units and electronics.', E'Conductor: 99.9% Pure Copper\nSize: 4mm 3-Core\nRoll Length: 90m\nInsulation: Double PVC', 14500, 17500, 16800, 25, 5, '1 year', '["https://images.unsplash.com/photo-1601524909162-ae8725290836?auto=format&fit=crop&w=700&q=85"]'::jsonb, '[]'::jsonb, FALSE, TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_sub_id FROM public.categories WHERE slug = 'solar-dc-fans' LIMIT 1;
    INSERT INTO public.products (name, slug, category_id, brand, model, sku, short_description, description, specifications, purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published)
    VALUES ('AC/DC Inverter Ceiling Fan 56"', 'ac-dc-inverter-ceiling-fan-56', v_sub_id, 'Royal / Pak Fan', 'ACDC-56', 'ELC-FAN-56', 'Low-wattage 30W BLDC solar ceiling fan with remote', 'High-airflow 56-inch AC/DC BLDC ceiling fan that saves up to 65% electricity and runs on solar/UPS.', E'Power: 30W BLDC\nSweep: 56 inch\nInput: 12V DC / 220V AC\nControl: Remote Included', 8200, 10500, 9900, 16, 4, '2 years motor', '["https://images.unsplash.com/photo-1618941716939-553df3c6c278?auto=format&fit=crop&w=700&q=85"]'::jsonb, '[]'::jsonb, FALSE, TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_sub_id FROM public.categories WHERE slug = 'switches-breakers' LIMIT 1;
    INSERT INTO public.products (name, slug, category_id, brand, model, sku, short_description, description, specifications, purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published)
    VALUES ('Smart Voltage Protector & Wi-Fi Breaker', 'smart-voltage-protector-wifi-breaker', v_sub_id, 'Tomzn', 'TOVPD-63A', 'ELC-SWT-63A', 'Digital over/under voltage protection with Wi-Fi app control', 'DIN-rail 63A voltage & current protector with real-time kWh meter and mobile app switch.', E'Rating: 63A 220V\nProtection: Over/Under Voltage & Current\nControl: Smart App + Manual\nMount: DIN Rail', 2900, 4200, 3900, 30, 8, '1 year', '["https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=700&q=85"]'::jsonb, '[]'::jsonb, FALSE, TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_sub_id FROM public.categories WHERE slug = 'extension-boards-plugs' LIMIT 1;
    INSERT INTO public.products (name, slug, category_id, brand, model, sku, short_description, description, specifications, purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published)
    VALUES ('Heavy Duty 6-Way Surge Power Strip + USB', 'heavy-duty-6-way-surge-power-strip-usb', v_sub_id, 'LDNIO', 'SC-3604', 'ELC-EXT-6W', 'Fireproof surge-protected extension board with fast USB ports', 'Universal 6-socket heavy-duty power strip with master switch, overload fuse and 4 USB ports.', E'Sockets: 6 Universal + 4 USB\nCable: 2m Heavy Copper\nMax Load: 2500W\nSafety: Overload Breaker', 1950, 2850, 2600, 35, 10, '6 months', '["https://images.unsplash.com/photo-1544724569-5f546fd6f2b5?auto=format&fit=crop&w=700&q=85"]'::jsonb, '[]'::jsonb, FALSE, TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;

    SELECT id INTO v_sub_id FROM public.categories WHERE slug = 'meters-voltage-testers' LIMIT 1;
    INSERT INTO public.products (name, slug, category_id, brand, model, sku, short_description, description, specifications, purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling, published)
    VALUES ('Digital AC/DC Clamp Multimeter 600A', 'digital-ac-dc-clamp-multimeter-600a', v_sub_id, 'UNI-T', 'UT204+', 'ELC-MTR-204', 'True-RMS AC/DC clamp meter for solar & electronic testing', 'Accurate digital clamp multimeter for measuring DC solar array current, AC voltage, continuity and capacitance.', E'Current: 600A AC/DC\nVoltage: 600V AC/DC\nFeature: True RMS + NCV\nDisplay: Backlit LCD', 7800, 9800, 9400, 14, 3, '1 year', '["https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=700&q=85"]'::jsonb, '[]'::jsonb, FALSE, TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;
  END IF;

  IF (SELECT COUNT(*) FROM public.installation_gallery) = 0 THEN
    INSERT INTO public.installation_gallery (category, title, capacity, location, description, image_url, sort_order) VALUES
      ('8 Solar Panels', '8 Solar Panels Home System (4.4 kW)', '8 Panels · 4.4 kW', 'Residential Rooftop', 'Ideal for small-to-medium homes: runs fans, lights, LED TV, fridge and 1 inverter AC comfortably.', 'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=1000&q=85', 1),
      ('8 Solar Panels', '8-Panel Elevated Frame Solar Setup', '8 × 550W Mono', 'Home Terrace', 'Galvanized elevated steel structure with neat DC conduit wiring and surge protection.', 'https://images.unsplash.com/photo-1559302504-64aae6ca6b6d?auto=format&fit=crop&w=1000&q=85', 2),
      ('12 Solar Panels', '12 Solar Panels Hybrid Setup (6.6 kW)', '12 Panels · 6.6 kW', 'Family Residence', 'Popular 6kW–8kW home package supporting 2 inverter ACs, water pump and full home backup.', 'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=1000&q=85', 3),
      ('12 Solar Panels', '12-Panel Bifacial Roof Array', '12 × 585W Bifacial', 'Modern Villa', 'High-yield bifacial modules mounted on wind-tested L2 galvanized stands.', 'https://images.unsplash.com/photo-1613665813446-82a78c468a1d?auto=format&fit=crop&w=1000&q=85', 4),
      ('16 Solar Panels', '16 Solar Panels Complete Villa System (8.8 kW)', '16 Panels · 8.8 kW', 'Large Home / Office', 'Heavy-duty 8–10kW solar array designed for multiple ACs, net metering and lithium backup.', 'https://images.unsplash.com/photo-1497440001374-f26997328c1b?auto=format&fit=crop&w=1000&q=85', 5),
      ('16 Solar Panels', '16-Panel Dual-String Commercial Roof', '16 × 550W N-Type', 'Office & Plaza', 'Balanced dual-MPPT string layout for maximum daytime generation and zero shading loss.', 'https://images.unsplash.com/photo-1595437193398-f24279553f4f?auto=format&fit=crop&w=1000&q=85', 6),
      ('Big Plant', 'Industrial & Factory Solar Plant (50 kW+)', '50 kW – 200 kW+', 'Industrial Estate', 'Turnkey commercial & factory solar power plants with three-phase on-grid inverters and earthing.', 'https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?auto=format&fit=crop&w=1000&q=85', 7),
      ('Big Plant', 'Agricultural & Commercial Ground-Mount Plant', '30 kW – 100 kW', 'Farm / Warehouse', 'Large-scale ground & warehouse roof structures engineered for continuous daytime load.', 'https://images.unsplash.com/photo-1466611653911-95081537e5b7?auto=format&fit=crop&w=1000&q=85', 8),
      ('Inverter Installation', 'Hybrid Inverter & Lithium Battery Wall Setup', '6 kW – 12 kW Hybrid', 'Indoor Control Room', 'Clean wall-mounted hybrid inverter installation with DC/AC distribution box, SPD and breakers.', 'https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=1000&q=85', 9),
      ('Inverter Installation', 'Smart Inverter & LiFePO4 Rack Integration', '51.2V Lithium Bank', 'Backup Power Room', 'Professionally dressed DC busbars, battery BMS communication cable and changeover protection.', 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=1000&q=85', 10);
  END IF;

  IF (SELECT COUNT(*) FROM public.project_categories) = 0 THEN
    INSERT INTO public.project_categories (name, slug, description, sort_order) VALUES
      ('Home Solar Projects', 'home-solar-projects', 'Residential rooftop solar & backup systems', 1),
      ('Commercial & Office Projects', 'commercial-office-projects', 'Offices, plazas, clinics and retail stores', 2),
      ('Industrial & Big Plants', 'industrial-big-plants', 'High-capacity factory & agricultural solar plants', 3),
      ('Inverter & Battery Systems', 'inverter-battery-systems', 'Hybrid inverters and lithium battery banks', 4)
    ON CONFLICT (slug) DO NOTHING;

    INSERT INTO public.completed_projects (category_id, title, location, capacity, completion_date, description, images, videos, featured, published)
    SELECT id, '10 kW Hybrid Home Solar System', 'Model Town', '10 kW · 16 Panels', '2026-03',
           'Complete 16-panel monocrystalline rooftop installation with elevated galvanized structure and smart net-metering inverter.',
           '["https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=1000&q=85","https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=1000&q=85"]'::jsonb,
           '[]'::jsonb, TRUE, TRUE
    FROM public.project_categories WHERE slug = 'home-solar-projects';

    INSERT INTO public.completed_projects (category_id, title, location, capacity, completion_date, description, images, videos, featured, published)
    SELECT id, '25 kW Plaza & Office On-Grid Array', 'Main Commercial Market', '25 kW On-Grid', '2026-02',
           'Commercial rooftop solar project powering daytime HVAC and office loads with balanced dual-MPPT string protection.',
           '["https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?auto=format&fit=crop&w=1000&q=85"]'::jsonb,
           '[]'::jsonb, TRUE, TRUE
    FROM public.project_categories WHERE slug = 'commercial-office-projects';

    INSERT INTO public.completed_projects (category_id, title, location, capacity, completion_date, description, images, videos, featured, published)
    SELECT id, '80 kW Factory Solar Power Plant', 'Industrial Estate', '80 kW Three-Phase', '2026-01',
           'Large-scale industrial solar plant delivering major daytime electricity savings with full AC/DC surge protection and earthing.',
           '["https://images.unsplash.com/photo-1466611653911-95081537e5b7?auto=format&fit=crop&w=1000&q=85"]'::jsonb,
           '[]'::jsonb, TRUE, TRUE
    FROM public.project_categories WHERE slug = 'industrial-big-plants';

    INSERT INTO public.completed_projects (category_id, title, location, capacity, completion_date, description, images, videos, featured, published)
    SELECT id, '8 kW Hybrid Inverter & 10 kWh Lithium Bank', 'Residential Villa', '8 kW + 10 kWh LiFePO4', '2026-04',
           'Neat indoor control wall with Growatt hybrid inverter, DC/AC breaker box, and Pytes 10kWh lithium storage.',
           '["https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=1000&q=85","https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=1000&q=85"]'::jsonb,
           '[]'::jsonb, FALSE, TRUE
    FROM public.project_categories WHERE slug = 'inverter-battery-systems';
  END IF;
END $$;
