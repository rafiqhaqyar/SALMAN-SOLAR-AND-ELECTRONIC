import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const app = express();
const port = Number(process.env.PORT || 5000);
const jwtSecret = process.env.JWT_SECRET || 'development-only-secret-change-me';

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'salman_electronics'
};

let pool;

const ALLOWED_SLUG_TABLES = new Set([
  'categories',
  'products',
  'project_categories',
  'completed_projects'
]);

const sanitizeUrl = (value) => {
  const s = String(value || '').trim();
  if (!s) return '';
  if (s.startsWith('/uploads/')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return s;
  } catch {
    return '';
  }
  return '';
};

const toSlug = (text) =>
  String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `item-${Date.now()}`;

const parseMedia = (value) => {
  if (Array.isArray(value)) return value.map(sanitizeUrl).filter(Boolean);
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    const arr = Array.isArray(parsed) ? parsed : [String(parsed)];
    return arr.map(sanitizeUrl).filter(Boolean);
  } catch {
    return [sanitizeUrl(value)].filter(Boolean);
  }
};

const formatProduct = (p) => ({
  ...p,
  category_id: p.category_id !== null && p.category_id !== undefined ? Number(p.category_id) : null,
  purchase_price: Number(p.purchase_price || 0),
  selling_price: Number(p.selling_price || 0),
  discount_price: p.discount_price !== null && p.discount_price !== undefined ? Number(p.discount_price) : null,
  stock: Number(p.stock || 0),
  min_stock: Number(p.min_stock || 0),
  featured: Number(p.featured || 0),
  best_selling: Number(p.best_selling || 0),
  published: Number(p.published ?? 1),
  images: parseMedia(p.images),
  videos: parseMedia(p.videos)
});

async function ensureUniqueSlug(table, baseName, excludeId = null) {
  if (!ALLOWED_SLUG_TABLES.has(table)) {
    throw new Error('Invalid table');
  }
  const base = toSlug(baseName);
  let candidate = base;
  let counter = 2;
  while (true) {
    const params = excludeId ? [candidate, excludeId] : [candidate];
    const sql = excludeId
      ? `SELECT id FROM \`${table}\` WHERE slug = ? AND id <> ? LIMIT 1`
      : `SELECT id FROM \`${table}\` WHERE slug = ? LIMIT 1`;
    const [rows] = await pool.query(sql, params);
    if (!rows.length) return candidate;
    candidate = `${base}-${counter++}`;
  }
}

async function ensureSchemaTables() {
  const bootstrapConn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password
  });

  await bootstrapConn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await bootstrapConn.end();

  if (!pool) {
    pool = mysql.createPool({
      ...dbConfig,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      multipleStatements: false
    });
  }

  const schemaSql = fs.readFileSync(path.resolve('server/schema.sql'), 'utf8');
  const statements = schemaSql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s && !/^CREATE DATABASE/i.test(s) && !/^USE /i.test(s));

  for (const stmt of statements) {
    await pool.query(stmt);
  }

  // Safely add parent_id and image_url to existing categories tables
  const [catCols] = await pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'categories'`,
    [dbConfig.database]
  );
  const colNames = new Set(catCols.map((c) => c.COLUMN_NAME));
  if (!colNames.has('parent_id')) {
    await pool.query(
      'ALTER TABLE categories ADD COLUMN parent_id INT NULL, ADD CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL'
    );
  }
  if (!colNames.has('image_url')) {
    await pool.query('ALTER TABLE categories ADD COLUMN image_url TEXT');
  }
}

async function initDatabase() {
  await ensureSchemaTables();

  const roles = [
    [1, 'Super Admin'],
    [2, 'Manager'],
    [3, 'Sales Staff'],
    [4, 'Inventory Staff'],
    [5, 'Accountant'],
    [6, 'Installation Staff'],
    [7, 'Editor']
  ];
  for (const [id, name] of roles) {
    await pool.query('INSERT IGNORE INTO roles (id, name) VALUES (?, ?)', [id, name]);
  }

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@salmanelectronics.pk';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@12345';
  const [[{ count: userCount }]] = await pool.query('SELECT COUNT(*) AS count FROM users');
  if (!userCount) {
    await pool.query(
      'INSERT INTO users (name, email, password, role_id) VALUES (?, ?, ?, ?)',
      ['Super Admin', adminEmail, bcrypt.hashSync(adminPassword, 12), 1]
    );
  }
  const editorEmail = process.env.EDITOR_EMAIL || 'editor@salmanelectronics.pk';
  const editorPassword = process.env.EDITOR_PASSWORD || 'Editor@12345';
  const [[{ count: editorCount }]] = await pool.query('SELECT COUNT(*) AS count FROM users WHERE role_id = 7');
  if (!editorCount) {
    await pool.query(
      'INSERT IGNORE INTO users (name, email, password, role_id) VALUES (?, ?, ?, ?)',
      ['Editor User', editorEmail, bcrypt.hashSync(editorPassword, 12), 7]
    );
  }

  const [[{ count: categoryCount }]] = await pool.query('SELECT COUNT(*) AS count FROM categories');
  if (!categoryCount) {
    const seedCategories = [
      ['Solar Panels', 'High-efficiency monocrystalline & bifacial modules', 'sun', 1],
      ['Solar Inverters', 'On-grid, off-grid and hybrid inverter systems', 'zap', 2],
      ['Lithium Batteries', 'Long-life LiFePO4 energy storage solutions', 'battery', 3],
      ['Solar Accessories', 'DC cables, breakers, MC4 connectors and mounts', 'grid', 4],
      ['Electrical Equipment', 'Distribution panels, protection and switchgear', 'shield', 5],
      ['Electronic Products', 'Home appliances, smart meters and electronics', 'package', 6]
    ];

    const categoryIds = {};
    for (const [name, description, icon, sortOrder] of seedCategories) {
      const slug = toSlug(name);
      const [res] = await pool.query(
        'INSERT INTO categories (name, slug, description, icon, sort_order) VALUES (?, ?, ?, ?, ?)',
        [name, slug, description, icon, sortOrder]
      );
      categoryIds[name] = res.insertId;
    }

    const seedProducts = [
      [
        'Longi 550W Mono Solar Panel',
        'longi-550w-mono-solar-panel',
        categoryIds['Solar Panels'],
        'Longi',
        'LR5-550M',
        'SOL-LNG-550',
        'High-efficiency monocrystalline module',
        'Premium 550W solar module built for high yield and durable long-term performance.',
        'Type: Monocrystalline\nPower: 550W\nEfficiency: 21.1%\nWarranty: 12 years product',
        42000,
        48500,
        46900,
        18,
        5,
        '12-year product / 25-year performance',
        JSON.stringify(['https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=900&q=85']),
        JSON.stringify([]),
        1,
        1
      ],
      [
        'Growatt 6kW Hybrid Inverter',
        'growatt-6kw-hybrid-inverter',
        categoryIds['Solar Inverters'],
        'Growatt',
        'SPH 6000',
        'INV-GRW-6000',
        'Smart hybrid inverter for solar and battery systems',
        'Reliable six-kilowatt hybrid inverter with intelligent battery management and Wi-Fi monitoring.',
        'Capacity: 6kW\nSystem: Hybrid\nVoltage: 48V\nWarranty: 5 years',
        215000,
        255000,
        248000,
        9,
        3,
        '5 years',
        JSON.stringify(['https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=900&q=85']),
        JSON.stringify([]),
        1,
        1
      ],
      [
        'Pytes 10kWh Lithium Battery',
        'pytes-10kwh-lithium-battery',
        categoryIds['Lithium Batteries'],
        'Pytes',
        'V5',
        'BAT-PYT-10',
        'Long-life LiFePO4 energy storage',
        'Safe, modular lithium battery with strong depth-of-discharge and long cycle life.',
        'Capacity: 10kWh\nChemistry: LiFePO4\nVoltage: 51.2V\nCycles: 6000+',
        780000,
        895000,
        865000,
        6,
        2,
        '5 years',
        JSON.stringify(['https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=900&q=85']),
        JSON.stringify([]),
        1,
        1
      ],
      [
        'Solar DC Cable 6mm',
        'solar-dc-cable-6mm',
        categoryIds['Solar Accessories'],
        'Generic',
        'DC-6',
        'ACC-CBL-6',
        'Weather-resistant photovoltaic cable',
        'UV-resistant twin DC cable for dependable solar connections.',
        'Cross section: 6mm²\nType: Twin DC\nLength: 100m\nRating: 1500V',
        9500,
        12500,
        11900,
        42,
        10,
        '1 year',
        JSON.stringify(['https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?auto=format&fit=crop&w=900&q=85']),
        JSON.stringify([]),
        0,
        0
      ]
    ];

    for (const row of seedProducts) {
      await pool.query(
        `INSERT INTO products (
          name, slug, category_id, brand, model, sku, short_description, description, specifications,
          purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }

  // Ensure main categories have default pictures if empty
  const defaultMainCategoryImages = {
    'solar-panels': 'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=700&q=85',
    'solar-inverters': 'https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=700&q=85',
    'lithium-batteries': 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=700&q=85',
    'solar-accessories': 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?auto=format&fit=crop&w=700&q=85',
    'electrical-equipment': 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=700&q=85',
    'electronic-products': 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=700&q=85'
  };
  for (const [slug, imgUrl] of Object.entries(defaultMainCategoryImages)) {
    await pool.query(
      "UPDATE categories SET image_url = ? WHERE slug = ? AND (image_url IS NULL OR image_url = '')",
      [imgUrl, slug]
    );
  }

  // Ensure Electronic Devices parent category & electronic subcategories with pictures exist
  let [[electronicParent]] = await pool.query(
    "SELECT id FROM categories WHERE slug IN ('electronic-products', 'electronic-devices') LIMIT 1"
  );
  if (!electronicParent) {
    const [r] = await pool.query(
      'INSERT INTO categories (name, slug, description, icon, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      [
        'Electronic Products',
        'electronic-products',
        'Bulbs, chargers, cables, fans & everyday electronic devices',
        'package',
        defaultMainCategoryImages['electronic-products'],
        6
      ]
    );
    electronicParent = { id: r.insertId };
  }

  const electronicSubSeeds = [
    {
      name: 'Bulbs & LED Lights',
      slug: 'bulbs-led-lights',
      description: 'AC/DC solar LED bulbs, floodlights & tube lights',
      icon: 'lightbulb',
      image_url: 'https://images.unsplash.com/photo-1558089687-f282ffcbc126?auto=format&fit=crop&w=700&q=85',
      sort_order: 11,
      product: {
        name: '12W AC/DC Solar LED Bulb',
        slug: '12w-ac-dc-solar-led-bulb',
        brand: 'Philips / SolarLite',
        model: 'SL-12W-ACDC',
        sku: 'ELC-BLB-12W',
        short_description: 'Bright 12W rechargeable & DC-compatible LED bulb',
        description: 'Energy-saving 12W AC/DC LED bulb ideal for solar home systems and backup lighting.',
        specifications: 'Power: 12W\nVoltage: 12V DC / 220V AC\nColor: Cool Daylight 6500K\nWarranty: 1 year',
        purchase_price: 420,
        selling_price: 650,
        discount_price: 580,
        stock: 60,
        min_stock: 15,
        warranty: '1 year'
      }
    },
    {
      name: 'Chargers & Adapters',
      slug: 'chargers-adapters',
      description: 'Battery chargers, fast USB adapters & DC power supplies',
      icon: 'plug',
      image_url: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=700&q=85',
      sort_order: 12,
      product: {
        name: 'Smart 12V/24V 20A Battery Charger',
        slug: 'smart-12v-24v-20a-battery-charger',
        brand: 'Suoer',
        model: 'SON-20A',
        sku: 'ELC-CHG-20A',
        short_description: 'Automatic multi-stage smart charger for lithium & lead-acid batteries',
        description: 'Fast automatic 12V/24V battery charger with LCD display, reverse polarity & overcharge protection.',
        specifications: 'Output: 12V / 24V Auto\nCurrent: 20A\nDisplay: Digital LCD\nProtection: Short-circuit & Reverse',
        purchase_price: 4800,
        selling_price: 6500,
        discount_price: 6100,
        stock: 22,
        min_stock: 5,
        warranty: '1 year'
      }
    },
    {
      name: 'Cables & Wires',
      slug: 'cables-wires',
      description: 'Pure copper AC/DC power cables, extension wires & leads',
      icon: 'plug',
      image_url: 'https://images.unsplash.com/photo-1601524909162-ae8725290836?auto=format&fit=crop&w=700&q=85',
      sort_order: 13,
      product: {
        name: 'Heavy Duty 3-Core Copper Power Cable',
        slug: 'heavy-duty-3-core-copper-power-cable',
        brand: 'Pakistan Cables',
        model: 'PC-3C-4MM',
        sku: 'ELC-CBL-3C4',
        short_description: '100% pure copper flexible power & inverter wiring cable',
        description: 'Flame-retardant pure copper 3-core cable suitable for inverters, AC units and electronics.',
        specifications: 'Conductor: 99.9% Pure Copper\nSize: 4mm 3-Core\nRoll Length: 90m\nInsulation: Double PVC',
        purchase_price: 14500,
        selling_price: 17500,
        discount_price: 16800,
        stock: 25,
        min_stock: 5,
        warranty: '1 year'
      }
    },
    {
      name: 'Solar & DC Fans',
      slug: 'solar-dc-fans',
      description: '12V DC brushless ceiling, pedestal & table fans',
      icon: 'fan',
      image_url: 'https://images.unsplash.com/photo-1618941716939-553df3c6c278?auto=format&fit=crop&w=700&q=85',
      sort_order: 14,
      product: {
        name: 'AC/DC Inverter Ceiling Fan 56"',
        slug: 'ac-dc-inverter-ceiling-fan-56',
        brand: 'Royal / Pak Fan',
        model: 'ACDC-56',
        sku: 'ELC-FAN-56',
        short_description: 'Low-wattage 30W BLDC solar ceiling fan with remote',
        description: 'High-airflow 56-inch AC/DC BLDC ceiling fan that saves up to 65% electricity and runs on solar/UPS.',
        specifications: 'Power: 30W BLDC\nSweep: 56 inch\nInput: 12V DC / 220V AC\nControl: Remote Included',
        purchase_price: 8200,
        selling_price: 10500,
        discount_price: 9900,
        stock: 16,
        min_stock: 4,
        warranty: '2 years motor'
      }
    },
    {
      name: 'Switches & Breakers',
      slug: 'switches-breakers',
      description: 'MCB breakers, Wi-Fi smart switches & surge protectors',
      icon: 'shield',
      image_url: 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=700&q=85',
      sort_order: 15,
      product: {
        name: 'Smart Voltage Protector & Wi-Fi Breaker',
        slug: 'smart-voltage-protector-wifi-breaker',
        brand: 'Tomzn',
        model: 'TOVPD-63A',
        sku: 'ELC-SWT-63A',
        short_description: 'Digital over/under voltage protection with Wi-Fi app control',
        description: 'DIN-rail 63A voltage & current protector with real-time kWh meter and mobile app switch.',
        specifications: 'Rating: 63A 220V\nProtection: Over/Under Voltage & Current\nControl: Smart App + Manual\nMount: DIN Rail',
        purchase_price: 2900,
        selling_price: 4200,
        discount_price: 3900,
        stock: 30,
        min_stock: 8,
        warranty: '1 year'
      }
    },
    {
      name: 'Extension Boards & Plugs',
      slug: 'extension-boards-plugs',
      description: 'Surge-protected power strips, multi-sockets & travel plugs',
      icon: 'plug',
      image_url: 'https://images.unsplash.com/photo-1544724569-5f546fd6f2b5?auto=format&fit=crop&w=700&q=85',
      sort_order: 16,
      product: {
        name: 'Heavy Duty 6-Way Surge Power Strip + USB',
        slug: 'heavy-duty-6-way-surge-power-strip-usb',
        brand: 'LDNIO',
        model: 'SC-3604',
        sku: 'ELC-EXT-6W',
        short_description: 'Fireproof surge-protected extension board with fast USB ports',
        description: 'Universal 6-socket heavy-duty power strip with master switch, overload fuse and 4 USB ports.',
        specifications: 'Sockets: 6 Universal + 4 USB\nCable: 2m Heavy Copper\nMax Load: 2500W\nSafety: Overload Breaker',
        purchase_price: 1950,
        selling_price: 2850,
        discount_price: 2600,
        stock: 35,
        min_stock: 10,
        warranty: '6 months'
      }
    },
    {
      name: 'Meters & Voltage Testers',
      slug: 'meters-voltage-testers',
      description: 'Digital clamp meters, multimeters & solar watt meters',
      icon: 'cpu',
      image_url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=700&q=85',
      sort_order: 17,
      product: {
        name: 'Digital AC/DC Clamp Multimeter 600A',
        slug: 'digital-ac-dc-clamp-multimeter-600a',
        brand: 'UNI-T',
        model: 'UT204+',
        sku: 'ELC-MTR-204',
        short_description: 'True-RMS AC/DC clamp meter for solar & electronic testing',
        description: 'Accurate digital clamp multimeter for measuring DC solar array current, AC voltage, continuity and capacitance.',
        specifications: 'Current: 600A AC/DC\nVoltage: 600V AC/DC\nFeature: True RMS + NCV\nDisplay: Backlit LCD',
        purchase_price: 7800,
        selling_price: 9800,
        discount_price: 9400,
        stock: 14,
        min_stock: 3,
        warranty: '1 year'
      }
    }
  ];

  for (const sub of electronicSubSeeds) {
    let [[existingCat]] = await pool.query('SELECT id FROM categories WHERE slug = ? LIMIT 1', [
      sub.slug
    ]);
    if (!existingCat) {
      const [catRes] = await pool.query(
        'INSERT INTO categories (parent_id, name, slug, description, icon, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          electronicParent.id,
          sub.name,
          sub.slug,
          sub.description,
          sub.icon,
          sub.image_url,
          sub.sort_order
        ]
      );
      existingCat = { id: catRes.insertId };
    }
    const p = sub.product;
    const [[existingProd]] = await pool.query('SELECT id FROM products WHERE slug = ? LIMIT 1', [
      p.slug
    ]);
    if (!existingProd) {
      await pool.query(
        `INSERT INTO products (
          name, slug, category_id, brand, model, sku, short_description, description, specifications,
          purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos, featured, best_selling
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.name,
          p.slug,
          existingCat.id,
          p.brand,
          p.model,
          p.sku,
          p.short_description,
          p.description,
          p.specifications,
          p.purchase_price,
          p.selling_price,
          p.discount_price,
          p.stock,
          p.min_stock,
          p.warranty,
          JSON.stringify([sub.image_url]),
          JSON.stringify([]),
          0,
          1
        ]
      );
    }
  }

  const defaults = {
    company_name: 'Salman Solar & Electronics',
    tagline: 'Solar & Electronics',
    logo_url: '',
    public_url: '',
    whatsapp: '+923052617230',
    phone: '03052617230',
    email: 'sales@salmanelectronics.pk',
    address: 'Main Market, Pakistan',
    currency: 'PKR',
    tax: '0',
    delivery: '500'
  };
  for (const [key, value] of Object.entries(defaults)) {
    await pool.query('INSERT IGNORE INTO settings (`key`, `value`) VALUES (?, ?)', [key, value]);
  }
  await pool.query(
    "UPDATE settings SET `value` = '03052617230' WHERE `key` = 'phone' AND `value` IN ('', '+92 300 1234567', '+923001234567')"
  );
  await pool.query(
    "UPDATE settings SET `value` = '+923052617230' WHERE `key` = 'whatsapp' AND `value` IN ('', '+923001234567', '+92 300 1234567')"
  );

  const [[{ count: galleryCount }]] = await pool.query('SELECT COUNT(*) AS count FROM installation_gallery');
  if (!galleryCount) {
    const gallerySeeds = [
      [
        '8 Solar Panels',
        '8 Solar Panels Home System (4.4 kW)',
        '8 Panels · 4.4 kW',
        'Residential Rooftop',
        'Ideal for small-to-medium homes: runs fans, lights, LED TV, fridge and 1 inverter AC comfortably.',
        'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=1000&q=85',
        1
      ],
      [
        '8 Solar Panels',
        '8-Panel Elevated Frame Solar Setup',
        '8 × 550W Mono',
        'Home Terrace',
        'Galvanized elevated steel structure with neat DC conduit wiring and surge protection.',
        'https://images.unsplash.com/photo-1559302504-64aae6ca6b6d?auto=format&fit=crop&w=1000&q=85',
        2
      ],
      [
        '12 Solar Panels',
        '12 Solar Panels Hybrid Setup (6.6 kW)',
        '12 Panels · 6.6 kW',
        'Family Residence',
        'Popular 6kW–8kW home package supporting 2 inverter ACs, water pump and full home backup.',
        'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=1000&q=85',
        3
      ],
      [
        '12 Solar Panels',
        '12-Panel Bifacial Roof Array',
        '12 × 585W Bifacial',
        'Modern Villa',
        'High-yield bifacial modules mounted on wind-tested L2 galvanized stands.',
        'https://images.unsplash.com/photo-1613665813446-82a78c468a1d?auto=format&fit=crop&w=1000&q=85',
        4
      ],
      [
        '16 Solar Panels',
        '16 Solar Panels Complete Villa System (8.8 kW)',
        '16 Panels · 8.8 kW',
        'Large Home / Office',
        'Heavy-duty 8–10kW solar array designed for multiple ACs, net metering and lithium backup.',
        'https://images.unsplash.com/photo-1497440001374-f26997328c1b?auto=format&fit=crop&w=1000&q=85',
        5
      ],
      [
        '16 Solar Panels',
        '16-Panel Dual-String Commercial Roof',
        '16 × 550W N-Type',
        'Office & Plaza',
        'Balanced dual-MPPT string layout for maximum daytime generation and zero shading loss.',
        'https://images.unsplash.com/photo-1595437193398-f24279553f4f?auto=format&fit=crop&w=1000&q=85',
        6
      ],
      [
        'Big Plant',
        'Industrial & Factory Solar Plant (50 kW+)',
        '50 kW – 200 kW+',
        'Industrial Estate',
        'Turnkey commercial & factory solar power plants with three-phase on-grid inverters and earthing.',
        'https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?auto=format&fit=crop&w=1000&q=85',
        7
      ],
      [
        'Big Plant',
        'Agricultural & Commercial Ground-Mount Plant',
        '30 kW – 100 kW',
        'Farm / Warehouse',
        'Large-scale ground & warehouse roof structures engineered for continuous daytime load.',
        'https://images.unsplash.com/photo-1466611653911-95081537e5b7?auto=format&fit=crop&w=1000&q=85',
        8
      ],
      [
        'Inverter Installation',
        'Hybrid Inverter & Lithium Battery Wall Setup',
        '6 kW – 12 kW Hybrid',
        'Indoor Control Room',
        'Clean wall-mounted hybrid inverter installation with DC/AC distribution box, SPD and breakers.',
        'https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=1000&q=85',
        9
      ],
      [
        'Inverter Installation',
        'Smart Inverter & LiFePO4 Rack Integration',
        '51.2V Lithium Bank',
        'Backup Power Room',
        'Professionally dressed DC busbars, battery BMS communication cable and changeover protection.',
        'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=1000&q=85',
        10
      ]
    ];

    for (const row of gallerySeeds) {
      await pool.query(
        'INSERT INTO installation_gallery (category, title, capacity, location, description, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
        row
      );
    }
  }

  const [[{ count: projCatCount }]] = await pool.query('SELECT COUNT(*) AS count FROM project_categories');
  if (!projCatCount) {
    const seedProjCats = [
      ['Home Solar Projects', 'Residential rooftop solar & backup systems', 1],
      ['Commercial & Office Projects', 'Offices, plazas, clinics and retail stores', 2],
      ['Industrial & Big Plants', 'High-capacity factory & agricultural solar plants', 3],
      ['Inverter & Battery Systems', 'Hybrid inverters and lithium battery banks', 4]
    ];
    const projCatIds = {};
    for (const [name, description, sortOrder] of seedProjCats) {
      const slug = toSlug(name);
      const [r] = await pool.query(
        'INSERT INTO project_categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)',
        [name, slug, description, sortOrder]
      );
      projCatIds[name] = r.insertId;
    }

    const seedCompletedProjects = [
      [
        projCatIds['Home Solar Projects'],
        '10 kW Hybrid Home Solar System',
        'Model Town',
        '10 kW · 16 Panels',
        '2026-03',
        'Complete 16-panel monocrystalline rooftop installation with elevated galvanized structure and smart net-metering inverter.',
        JSON.stringify([
          'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=1000&q=85',
          'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=1000&q=85'
        ]),
        JSON.stringify([]),
        1,
        1
      ],
      [
        projCatIds['Commercial & Office Projects'],
        '25 kW Plaza & Office On-Grid Array',
        'Main Commercial Market',
        '25 kW On-Grid',
        '2026-02',
        'Commercial rooftop solar project powering daytime HVAC and office loads with balanced dual-MPPT string protection.',
        JSON.stringify([
          'https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?auto=format&fit=crop&w=1000&q=85'
        ]),
        JSON.stringify([]),
        1,
        1
      ],
      [
        projCatIds['Industrial & Big Plants'],
        '80 kW Factory Solar Power Plant',
        'Industrial Estate',
        '80 kW Three-Phase',
        '2026-01',
        'Large-scale industrial solar plant delivering major daytime electricity savings with full AC/DC surge protection and earthing.',
        JSON.stringify([
          'https://images.unsplash.com/photo-1466611653911-95081537e5b7?auto=format&fit=crop&w=1000&q=85'
        ]),
        JSON.stringify([]),
        1,
        1
      ],
      [
        projCatIds['Inverter & Battery Systems'],
        '8 kW Hybrid Inverter & 10 kWh Lithium Bank',
        'Residential Villa',
        '8 kW + 10 kWh LiFePO4',
        '2026-04',
        'Neat indoor control wall with Growatt hybrid inverter, DC/AC breaker box, and Pytes 10kWh lithium storage.',
        JSON.stringify([
          'https://images.unsplash.com/photo-1624397640148-949b1732bb0a?auto=format&fit=crop&w=1000&q=85',
          'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=1000&q=85'
        ]),
        JSON.stringify([]),
        0,
        1
      ]
    ];

    for (const row of seedCompletedProjects) {
      await pool.query(
        `INSERT INTO completed_projects
         (category_id, title, location, capacity, completion_date, description, images, videos, featured, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }
}

app.disable('x-powered-by');
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false
  })
);
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static('server/uploads', { dotfiles: 'deny', fallthrough: false }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please wait 15 minutes and try again.' }
});

fs.mkdirSync('server/uploads', { recursive: true });
fs.mkdirSync('server/backups', { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, 'server/uploads'),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeBase = path
      .basename(file.originalname || 'file', ext)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 32);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safeBase || 'media'}${ext}`);
  }
});

const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg'
]);

const allowedExtensions = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.mp4',
  '.webm',
  '.mov',
  '.ogg'
]);

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (allowedMimeTypes.has(file.mimetype) && allowedExtensions.has(ext)) {
      return cb(null, true);
    }
    cb(new Error('Unsupported file type. Upload JPG, PNG, WebP, GIF images or MP4, WebM, MOV short videos.'));
  }
});

function auth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    req.user = jwt.verify(token, jwtSecret);
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired session' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'Super Admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: dbConfig.database });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  try {
    let rows;
    try {
      [rows] = await pool.query(
        'SELECT u.*, r.name AS role FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE LOWER(u.email) = ? LIMIT 1',
        [email]
      );
    } catch (dbErr) {
      if (dbErr?.code === 'ER_BAD_DB_ERROR' || dbErr?.code === 'ER_NO_SUCH_TABLE') {
        await initDatabase();
        [rows] = await pool.query(
          'SELECT u.*, r.name AS role FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE LOWER(u.email) = ? LIMIT 1',
          [email]
        );
      } else {
        throw dbErr;
      }
    }
    const user = rows[0];
    if (!user || !user.active || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      jwtSecret,
      { expiresIn: '8h' }
    );
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Login failed' });
  }
});

app.get('/api/auth/me', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT u.id, u.name, u.email, u.active, u.role_id, r.name AS role FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ? LIMIT 1',
      [req.user.id]
    );
    const user = rows[0];
    if (!user || !user.active) return res.status(401).json({ message: 'Account not found or inactive' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/auth/profile', auth, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const currentPassword = String(req.body?.current_password || '');
  const newPassword = String(req.body?.new_password || '');

  if (!name || !email) {
    return res.status(400).json({ message: 'Username and email are required' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'Please enter a valid email address' });
  }
  if (newPassword && newPassword.length < 6) {
    return res.status(400).json({ message: 'New password must be at least 6 characters' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT u.*, r.name AS role FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ? LIMIT 1',
      [req.user.id]
    );
    const user = rows[0];
    if (!user || !user.active) return res.status(404).json({ message: 'User account not found' });

    const [dupRows] = await pool.query('SELECT id FROM users WHERE LOWER(email) = ? AND id <> ? LIMIT 1', [email, user.id]);
    if (dupRows.length) return res.status(409).json({ message: 'This email is already in use by another account' });

    let nextPasswordHash = user.password;
    if (newPassword) {
      if (!currentPassword || !bcrypt.compareSync(currentPassword, user.password)) {
        return res.status(400).json({ message: 'Current password is incorrect' });
      }
      nextPasswordHash = bcrypt.hashSync(newPassword, 12);
    }

    await pool.query('UPDATE users SET name = ?, email = ?, password = ? WHERE id = ?', [name, email, nextPasswordHash, user.id]);
    const updatedUser = { id: user.id, name, email, role: user.role };
    const token = jwt.sign(updatedUser, jwtSecret, { expiresIn: '8h' });
    res.json({ token, user: updatedUser, message: 'Account updated successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to update profile' });
  }
});

app.get('/api/admin/users', auth, requireAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT u.id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.id ASC'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/users', auth, requireAdmin, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const roleId = Number(req.body?.role_id || 7);

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'Please enter a valid email address' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }
  if (![1, 7].includes(roleId)) {
    return res.status(400).json({ message: 'Invalid role selected' });
  }

  try {
    const [dup] = await pool.query('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [email]);
    if (dup.length) return res.status(409).json({ message: 'An account with this email already exists' });

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password, role_id, active) VALUES (?, ?, ?, ?, 1)',
      [name, email, bcrypt.hashSync(password, 12), roleId]
    );
    const [rows] = await pool.query(
      'SELECT u.id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?',
      [result.insertId]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/admin/users/:id', auth, requireAdmin, async (req, res) => {
  const targetId = Number(req.params.id);
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const newPassword = String(req.body?.password || '');
  const roleId = req.body?.role_id !== undefined ? Number(req.body.role_id) : undefined;
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : undefined;

  if (!targetId) return res.status(400).json({ message: 'Invalid user ID' });
  if (!name || !email) return res.status(400).json({ message: 'Username and email are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: 'Invalid email address' });
  if (newPassword && newPassword.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });

  try {
    const [existingRows] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [targetId]);
    const existing = existingRows[0];
    if (!existing) return res.status(404).json({ message: 'User not found' });
    if (targetId === req.user.id && active === 0) {
      return res.status(400).json({ message: 'You cannot deactivate your own active admin account' });
    }

    const [dup] = await pool.query('SELECT id FROM users WHERE LOWER(email) = ? AND id <> ? LIMIT 1', [email, targetId]);
    if (dup.length) return res.status(409).json({ message: 'Email already used by another account' });

    const nextRoleId = roleId && [1, 7].includes(roleId) ? roleId : existing.role_id;
    const nextActive = active !== undefined ? active : existing.active;
    const nextHash = newPassword ? bcrypt.hashSync(newPassword, 12) : existing.password;

    await pool.query(
      'UPDATE users SET name = ?, email = ?, password = ?, role_id = ?, active = ? WHERE id = ?',
      [name, email, nextHash, nextRoleId, nextActive, targetId]
    );
    const [rows] = await pool.query(
      'SELECT u.id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?',
      [targetId]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/users/:id', auth, requireAdmin, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!targetId) return res.status(400).json({ message: 'Invalid user ID' });
  if (targetId === req.user.id) return res.status(400).json({ message: 'You cannot delete your own logged-in account' });
  try {
    await pool.query('DELETE FROM users WHERE id = ?', [targetId]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/settings', async (_req, res) => {
  const [rows] = await pool.query('SELECT `key`, `value` FROM settings');
  res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
});

const ALLOWED_SETTING_KEYS = new Set([
  'company_name',
  'tagline',
  'owner_name',
  'logo_url',
  'public_url',
  'backup_dir',
  'whatsapp',
  'phone',
  'email',
  'address',
  'currency',
  'tax',
  'delivery'
]);

app.put('/api/settings', auth, requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const [key, rawValue] of Object.entries(req.body || {})) {
      if (!ALLOWED_SETTING_KEYS.has(key)) continue;
      let val = String(rawValue ?? '').trim();
      if (key === 'logo_url' || key === 'public_url') {
        val = val ? sanitizeUrl(val) : '';
      }
      await conn.query(
        'INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)',
        [key, val]
      );
    }
    await conn.commit();
    res.json({ message: 'Settings saved' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: err.message });
  } finally {
    conn.release();
  }
});

// Public & Admin Categories (supports parent categories, subcategories & category pictures)
async function queryCategoriesWithCounts(onlyPublished = false) {
  const [cats] = await pool.query(
    `SELECT c.*, pc.name AS parent_name,
            COUNT(${onlyPublished ? 'CASE WHEN p.published = 1 THEN 1 END' : 'p.id'}) AS direct_count
     FROM categories c
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  const directMap = new Map(cats.map((c) => [c.id, Number(c.direct_count || 0)]));
  const childMap = new Map();
  for (const c of cats) {
    if (c.parent_id) {
      if (!childMap.has(c.parent_id)) childMap.set(c.parent_id, []);
      childMap.get(c.parent_id).push(c.id);
    }
  }
  return cats.map((c) => {
    const childIds = childMap.get(c.id) || [];
    const childSum = childIds.reduce((s, cid) => s + (directMap.get(cid) || 0), 0);
    return {
      ...c,
      parent_id: c.parent_id !== null && c.parent_id !== undefined ? Number(c.parent_id) : null,
      direct_count: Number(c.direct_count || 0),
      product_count: Number(c.direct_count || 0) + childSum,
      sort_order: Number(c.sort_order || 0)
    };
  });
}

app.get('/api/categories', async (_req, res) => {
  res.json(await queryCategoriesWithCounts(true));
});

app.get('/api/admin/categories', auth, async (_req, res) => {
  res.json(await queryCategoriesWithCounts(false));
});

app.post('/api/admin/categories', auth, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Category name is required' });
  const description = String(req.body?.description || '').trim();
  const icon = String(req.body?.icon || 'package').trim() || 'package';
  const imageUrl = sanitizeUrl(req.body?.image_url);
  const parentId = req.body?.parent_id ? Number(req.body.parent_id) : null;
  const sortOrder = Number(req.body?.sort_order || 0);

  try {
    const [dup] = await pool.query('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) LIMIT 1', [name]);
    if (dup.length) return res.status(409).json({ message: 'A category with this name already exists' });

    const slug = await ensureUniqueSlug('categories', req.body?.slug || name);
    const [result] = await pool.query(
      'INSERT INTO categories (parent_id, name, slug, description, icon, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [parentId, name, slug, description, icon, imageUrl, sortOrder]
    );
    const [[created]] = await pool.query('SELECT * FROM categories WHERE id = ?', [result.insertId]);
    res.status(201).json({ ...created, product_count: 0, message: 'Category created' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/admin/categories/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Category name is required' });
  const description = String(req.body?.description || '').trim();
  const icon = String(req.body?.icon || 'package').trim() || 'package';
  const imageUrl = sanitizeUrl(req.body?.image_url);
  const rawParent = req.body?.parent_id ? Number(req.body.parent_id) : null;
  const parentId = rawParent && rawParent !== id ? rawParent : null;
  const sortOrder = Number(req.body?.sort_order || 0);

  try {
    const [existing] = await pool.query('SELECT id FROM categories WHERE id = ? LIMIT 1', [id]);
    if (!existing.length) return res.status(404).json({ message: 'Category not found' });

    const [dup] = await pool.query(
      'SELECT id FROM categories WHERE LOWER(name) = LOWER(?) AND id <> ? LIMIT 1',
      [name, id]
    );
    if (dup.length) return res.status(409).json({ message: 'Another category already uses this name' });

    const slug = await ensureUniqueSlug('categories', req.body?.slug || name, id);
    await pool.query(
      'UPDATE categories SET parent_id = ?, name = ?, slug = ?, description = ?, icon = ?, image_url = ?, sort_order = ? WHERE id = ?',
      [parentId, name, slug, description, icon, imageUrl, sortOrder, id]
    );
    const all = await queryCategoriesWithCounts(false);
    const updated = all.find((c) => c.id === id) || { id, name, slug };
    res.json({ ...updated, message: 'Category updated' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/categories/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const reassignTo = req.query.reassignTo ? Number(req.query.reassignTo) : null;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (reassignTo && reassignTo !== id) {
      await conn.query('UPDATE products SET category_id = ? WHERE category_id = ?', [reassignTo, id]);
    }
    const [result] = await conn.query('DELETE FROM categories WHERE id = ?', [id]);
    await conn.commit();
    if (!result.affectedRows) return res.status(404).json({ message: 'Category not found' });
    res.json({ message: 'Category deleted' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ message: err.message });
  } finally {
    conn.release();
  }
});

// Public & Admin Products
app.get('/api/products', async (req, res) => {
  let sql = `SELECT p.*, c.name AS category, c.slug AS category_slug, c.parent_id AS category_parent_id
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.published = 1`;
  const params = [];

  if (req.query.category && req.query.category !== 'All') {
    sql += ' AND (c.slug = ? OR c.name = ? OR c.parent_id IN (SELECT id FROM categories WHERE slug = ? OR name = ?))';
    params.push(req.query.category, req.query.category, req.query.category, req.query.category);
  }
  if (req.query.search) {
    const q = `%${req.query.search}%`;
    sql += ' AND (p.name LIKE ? OR p.brand LIKE ? OR p.sku LIKE ? OR c.name LIKE ?)';
    params.push(q, q, q, q);
  }
  if (req.query.featured === 'true') {
    sql += ' AND p.featured = 1';
  }
  sql += ' ORDER BY p.created_at DESC, p.id DESC';

  const [rows] = await pool.query(sql, params);
  res.json(rows.map(formatProduct));
});

app.get('/api/products/:slug', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, c.name AS category, c.slug AS category_slug
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.slug = ? LIMIT 1`,
    [req.params.slug]
  );
  if (!rows.length) return res.status(404).json({ message: 'Product not found' });
  res.json(formatProduct(rows[0]));
});

app.get('/api/admin/products', auth, async (req, res) => {
  let sql = `SELECT p.*, c.name AS category, c.slug AS category_slug, c.parent_id AS category_parent_id
             FROM products p
             LEFT JOIN categories c ON c.id = p.category_id`;
  const params = [];
  if (req.query.category_id) {
    if (req.query.category_id === 'uncategorized') {
      sql += ' WHERE p.category_id IS NULL';
    } else {
      sql += ' WHERE p.category_id = ?';
      params.push(Number(req.query.category_id));
    }
  }
  sql += ' ORDER BY p.id DESC';
  const [rows] = await pool.query(sql, params);
  res.json(rows.map(formatProduct));
});

app.post('/api/admin/products', auth, async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Product name is required' });

  try {
    const slug = await ensureUniqueSlug('products', b.slug || name);
    const sku = b.sku && String(b.sku).trim() ? String(b.sku).trim() : null;
    const categoryId = b.category_id ? Number(b.category_id) : null;
    const images = JSON.stringify(parseMedia(b.images));
    const videos = JSON.stringify(parseMedia(b.videos));

    const [result] = await pool.query(
      `INSERT INTO products (
        name, slug, category_id, brand, model, sku, short_description, description, specifications,
        purchase_price, selling_price, discount_price, stock, min_stock, warranty, images, videos,
        featured, best_selling, published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        slug,
        categoryId,
        b.brand || '',
        b.model || '',
        sku,
        b.short_description || '',
        b.description || '',
        b.specifications || '',
        Number(b.purchase_price || 0),
        Number(b.selling_price || 0),
        b.discount_price ? Number(b.discount_price) : null,
        Number(b.stock || 0),
        Number(b.min_stock || 5),
        b.warranty || '',
        images,
        videos,
        b.featured ? 1 : 0,
        b.best_selling ? 1 : 0,
        b.published === false || b.published === 0 ? 0 : 1
      ]
    );
    res.status(201).json({ id: result.insertId, slug, message: 'Product created' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/admin/products/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Product name is required' });

  try {
    const slug = await ensureUniqueSlug('products', b.slug || name, id);
    const sku = b.sku && String(b.sku).trim() ? String(b.sku).trim() : null;
    const categoryId = b.category_id ? Number(b.category_id) : null;
    const images = JSON.stringify(parseMedia(b.images));
    const videos = JSON.stringify(parseMedia(b.videos));

    await pool.query(
      `UPDATE products SET
        name = ?, slug = ?, category_id = ?, brand = ?, model = ?, sku = ?,
        short_description = ?, description = ?, specifications = ?,
        purchase_price = ?, selling_price = ?, discount_price = ?,
        stock = ?, min_stock = ?, warranty = ?, images = ?, videos = ?,
        featured = ?, best_selling = ?, published = ?
       WHERE id = ?`,
      [
        name,
        slug,
        categoryId,
        b.brand || '',
        b.model || '',
        sku,
        b.short_description || '',
        b.description || '',
        b.specifications || '',
        Number(b.purchase_price || 0),
        Number(b.selling_price || 0),
        b.discount_price ? Number(b.discount_price) : null,
        Number(b.stock || 0),
        Number(b.min_stock || 5),
        b.warranty || '',
        images,
        videos,
        b.featured ? 1 : 0,
        b.best_selling ? 1 : 0,
        b.published === false || b.published === 0 ? 0 : 1,
        id
      ]
    );
    res.json({ message: 'Product updated' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/products/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM products WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Product deleted' });
});

app.post('/api/uploads', auth, (req, res) => {
  upload.array('files', 10)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Upload failed' });
    }
    res.json({
      files: (req.files || []).map((f) => ({
        url: `/uploads/${f.filename}`,
        name: f.originalname,
        type: f.mimetype.startsWith('video/') ? 'video' : 'image',
        mimetype: f.mimetype,
        size: f.size
      }))
    });
  });
});

// Orders
app.post('/api/orders', async (req, res) => {
  const b = req.body || {};
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let customerId = b.customer_id || null;
    if (!customerId && b.customer_name) {
      const [existing] = b.phone
        ? await conn.query('SELECT id FROM customers WHERE phone = ? LIMIT 1', [b.phone])
        : [[]];
      if (existing.length) {
        customerId = existing[0].id;
      } else {
        const [custRes] = await conn.query(
          'INSERT INTO customers (name, phone, whatsapp, address, email) VALUES (?, ?, ?, ?, ?)',
          [b.customer_name, b.phone || '', b.phone || '', b.address || '', b.email || '']
        );
        customerId = custRes.insertId;
      }
    }

    const subtotal = (b.items || []).reduce((sum, i) => sum + Number(i.price) * Number(i.quantity), 0);
    const discount = Number(b.discount || 0);
    const delivery = Number(b.delivery || 0);
    const total = Math.max(0, subtotal - discount + delivery);
    const orderNumber = `ORD-${Date.now().toString().slice(-8)}`;

    const [orderRes] = await conn.query(
      `INSERT INTO orders (
        order_number, customer_id, source, status, subtotal, discount, delivery, total,
        payment_method, payment_status, customer_name, phone, address, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderNumber,
        customerId,
        'website',
        'Pending',
        subtotal,
        discount,
        delivery,
        total,
        b.payment_method || 'Cash',
        'Pending',
        b.customer_name || '',
        b.phone || '',
        b.address || '',
        b.notes || ''
      ]
    );
    const orderId = orderRes.insertId;

    for (const item of b.items || []) {
      const [prodRows] = await conn.query(
        'SELECT id, stock, purchase_price, selling_price FROM products WHERE id = ? FOR UPDATE',
        [item.product_id]
      );
      const product = prodRows[0];
      if (!product || Number(product.stock) < Number(item.quantity)) {
        throw new Error(`Insufficient stock for ${item.name || 'product'}`);
      }
      await conn.query('UPDATE products SET stock = stock - ? WHERE id = ?', [Number(item.quantity), product.id]);
      await conn.query(
        'INSERT INTO inventory_movements (product_id, type, quantity, reference, note) VALUES (?, ?, ?, ?, ?)',
        [product.id, 'SALE', -Number(item.quantity), orderNumber, 'Website order']
      );
      await conn.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price, purchase_cost) VALUES (?, ?, ?, ?, ?)',
        [orderId, product.id, Number(item.quantity), Number(item.price), Number(product.purchase_price || 0)]
      );
    }

    await conn.commit();
    res.status(201).json({ id: orderId, orderNumber, total });
  } catch (err) {
    await conn.rollback();
    res.status(409).json({ message: err.message });
  } finally {
    conn.release();
  }
});

app.get('/api/admin/orders', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT o.*, c.name AS customer_name_db
     FROM orders o
     LEFT JOIN customers c ON c.id = o.customer_id
     ORDER BY o.id DESC`
  );
  res.json(rows.map((o) => ({ ...o, total: Number(o.total || 0), subtotal: Number(o.subtotal || 0) })));
});

app.put('/api/admin/orders/:id/status', auth, requireAdmin, async (req, res) => {
  await pool.query('UPDATE orders SET status = ? WHERE id = ?', [req.body.status, Number(req.params.id)]);
  res.json({ message: 'Status updated' });
});

// Dashboard & Monthly Profit Analytics
app.get('/api/admin/dashboard', auth, requireAdmin, async (req, res) => {
  const period = req.query.period || 'monthly';
  const daysMap = { daily: 1, weekly: 7, monthly: 30, yearly: 365 };
  const days = daysMap[period] || 30;

  const [[{ c: totalProducts }]] = await pool.query('SELECT COUNT(*) AS c FROM products');
  const [[{ c: totalCustomers }]] = await pool.query('SELECT COUNT(*) AS c FROM customers');
  const [[{ c: totalOrders }]] = await pool.query('SELECT COUNT(*) AS c FROM orders');
  const [[{ c: pendingOrders }]] = await pool.query(
    "SELECT COUNT(*) AS c FROM orders WHERE status NOT IN ('Completed','Cancelled','Returned')"
  );
  const [[{ c: totalInstallations }]] = await pool.query(
    "SELECT COUNT(*) AS c FROM installation_projects WHERE status NOT IN ('Completed','Cancelled')"
  );
  const [[{ c: stock }]] = await pool.query('SELECT COALESCE(SUM(stock), 0) AS c FROM products');
  const [[{ c: lowStock }]] = await pool.query('SELECT COUNT(*) AS c FROM products WHERE stock <= min_stock');

  // Period revenue & profit (Completed website orders + POS counter sales)
  const [[{ c: ordersRevenue }]] = await pool.query(
    `SELECT COALESCE(SUM(total), 0) AS c FROM orders WHERE status = 'Completed' AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [days]
  );
  const [[{ c: totalSales }]] = await pool.query(
    `SELECT COALESCE(SUM(total), 0) AS c FROM sales WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [days]
  );
  const [[{ c: ordersProfit }]] = await pool.query(
    `SELECT COALESCE(SUM((oi.price - oi.purchase_cost) * oi.quantity), 0) AS c
     FROM order_items oi
     INNER JOIN orders o ON o.id = oi.order_id
     WHERE o.status = 'Completed' AND o.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [days]
  );
  const [[{ c: posProfit }]] = await pool.query(
    `SELECT COALESCE(SUM((si.price - si.purchase_cost) * si.quantity), 0) AS c
     FROM sale_items si
     INNER JOIN sales s ON s.id = si.sale_id
     WHERE s.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [days]
  );
  const [[{ c: expenses }]] = await pool.query(
    `SELECT COALESCE(SUM(amount), 0) AS c FROM expenses WHERE STR_TO_DATE(NULLIF(date, ''), '%Y-%m-%d') >= DATE_SUB(CURDATE(), INTERVAL ? DAY)`,
    [days]
  );

  // Current calendar month totals (YYYY-MM)
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [[{ c: monthOrdersRev, n: monthOrdersCount }]] = await pool.query(
    `SELECT COALESCE(SUM(total), 0) AS c, COUNT(*) AS n FROM orders
     WHERE status = 'Completed' AND DATE_FORMAT(created_at, '%Y-%m') = ?`,
    [currentMonth]
  );
  const [[{ c: monthPosRev, n: monthPosCount }]] = await pool.query(
    `SELECT COALESCE(SUM(total), 0) AS c, COUNT(*) AS n FROM sales
     WHERE DATE_FORMAT(created_at, '%Y-%m') = ?`,
    [currentMonth]
  );
  const [[{ c: monthOrdersProfit }]] = await pool.query(
    `SELECT COALESCE(SUM((oi.price - oi.purchase_cost) * oi.quantity), 0) AS c
     FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id
     WHERE o.status = 'Completed' AND DATE_FORMAT(o.created_at, '%Y-%m') = ?`,
    [currentMonth]
  );
  const [[{ c: monthPosProfit }]] = await pool.query(
    `SELECT COALESCE(SUM((si.price - si.purchase_cost) * si.quantity), 0) AS c
     FROM sale_items si INNER JOIN sales s ON s.id = si.sale_id
     WHERE DATE_FORMAT(s.created_at, '%Y-%m') = ?`,
    [currentMonth]
  );
  const [[{ c: monthExpenses }]] = await pool.query(
    `SELECT COALESCE(SUM(amount), 0) AS c FROM expenses WHERE LEFT(date, 7) = ?`,
    [currentMonth]
  );

  const [recentOrders] = await pool.query('SELECT * FROM orders ORDER BY id DESC LIMIT 6');

  // Build Monthly Sales & Profit Chart (last 12 months)
  const [mOrders] = await pool.query(
    `SELECT DATE_FORMAT(o.created_at, '%Y-%m') AS m,
            COALESCE(SUM(o.total), 0) AS rev
     FROM orders o
     WHERE o.status NOT IN ('Cancelled','Returned')
       AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
     GROUP BY m`
  );
  const [mOrderProfits] = await pool.query(
    `SELECT DATE_FORMAT(o.created_at, '%Y-%m') AS m,
            COALESCE(SUM((oi.price - oi.purchase_cost) * oi.quantity), 0) AS prof
     FROM order_items oi
     INNER JOIN orders o ON o.id = oi.order_id
     WHERE o.status NOT IN ('Cancelled','Returned')
       AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
     GROUP BY m`
  );
  const [mSales] = await pool.query(
    `SELECT DATE_FORMAT(s.created_at, '%Y-%m') AS m,
            COALESCE(SUM(s.total), 0) AS rev
     FROM sales s
     WHERE s.created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
     GROUP BY m`
  );
  const [mSaleProfits] = await pool.query(
    `SELECT DATE_FORMAT(s.created_at, '%Y-%m') AS m,
            COALESCE(SUM((si.price - si.purchase_cost) * si.quantity), 0) AS prof
     FROM sale_items si
     INNER JOIN sales s ON s.id = si.sale_id
     WHERE s.created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
     GROUP BY m`
  );
  const [mExpenses] = await pool.query(
    `SELECT LEFT(date, 7) AS m, COALESCE(SUM(amount), 0) AS exp
     FROM expenses
     WHERE date <> ''
     GROUP BY m`
  );

  const bucket = new Map();
  const ensureBucket = (m) => {
    if (!bucket.has(m)) bucket.set(m, { label: m, sales: 0, grossProfit: 0, expenses: 0, profit: 0 });
    return bucket.get(m);
  };
  for (const r of mOrders) ensureBucket(r.m).sales += Number(r.rev || 0);
  for (const r of mSales) ensureBucket(r.m).sales += Number(r.rev || 0);
  for (const r of mOrderProfits) ensureBucket(r.m).grossProfit += Number(r.prof || 0);
  for (const r of mSaleProfits) ensureBucket(r.m).grossProfit += Number(r.prof || 0);
  for (const r of mExpenses) ensureBucket(r.m).expenses += Number(r.exp || 0);
  ensureBucket(currentMonth);

  const monthlyChart = Array.from(bucket.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((item) => ({
      ...item,
      profit: Number((item.grossProfit - item.expenses).toFixed(2)),
      value: Number(item.sales.toFixed(2))
    }));

  const periodRevenue = Number(ordersRevenue) + Number(totalSales);
  const periodGrossProfit = Number(ordersProfit) + Number(posProfit);
  const periodNetProfit = periodGrossProfit - Number(expenses);

  const thisMonthRevenue = Number(monthOrdersRev) + Number(monthPosRev);
  const thisMonthGrossProfit = Number(monthOrdersProfit) + Number(monthPosProfit);
  const thisMonthNetProfit = thisMonthGrossProfit - Number(monthExpenses);

  res.json({
    totalProducts: Number(totalProducts),
    totalCustomers: Number(totalCustomers),
    totalOrders: Number(totalOrders),
    totalInstallations: Number(totalInstallations),
    totalSales: Number(totalSales),
    ordersRevenue: Number(ordersRevenue),
    revenue: periodRevenue,
    grossProfit: periodGrossProfit,
    netProfit: periodNetProfit,
    pendingOrders: Number(pendingOrders),
    stock: Number(stock),
    lowStock: Number(lowStock),
    expenses: Number(expenses),
    currentMonth,
    thisMonth: {
      month: currentMonth,
      revenue: thisMonthRevenue,
      grossProfit: thisMonthGrossProfit,
      expenses: Number(monthExpenses),
      netProfit: thisMonthNetProfit,
      ordersCount: Number(monthOrdersCount),
      posSalesCount: Number(monthPosCount)
    },
    recentOrders: recentOrders.map((o) => ({ ...o, total: Number(o.total || 0) })),
    chart: monthlyChart
  });
});

app.get('/api/admin/dashboard/stock-value', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.sku, p.stock, p.purchase_price, p.selling_price,
            COALESCE(c.name, 'Uncategorized') AS category
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     ORDER BY category ASC, p.name ASC`
  );
  let totalPurchaseValue = 0;
  let totalRetailValue = 0;
  let totalUnits = 0;
  const byCategoryMap = new Map();
  const items = rows.map((r) => {
    const stock = Number(r.stock || 0);
    const purchasePrice = Number(r.purchase_price || 0);
    const sellingPrice = Number(r.selling_price || 0);
    const purchaseTotal = stock * purchasePrice;
    const retailTotal = stock * sellingPrice;
    totalUnits += stock;
    totalPurchaseValue += purchaseTotal;
    totalRetailValue += retailTotal;

    const cat = r.category || 'Uncategorized';
    if (!byCategoryMap.has(cat)) {
      byCategoryMap.set(cat, { category: cat, productCount: 0, units: 0, purchaseValue: 0 });
    }
    const bucket = byCategoryMap.get(cat);
    bucket.productCount += 1;
    bucket.units += stock;
    bucket.purchaseValue += purchaseTotal;

    return {
      id: r.id,
      name: r.name,
      sku: r.sku,
      category: cat,
      stock,
      purchase_price: purchasePrice,
      purchase_total: purchaseTotal
    };
  });

  res.json({
    calculatedAt: new Date().toISOString(),
    totalProducts: items.length,
    totalUnits,
    totalPurchaseValue,
    totalRetailValue,
    byCategory: Array.from(byCategoryMap.values()),
    items
  });
});

app.get('/api/admin/reports/monthly', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM monthly_reports ORDER BY month_key DESC');
  res.json(
    rows.map((r) => ({
      ...r,
      total_revenue: Number(r.total_revenue || 0),
      gross_profit: Number(r.gross_profit || 0),
      expenses: Number(r.expenses || 0),
      net_profit: Number(r.net_profit || 0)
    }))
  );
});

app.post('/api/admin/reports/monthly', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const monthKey = String(b.month_key || new Date().toISOString().slice(0, 7)).trim();
  await pool.query(
    `INSERT INTO monthly_reports
      (month_key, total_revenue, gross_profit, expenses, net_profit, orders_count, pos_sales_count, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      total_revenue = VALUES(total_revenue),
      gross_profit = VALUES(gross_profit),
      expenses = VALUES(expenses),
      net_profit = VALUES(net_profit),
      orders_count = VALUES(orders_count),
      pos_sales_count = VALUES(pos_sales_count),
      notes = VALUES(notes)`,
    [
      monthKey,
      Number(b.total_revenue || 0),
      Number(b.gross_profit || 0),
      Number(b.expenses || 0),
      Number(b.net_profit || 0),
      Number(b.orders_count || 0),
      Number(b.pos_sales_count || 0),
      String(b.notes || '')
    ]
  );
  res.status(201).json({ message: `Monthly report for ${monthKey} saved to database!` });
});

app.delete('/api/admin/reports/monthly/:id', auth, requireAdmin, async (req, res) => {
  await pool.query('DELETE FROM monthly_reports WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Report deleted' });
});

app.post('/api/admin/dashboard/clean', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const clearOrders = !!b.clearOrders;
  const clearSales = !!b.clearSales;
  const clearExpenses = !!b.clearExpenses;
  const clearReports = !!b.clearReports;
  const clearInstallations = !!b.clearInstallations;

  if (!clearOrders && !clearSales && !clearExpenses && !clearReports && !clearInstallations) {
    return res.status(400).json({ message: 'Select at least one record type to clean.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const cleared = [];
    if (clearOrders) {
      await conn.query('DELETE FROM order_items');
      await conn.query('DELETE FROM payments WHERE order_id IS NOT NULL');
      await conn.query('DELETE FROM orders');
      cleared.push('Website Orders');
    }
    if (clearSales) {
      await conn.query('DELETE FROM sale_items');
      await conn.query('DELETE FROM sales');
      cleared.push('POS Sales');
    }
    if (clearExpenses) {
      await conn.query('DELETE FROM expenses');
      cleared.push('Expenses');
    }
    if (clearReports) {
      await conn.query('DELETE FROM monthly_reports');
      cleared.push('Monthly Reports');
    }
    if (clearInstallations) {
      await conn.query('DELETE FROM installation_projects');
      cleared.push('Installation Requests');
    }
    await conn.commit();
    const [[{ stockLeft }]] = await pool.query('SELECT COALESCE(SUM(stock), 0) AS stockLeft FROM products');
    res.json({
      cleared,
      stockPreserved: Number(stockLeft || 0),
      message: `Cleaned: ${cleared.join(', ')}. Available Stock (${Number(
        stockLeft || 0
      )} units) & Stock Purchase Amount remain 100% intact.`
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: err.message || 'Could not clean overview records' });
  } finally {
    conn.release();
  }
});

// Customers
app.get('/api/admin/customers', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM customers ORDER BY id DESC');
  res.json(rows);
});

app.post('/api/admin/customers', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const [r] = await pool.query(
    'INSERT INTO customers (name, phone, whatsapp, email, address) VALUES (?, ?, ?, ?, ?)',
    [b.name, b.phone || '', b.whatsapp || b.phone || '', b.email || '', b.address || '']
  );
  res.status(201).json({ id: r.insertId });
});

// Installations
app.get('/api/admin/installations', auth, async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM installation_projects ORDER BY id DESC');
  res.json(rows);
});

app.post('/api/installations', async (req, res) => {
  const b = req.body || {};
  const [r] = await pool.query(
    'INSERT INTO installation_projects (customer_name, phone, address, capacity, details) VALUES (?, ?, ?, ?, ?)',
    [b.name || '', b.phone || '', b.address || '', b.capacity || '', b.details || '']
  );
  res.status(201).json({ id: r.insertId, message: 'Installation request submitted' });
});

app.put('/api/admin/installations/:id', auth, async (req, res) => {
  const b = req.body || {};
  await pool.query(
    `UPDATE installation_projects SET
      status = ?, team = ?, scheduled_date = ?, progress = ?, labor_cost = ?, expense = ?, details = ?
     WHERE id = ?`,
    [
      b.status || 'New Request',
      b.team || '',
      b.scheduled_date || '',
      Number(b.progress || 0),
      Number(b.labor_cost || 0),
      Number(b.expense || 0),
      b.details || '',
      Number(req.params.id)
    ]
  );
  res.json({ message: 'Project updated' });
});

app.delete('/api/admin/installations/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM installation_projects WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Installation request deleted' });
});

// Installation Gallery (Category-wise Solar & Inverter Installations)
app.get('/api/installation-gallery', async (req, res) => {
  let sql = 'SELECT * FROM installation_gallery';
  const params = [];
  if (req.query.category && req.query.category !== 'All') {
    sql += ' WHERE category = ?';
    params.push(req.query.category);
  }
  sql += ' ORDER BY sort_order ASC, id ASC';
  const [rows] = await pool.query(sql, params);
  res.json(rows);
});

app.post('/api/admin/installation-gallery', auth, async (req, res) => {
  const b = req.body || {};
  const category = String(b.category || '').trim();
  const title = String(b.title || '').trim();
  const imageUrl = sanitizeUrl(b.image_url);
  if (!category || !title || !imageUrl) {
    return res.status(400).json({ message: 'Category, title and a valid image URL are required' });
  }
  const [r] = await pool.query(
    'INSERT INTO installation_gallery (category, title, capacity, location, description, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      category,
      title,
      b.capacity || '',
      b.location || '',
      b.description || '',
      imageUrl,
      Number(b.sort_order || 0)
    ]
  );
  res.status(201).json({ id: r.insertId, message: 'Installation item added' });
});

app.put('/api/admin/installation-gallery/:id', auth, async (req, res) => {
  const b = req.body || {};
  const category = String(b.category || '').trim();
  const title = String(b.title || '').trim();
  const imageUrl = sanitizeUrl(b.image_url);
  if (!category || !title || !imageUrl) {
    return res.status(400).json({ message: 'Category, title and a valid image URL are required' });
  }
  await pool.query(
    `UPDATE installation_gallery SET
      category = ?, title = ?, capacity = ?, location = ?, description = ?, image_url = ?, sort_order = ?
     WHERE id = ?`,
    [
      category,
      title,
      b.capacity || '',
      b.location || '',
      b.description || '',
      imageUrl,
      Number(b.sort_order || 0),
      Number(req.params.id)
    ]
  );
  res.json({ message: 'Installation item updated' });
});

app.delete('/api/admin/installation-gallery/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM installation_gallery WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Installation item deleted' });
});

// Completed Projects & Project Categories
const formatCompletedProject = (p) => ({
  ...p,
  category_id: p.category_id !== null && p.category_id !== undefined ? Number(p.category_id) : null,
  featured: Number(p.featured || 0),
  published: Number(p.published ?? 1),
  images: parseMedia(p.images),
  videos: parseMedia(p.videos)
});

app.get('/api/project-categories', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT c.*, COUNT(CASE WHEN p.published = 1 THEN 1 END) AS project_count
     FROM project_categories c
     LEFT JOIN completed_projects p ON p.category_id = c.id
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  res.json(rows.map((c) => ({ ...c, project_count: Number(c.project_count || 0), sort_order: Number(c.sort_order || 0) })));
});

app.get('/api/admin/project-categories', auth, async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT c.*, COUNT(p.id) AS project_count
     FROM project_categories c
     LEFT JOIN completed_projects p ON p.category_id = c.id
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  res.json(rows.map((c) => ({ ...c, project_count: Number(c.project_count || 0), sort_order: Number(c.sort_order || 0) })));
});

app.post('/api/admin/project-categories', auth, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Project category name is required' });
  const description = String(req.body?.description || '').trim();
  const sortOrder = Number(req.body?.sort_order || 0);

  try {
    const [dup] = await pool.query('SELECT id FROM project_categories WHERE LOWER(name) = LOWER(?) LIMIT 1', [name]);
    if (dup.length) return res.status(409).json({ message: 'A project category with this name already exists' });

    const slug = await ensureUniqueSlug('project_categories', req.body?.slug || name);
    const [result] = await pool.query(
      'INSERT INTO project_categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)',
      [name, slug, description, sortOrder]
    );
    const [[created]] = await pool.query('SELECT * FROM project_categories WHERE id = ?', [result.insertId]);
    res.status(201).json({ ...created, project_count: 0, message: 'Project category created' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/admin/project-categories/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Project category name is required' });
  const description = String(req.body?.description || '').trim();
  const sortOrder = Number(req.body?.sort_order || 0);

  try {
    const [dup] = await pool.query(
      'SELECT id FROM project_categories WHERE LOWER(name) = LOWER(?) AND id <> ? LIMIT 1',
      [name, id]
    );
    if (dup.length) return res.status(409).json({ message: 'Another project category already uses this name' });

    const slug = await ensureUniqueSlug('project_categories', req.body?.slug || name, id);
    await pool.query(
      'UPDATE project_categories SET name = ?, slug = ?, description = ?, sort_order = ? WHERE id = ?',
      [name, slug, description, sortOrder, id]
    );
    res.json({ message: 'Project category updated' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/project-categories/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM project_categories WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Project category deleted' });
});

app.get('/api/projects', async (req, res) => {
  let sql = `SELECT p.*, c.name AS category, c.slug AS category_slug
             FROM completed_projects p
             LEFT JOIN project_categories c ON c.id = p.category_id
             WHERE p.published = 1`;
  const params = [];
  if (req.query.category && req.query.category !== 'All') {
    sql += ' AND (c.slug = ? OR c.name = ?)';
    params.push(req.query.category, req.query.category);
  }
  sql += ' ORDER BY p.id DESC';
  const [rows] = await pool.query(sql, params);
  res.json(rows.map(formatCompletedProject));
});

app.get('/api/admin/projects', auth, async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, c.name AS category, c.slug AS category_slug
     FROM completed_projects p
     LEFT JOIN project_categories c ON c.id = p.category_id
     ORDER BY p.id DESC`
  );
  res.json(rows.map(formatCompletedProject));
});

app.post('/api/admin/projects', auth, async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ message: 'Project title is required' });
  try {
    const [r] = await pool.query(
      `INSERT INTO completed_projects
       (category_id, title, location, capacity, completion_date, description, images, videos, featured, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.category_id ? Number(b.category_id) : null,
        title,
        b.location || '',
        b.capacity || '',
        b.completion_date || '',
        b.description || '',
        JSON.stringify(parseMedia(b.images)),
        JSON.stringify(parseMedia(b.videos)),
        b.featured ? 1 : 0,
        b.published === false || b.published === 0 ? 0 : 1
      ]
    );
    res.status(201).json({ id: r.insertId, message: 'Completed project added' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/admin/projects/:id', auth, async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ message: 'Project title is required' });
  try {
    await pool.query(
      `UPDATE completed_projects SET
        category_id = ?, title = ?, location = ?, capacity = ?, completion_date = ?,
        description = ?, images = ?, videos = ?, featured = ?, published = ?
       WHERE id = ?`,
      [
        b.category_id ? Number(b.category_id) : null,
        title,
        b.location || '',
        b.capacity || '',
        b.completion_date || '',
        b.description || '',
        JSON.stringify(parseMedia(b.images)),
        JSON.stringify(parseMedia(b.videos)),
        b.featured ? 1 : 0,
        b.published === false || b.published === 0 ? 0 : 1,
        Number(req.params.id)
      ]
    );
    res.json({ message: 'Completed project updated' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/projects/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM completed_projects WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Completed project deleted' });
});

// POS (Point of Sale)
app.get('/api/admin/sales', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT s.*, c.name AS customer_name, c.phone AS customer_phone,
            COUNT(si.id) AS item_count
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     LEFT JOIN sale_items si ON si.sale_id = s.id
     GROUP BY s.id
     ORDER BY s.id DESC
     LIMIT 50`
  );
  res.json(
    rows.map((s) => ({
      ...s,
      subtotal: Number(s.subtotal || 0),
      discount: Number(s.discount || 0),
      total: Number(s.total || 0),
      item_count: Number(s.item_count || 0)
    }))
  );
});

app.get('/api/admin/sales/:id', auth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const [saleRows] = await pool.query(
    `SELECT s.*, c.name AS customer_name, c.phone AS customer_phone
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     WHERE s.id = ? LIMIT 1`,
    [id]
  );
  if (!saleRows.length) return res.status(404).json({ message: 'Sale not found' });
  const [items] = await pool.query(
    `SELECT si.*, p.name, p.sku
     FROM sale_items si
     LEFT JOIN products p ON p.id = si.product_id
     WHERE si.sale_id = ?`,
    [id]
  );
  const s = saleRows[0];
  res.json({
    ...s,
    subtotal: Number(s.subtotal || 0),
    discount: Number(s.discount || 0),
    total: Number(s.total || 0),
    items: items.map((i) => ({ ...i, price: Number(i.price || 0), quantity: Number(i.quantity || 0) }))
  });
});

app.post('/api/admin/pos/sale', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) return res.status(400).json({ message: 'Add at least one product to complete the sale' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let customerId = b.customer_id ? Number(b.customer_id) : null;
    const customerName = String(b.customer_name || '').trim();
    const customerPhone = String(b.phone || '').trim();
    if (!customerId && (customerName || customerPhone)) {
      if (customerPhone) {
        const [existing] = await conn.query('SELECT id FROM customers WHERE phone = ? LIMIT 1', [customerPhone]);
        if (existing.length) customerId = existing[0].id;
      }
      if (!customerId) {
        const [custRes] = await conn.query(
          'INSERT INTO customers (name, phone, whatsapp) VALUES (?, ?, ?)',
          [customerName || 'Walk-in Customer', customerPhone, customerPhone]
        );
        customerId = custRes.insertId;
      }
    }

    const receiptItems = [];
    let subtotal = 0;

    for (const item of items) {
      const qty = Number(item.quantity || 0);
      if (qty < 1) throw new Error('Quantity must be at least 1');
      const [prodRows] = await conn.query(
        'SELECT id, name, sku, stock, purchase_price, selling_price, discount_price FROM products WHERE id = ? FOR UPDATE',
        [Number(item.product_id)]
      );
      const product = prodRows[0];
      if (!product) throw new Error('Product not found');
      if (Number(product.stock) < qty) {
        throw new Error(`Insufficient stock for ${product.name} (${product.stock} left)`);
      }
      const unitPrice =
        item.price !== undefined && item.price !== null
          ? Number(item.price)
          : Number(product.discount_price || product.selling_price || 0);
      subtotal += unitPrice * qty;
      receiptItems.push({
        product_id: product.id,
        name: product.name,
        sku: product.sku,
        quantity: qty,
        price: unitPrice,
        purchase_cost: Number(product.purchase_price || 0)
      });
    }

    const discount = Math.max(0, Number(b.discount || 0));
    const total = Math.max(0, subtotal - discount);
    const saleNumber = `POS-${Date.now().toString().slice(-8)}`;
    const paymentMethod = String(b.payment_method || 'Cash');

    const [saleRes] = await conn.query(
      `INSERT INTO sales (sale_number, customer_id, source, subtotal, discount, total, payment_method)
       VALUES (?, ?, 'POS', ?, ?, ?, ?)`,
      [saleNumber, customerId, subtotal, discount, total, paymentMethod]
    );
    const saleId = saleRes.insertId;

    for (const rItem of receiptItems) {
      await conn.query(
        'INSERT INTO sale_items (sale_id, product_id, quantity, price, purchase_cost) VALUES (?, ?, ?, ?, ?)',
        [saleId, rItem.product_id, rItem.quantity, rItem.price, rItem.purchase_cost]
      );
      await conn.query('UPDATE products SET stock = stock - ? WHERE id = ?', [
        rItem.quantity,
        rItem.product_id
      ]);
      await conn.query(
        'INSERT INTO inventory_movements (product_id, type, quantity, reference, note) VALUES (?, ?, ?, ?, ?)',
        [
          rItem.product_id,
          'POS_SALE',
          -rItem.quantity,
          saleNumber,
          customerName ? `Counter sale (${customerName})` : 'Counter POS sale'
        ]
      );
    }

    await conn.commit();
    res.status(201).json({
      id: saleId,
      sale_number: saleNumber,
      customer_name: customerName || 'Walk-in Customer',
      phone: customerPhone,
      payment_method: paymentMethod,
      subtotal,
      discount,
      total,
      items: receiptItems,
      created_at: new Date().toISOString()
    });
  } catch (err) {
    await conn.rollback();
    res.status(409).json({ message: err.message });
  } finally {
    conn.release();
  }
});

// Inventory & Stock Movements
app.get('/api/admin/inventory', auth, requireAdmin, async (_req, res) => {
  const [prodRows] = await pool.query(
    `SELECT p.id, p.name, p.sku, p.brand, p.category_id, c.name AS category,
            p.purchase_price, p.selling_price, p.discount_price, p.stock, p.min_stock, p.images
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     ORDER BY p.stock <= p.min_stock DESC, p.name ASC`
  );
  const products = prodRows.map(formatProduct);

  const [movements] = await pool.query(
    `SELECT m.*, p.name AS product_name, p.sku AS product_sku
     FROM inventory_movements m
     LEFT JOIN products p ON p.id = m.product_id
     ORDER BY m.id DESC
     LIMIT 100`
  );

  const summary = products.reduce(
    (acc, p) => {
      acc.totalSkus += 1;
      acc.totalUnits += p.stock;
      if (p.stock <= 0) acc.outOfStockCount += 1;
      else if (p.stock <= p.min_stock) acc.lowStockCount += 1;
      acc.stockCostValue += p.stock * p.purchase_price;
      acc.stockRetailValue += p.stock * (p.discount_price || p.selling_price);
      return acc;
    },
    {
      totalSkus: 0,
      totalUnits: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      stockCostValue: 0,
      stockRetailValue: 0
    }
  );

  res.json({ products, movements, summary });
});

app.post('/api/admin/inventory/adjust', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const productId = Number(b.product_id);
  const qty = Math.abs(Number(b.quantity || 0));
  const type = String(b.type || 'STOCK_IN').toUpperCase();
  const note = String(b.note || '').trim();

  if (!productId || !qty) {
    return res.status(400).json({ message: 'Select a product and enter quantity greater than 0' });
  }

  const isInbound = type === 'STOCK_IN' || type === 'RETURN';
  const delta = isInbound ? qty : -qty;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT id, name, stock FROM products WHERE id = ? FOR UPDATE', [
      productId
    ]);
    const product = rows[0];
    if (!product) throw new Error('Product not found');
    const newStock = Number(product.stock) + delta;
    if (newStock < 0) {
      throw new Error(`Cannot reduce below 0 (current stock: ${product.stock})`);
    }
    await conn.query('UPDATE products SET stock = ? WHERE id = ?', [newStock, productId]);
    await conn.query(
      'INSERT INTO inventory_movements (product_id, type, quantity, reference, note) VALUES (?, ?, ?, ?, ?)',
      [productId, type, delta, `ADJ-${Date.now().toString().slice(-6)}`, note || type]
    );
    await conn.commit();
    res.json({ message: 'Stock updated', stock: newStock });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ message: err.message });
  } finally {
    conn.release();
  }
});

// Expenses
app.get('/api/admin/expenses', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM expenses ORDER BY id DESC');
  res.json(rows.map((e) => ({ ...e, amount: Number(e.amount || 0) })));
});

app.post('/api/admin/expenses', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const [r] = await pool.query(
    'INSERT INTO expenses (title, category, amount, date, notes) VALUES (?, ?, ?, ?, ?)',
    [b.title, b.category || '', Number(b.amount || 0), b.date || new Date().toISOString().slice(0, 10), b.notes || '']
  );
  res.status(201).json({ id: r.insertId });
});

app.delete('/api/admin/expenses/:id', auth, requireAdmin, async (req, res) => {
  await pool.query('DELETE FROM expenses WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Expense deleted' });
});

// Purchases & Suppliers
app.post('/api/admin/purchases', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) return res.status(400).json({ message: 'Add at least one product to the purchase' });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const subtotal = items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.cost || 0), 0);
    const total = Number(b.total ?? subtotal);
    const paid = Number(b.paid ?? total);
    const [r] = await conn.query(
      'INSERT INTO purchases (supplier_id, invoice_number, status, subtotal, total, paid) VALUES (?, ?, ?, ?, ?, ?)',
      [
        b.supplier_id ? Number(b.supplier_id) : null,
        b.invoice_number || `PO-${Date.now().toString().slice(-6)}`,
        b.status || 'Received',
        subtotal,
        total,
        paid
      ]
    );
    const purchaseId = r.insertId;
    if ((b.status || 'Received') === 'Received') {
      for (const i of items) {
        const qty = Number(i.quantity || 0);
        const cost = Number(i.cost || 0);
        await conn.query(
          'INSERT INTO purchase_items (purchase_id, product_id, quantity, cost) VALUES (?, ?, ?, ?)',
          [purchaseId, Number(i.product_id), qty, cost]
        );
        await conn.query('UPDATE products SET stock = stock + ?, purchase_price = ? WHERE id = ?', [
          qty,
          cost,
          Number(i.product_id)
        ]);
        await conn.query(
          'INSERT INTO inventory_movements (product_id, type, quantity, reference, note) VALUES (?, ?, ?, ?, ?)',
          [Number(i.product_id), 'PURCHASE', qty, b.invoice_number || `PO-${purchaseId}`, 'Supplier purchase received']
        );
      }
      if (b.supplier_id && total - paid !== 0) {
        await conn.query('UPDATE suppliers SET balance = balance + ? WHERE id = ?', [
          total - paid,
          Number(b.supplier_id)
        ]);
      }
    }
    await conn.commit();
    res.status(201).json({ id: purchaseId, message: 'Purchase recorded and stock increased!' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ message: err.message });
  } finally {
    conn.release();
  }
});

app.get('/api/admin/purchases', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, s.name AS supplier_name, COUNT(pi.id) AS item_count
     FROM purchases p
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
     GROUP BY p.id
     ORDER BY p.id DESC`
  );
  res.json(
    rows.map((p) => ({
      ...p,
      subtotal: Number(p.subtotal || 0),
      total: Number(p.total || 0),
      paid: Number(p.paid || 0),
      item_count: Number(p.item_count || 0)
    }))
  );
});

app.get('/api/admin/suppliers', auth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM suppliers ORDER BY name');
  res.json(rows.map((s) => ({ ...s, balance: Number(s.balance || 0) })));
});

app.post('/api/admin/suppliers', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) return res.status(400).json({ message: 'Supplier name is required' });
  const [r] = await pool.query(
    'INSERT INTO suppliers (name, phone, email, address, balance) VALUES (?, ?, ?, ?, ?)',
    [String(b.name).trim(), b.phone || '', b.email || '', b.address || '', Number(b.balance || 0)]
  );
  res.status(201).json({ id: r.insertId, message: 'Supplier added' });
});

app.put('/api/admin/suppliers/:id', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) return res.status(400).json({ message: 'Supplier name is required' });
  await pool.query(
    'UPDATE suppliers SET name = ?, phone = ?, email = ?, address = ?, balance = ? WHERE id = ?',
    [String(b.name).trim(), b.phone || '', b.email || '', b.address || '', Number(b.balance || 0), Number(req.params.id)]
  );
  res.json({ message: 'Supplier updated' });
});

app.delete('/api/admin/suppliers/:id', auth, requireAdmin, async (req, res) => {
  await pool.query('DELETE FROM suppliers WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Supplier deleted' });
});

// Database Backup & Disaster Recovery Restore
const BACKUP_TABLES = [
  'roles',
  'users',
  'categories',
  'products',
  'customers',
  'orders',
  'order_items',
  'payments',
  'inventory_movements',
  'suppliers',
  'purchases',
  'purchase_items',
  'quotations',
  'installation_projects',
  'installation_gallery',
  'project_categories',
  'completed_projects',
  'expenses',
  'sales',
  'sale_items',
  'monthly_reports',
  'settings',
  'activity_logs'
];

async function buildDatabaseBackup() {
  const tables = {};
  const counts = {};
  for (const table of BACKUP_TABLES) {
    const [rows] = await pool.query(`SELECT * FROM \`${table}\``);
    tables[table] = rows;
    counts[table] = rows.length;
  }
  return {
    app: 'salman-solar-electronics',
    version: 1,
    database: dbConfig.database,
    created_at: new Date().toISOString(),
    counts,
    tables
  };
}

async function buildSqlBackup() {
  const snapshot = await buildDatabaseBackup();
  const lines = [
    `-- Salman Solar & Electronics MySQL Backup`,
    `-- Created: ${snapshot.created_at}`,
    `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    `USE \`${dbConfig.database}\`;`,
    `SET FOREIGN_KEY_CHECKS = 0;`,
    ``
  ];
  for (const table of BACKUP_TABLES) {
    const rows = snapshot.tables[table] || [];
    lines.push(`TRUNCATE TABLE \`${table}\`;`);
    if (!rows.length) continue;
    const cols = Object.keys(rows[0]);
    const colList = cols.map((c) => `\`${c}\``).join(', ');
    for (const row of rows) {
      const vals = cols.map((c) => {
        const val = row[c];
        if (val instanceof Date) return mysql.escape(val.toISOString().slice(0, 19).replace('T', ' '));
        return mysql.escape(val);
      });
      lines.push(`INSERT INTO \`${table}\` (${colList}) VALUES (${vals.join(', ')});`);
    }
    lines.push('');
  }
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  return lines.join('\n');
}

async function restoreDatabaseFromSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || !snapshot.tables || typeof snapshot.tables !== 'object') {
    throw new Error('Invalid backup file format. Expected a Salman Solar JSON backup.');
  }

  // Rebuilds database & tables if the database was completely dropped or destroyed
  await ensureSchemaTables();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');

    const [colMeta] = await conn.query(
      `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ?`,
      [dbConfig.database]
    );

    const validColsByTable = {};
    for (const col of colMeta) {
      if (!validColsByTable[col.TABLE_NAME]) validColsByTable[col.TABLE_NAME] = new Map();
      validColsByTable[col.TABLE_NAME].set(col.COLUMN_NAME, col.DATA_TYPE);
    }

    for (const table of [...BACKUP_TABLES].reverse()) {
      if (validColsByTable[table]) {
        await conn.query(`DELETE FROM \`${table}\``);
      }
    }

    const restoredCounts = {};
    for (const table of BACKUP_TABLES) {
      const rows = Array.isArray(snapshot.tables[table]) ? snapshot.tables[table] : [];
      const colTypes = validColsByTable[table];
      if (!colTypes || !rows.length) {
        restoredCounts[table] = 0;
        continue;
      }

      const cols = Object.keys(rows[0]).filter((c) => colTypes.has(c));
      if (!cols.length) {
        restoredCounts[table] = 0;
        continue;
      }

      const colSql = cols.map((c) => `\`${c}\``).join(', ');
      const placeholders = cols.map(() => '?').join(', ');
      const insertSql = `INSERT INTO \`${table}\` (${colSql}) VALUES (${placeholders})`;

      for (const row of rows) {
        const values = cols.map((c) => {
          const val = row[c];
          if (val === undefined || val === null) return null;
          const dataType = colTypes.get(c);
          if ((dataType === 'timestamp' || dataType === 'datetime') && typeof val === 'string' && val.includes('T')) {
            return val.slice(0, 19).replace('T', ' ');
          }
          return val;
        });
        await conn.query(insertSql, values);
      }
      restoredCounts[table] = rows.length;
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    await conn.commit();

    // Ensure Super Admin exists if backup had no users
    await initDatabase();
    return restoredCounts;
  } catch (err) {
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    } catch {}
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

const BACKUP_CONFIG_FILE = path.resolve('server/backup-config.json');

function getConfiguredDrives() {
  const candidates = ['C:\\', 'D:\\', 'E:\\', 'F:\\', 'G:\\'];
  return candidates.filter((d) => {
    try {
      return fs.existsSync(d);
    } catch {
      return false;
    }
  });
}

async function getBackupDir() {
  let configured = '';
  try {
    const [rows] = await pool.query("SELECT `value` FROM settings WHERE `key` = 'backup_dir' LIMIT 1");
    configured = String(rows[0]?.value || '').trim();
  } catch {}
  if (!configured && fs.existsSync(BACKUP_CONFIG_FILE)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(BACKUP_CONFIG_FILE, 'utf8'));
      configured = String(cfg.backup_dir || '').trim();
    } catch {}
  }
  const target = configured ? path.resolve(configured) : path.resolve('server/backups');
  fs.mkdirSync(target, { recursive: true });
  return target;
}

app.get('/api/admin/backup/config', auth, requireAdmin, async (_req, res) => {
  try {
    const backup_dir = await getBackupDir();
    res.json({
      backup_dir,
      default_dir: path.resolve('server/backups'),
      drives: getConfiguredDrives()
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Could not read backup folder config' });
  }
});

app.put('/api/admin/backup/config', auth, requireAdmin, async (req, res) => {
  try {
    const raw = String(req.body?.backup_dir || '').trim();
    const target = raw ? path.resolve(raw) : path.resolve('server/backups');
    fs.mkdirSync(target, { recursive: true });
    fs.accessSync(target, fs.constants.W_OK);

    await pool.query(
      "INSERT INTO settings (`key`, `value`) VALUES ('backup_dir', ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)",
      [raw ? target : '']
    );
    fs.writeFileSync(
      BACKUP_CONFIG_FILE,
      JSON.stringify({ backup_dir: raw ? target : '' }, null, 2),
      'utf8'
    );
    res.json({
      backup_dir: target,
      message: `SSD backup folder updated to: ${target}`
    });
  } catch (err) {
    res.status(400).json({
      message: `Cannot use that folder path (${err.message}). Make sure the drive exists (e.g. C:\\SalmanBackups or D:\\SalmanBackups).`
    });
  }
});

app.get('/api/admin/backup/download', auth, requireAdmin, async (_req, res) => {
  try {
    const backup = await buildDatabaseBackup();
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="salman-backup-${stamp}.json"`);
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    res.status(500).json({ message: err.message || 'Backup download failed' });
  }
});

app.get('/api/admin/backup/sql', auth, requireAdmin, async (_req, res) => {
  try {
    const sqlDump = await buildSqlBackup();
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    res.setHeader('Content-Type', 'application/sql');
    res.setHeader('Content-Disposition', `attachment; filename="salman-backup-${stamp}.sql"`);
    res.send(sqlDump);
  } catch (err) {
    res.status(500).json({ message: err.message || 'SQL backup download failed' });
  }
});

app.get('/api/admin/backup/list', auth, requireAdmin, async (_req, res) => {
  try {
    const dir = await getBackupDir();
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((name) => {
        const fullPath = path.join(dir, name);
        const stat = fs.statSync(fullPath);
        return { name, fullPath, size: stat.size, created_at: stat.mtime.toISOString() };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ dir, files });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Could not list backup snapshots' });
  }
});

app.post('/api/admin/backup/save-local', auth, requireAdmin, async (_req, res) => {
  try {
    const dir = await getBackupDir();
    const backup = await buildDatabaseBackup();
    const sqlDump = await buildSqlBackup();
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `salman-backup-${stamp}.json`;
    const sqlFilename = `salman-backup-${stamp}.sql`;
    const fullPath = path.join(dir, filename);
    const sqlPath = path.join(dir, sqlFilename);
    const jsonText = JSON.stringify(backup, null, 2);
    fs.writeFileSync(fullPath, jsonText, 'utf8');
    fs.writeFileSync(sqlPath, sqlDump, 'utf8');
    res.status(201).json({
      filename,
      sqlFilename,
      fullPath,
      sqlPath,
      dir,
      sizeBytes: Buffer.byteLength(jsonText, 'utf8'),
      counts: backup.counts,
      message: `Backup saved successfully to SSD at ${fullPath}`
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to save backup to SSD' });
  }
});

app.get('/api/admin/backup/local/:filename', auth, requireAdmin, async (req, res) => {
  try {
    const dir = await getBackupDir();
    const safeName = path.basename(req.params.filename || '');
    if (!safeName.endsWith('.json')) return res.status(400).json({ message: 'Invalid backup filename' });
    const fullPath = path.join(dir, safeName);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ message: 'Backup not found' });
    res.download(fullPath, safeName);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/backup/local/:filename', auth, requireAdmin, async (req, res) => {
  try {
    const dir = await getBackupDir();
    const safeName = path.basename(req.params.filename || '');
    if (!safeName.endsWith('.json')) return res.status(400).json({ message: 'Invalid backup filename' });
    const fullPath = path.join(dir, safeName);
    const sqlPath = path.join(dir, safeName.replace(/\.json$/i, '.sql'));
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    if (fs.existsSync(sqlPath)) fs.unlinkSync(sqlPath);
    res.json({ message: `Backup ${safeName} deleted from SSD` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/backup/restore', auth, requireAdmin, express.json({ limit: '50mb' }), async (req, res) => {
  try {
    let snapshot = req.body?.backup;
    if (!snapshot && req.body?.filename) {
      const dir = await getBackupDir();
      const safeName = path.basename(String(req.body.filename));
      const fullPath = path.join(dir, safeName);
      if (!fs.existsSync(fullPath)) {
        return res.status(404).json({ message: 'Selected backup snapshot not found in SSD folder' });
      }
      snapshot = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    }
    const restoredCounts = await restoreDatabaseFromSnapshot(snapshot);
    res.json({
      message: 'Database successfully restored from backup!',
      restoredCounts
    });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Restore failed' });
  }
});

// Safe global error handler (never leak internal stack traces)
app.use((err, _req, res, _next) => {
  console.error('API Error:', err.message);
  res.status(err.status || 500).json({ message: err.message || 'Unexpected server error' });
});

initDatabase()
  .then(() => {
    app.listen(port, () =>
      console.log(`Salman Solar API running at http://localhost:${port} (MySQL: ${dbConfig.database})`)
    );
  })
  .catch((err) => {
    console.error('Failed to connect to MySQL or initialize database:', err);
    process.exit(1);
  });
