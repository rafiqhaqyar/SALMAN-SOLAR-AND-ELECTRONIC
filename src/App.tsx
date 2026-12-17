import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import QRCode from 'qrcode';
import {
  ArrowRight,
  BarChart3,
  BatteryCharging,
  Box,
  Briefcase,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Copy,
  Cpu,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  Fan,
  FileSpreadsheet,
  Film,
  FolderPlus,
  Grid2X2,
  Headphones,
  HeartHandshake,
  ImagePlus,
  Layers,
  Lightbulb,
  Mail,
  MapPin,
  Menu,
  Minus,
  Package,
  Pencil,
  Phone,
  Play,
  Plug,
  Plus,
  Printer,
  QrCode,
  ReceiptText,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Tv,
  Upload,
  Users,
  Video,
  Wallet,
  Wrench,
  X,
  Zap
} from 'lucide-react';

type Category = {
  id: number;
  parent_id?: number | null;
  parent_name?: string | null;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  image_url?: string;
  sort_order?: number;
  direct_count?: number;
  product_count?: number;
};

type Product = {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  category: string;
  category_slug: string;
  category_parent_id?: number | null;
  brand: string;
  model: string;
  sku: string;
  short_description: string;
  description: string;
  specifications: string;
  extra_info?: string;
  purchase_price: number;
  selling_price: number;
  discount_price: number | null;
  offer_percent?: number;
  offer_label?: string;
  stock: number;
  min_stock: number;
  warranty: string;
  images: string[];
  videos: string[];
  featured: number;
  best_selling: number;
  published: number;
};

type SiteSettings = {
  company_name?: string;
  tagline?: string;
  owner_name?: string;
  logo_url?: string;
  public_url?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  currency?: string;
  delivery?: string;
};

type InstallationItem = {
  id: number;
  category: string;
  title: string;
  capacity: string;
  location: string;
  description: string;
  image_url: string;
  sort_order: number;
};

type ProjectCategory = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  sort_order?: number;
  project_count?: number;
};

type CompletedProject = {
  id: number;
  category_id: number | null;
  category?: string;
  category_slug?: string;
  title: string;
  location: string;
  capacity: string;
  completion_date: string;
  description: string;
  images: string[];
  videos: string[];
  featured: number;
  published: number;
};

type CartItem = Product & { quantity: number };

const FALLBACK_IMG =
  'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=700&q=85';

const INSTALLATION_CATEGORIES = [
  '8 Solar Panels',
  '12 Solar Panels',
  '16 Solar Panels',
  'Big Plant',
  'Inverter Installation'
];

const ICON_OPTIONS: Array<{ key: string; label: string; Icon: any }> = [
  { key: 'sun', label: 'Sun / Solar', Icon: Sun },
  { key: 'zap', label: 'Power / Inverter', Icon: Zap },
  { key: 'battery', label: 'Battery', Icon: BatteryCharging },
  { key: 'grid', label: 'Accessories', Icon: Grid2X2 },
  { key: 'shield', label: 'Protection', Icon: ShieldCheck },
  { key: 'package', label: 'Electronics', Icon: Package },
  { key: 'cpu', label: 'Smart Tech', Icon: Cpu },
  { key: 'tv', label: 'Appliances', Icon: Tv },
  { key: 'fan', label: 'Cooling', Icon: Fan },
  { key: 'lightbulb', label: 'Lighting', Icon: Lightbulb },
  { key: 'plug', label: 'Cables / Plugs', Icon: Plug },
  { key: 'wrench', label: 'Tools / Parts', Icon: Wrench }
];

function CategoryIcon({ name, size = 20 }: { name?: string; size?: number }) {
  const found = ICON_OPTIONS.find((item) => item.key === name) || ICON_OPTIONS[5];
  const Icon = found.Icon;
  return <Icon size={size} />;
}

let inMemoryToken: string | null = null;
let inMemoryRefreshToken: string | null = null;
let inMemoryUser: string | null = null;

const safeStorageGet = (key: string): string | null => {
  try {
    const val = localStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // fallback to memory for restricted mobile browsers
  }
  if (key === 'admin_token') return inMemoryToken;
  if (key === 'admin_refresh_token') return inMemoryRefreshToken;
  if (key === 'admin_user') return inMemoryUser;
  return null;
};

const safeStorageSet = (key: string, value: string) => {
  if (key === 'admin_token') inMemoryToken = value;
  if (key === 'admin_refresh_token') inMemoryRefreshToken = value;
  if (key === 'admin_user') inMemoryUser = value;
  try {
    localStorage.setItem(key, value);
  } catch {
    // keep in-memory token if storage is blocked
  }
};

const safeStorageRemove = (key: string) => {
  if (key === 'admin_token') inMemoryToken = null;
  if (key === 'admin_refresh_token') inMemoryRefreshToken = null;
  if (key === 'admin_user') inMemoryUser = null;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
};

let refreshSessionPromise: Promise<string | null> | null = null;

const refreshAdminSession = async (): Promise<string | null> => {
  const refreshToken = safeStorageGet('admin_refresh_token');
  if (!refreshToken) return null;
  if (!refreshSessionPromise) {
    refreshSessionPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken })
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json().catch(() => null);
        if (data?.token) {
          safeStorageSet('admin_token', data.token);
          if (data.refresh_token) safeStorageSet('admin_refresh_token', data.refresh_token);
          if (data.user) safeStorageSet('admin_user', JSON.stringify(data.user));
          return String(data.token);
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshSessionPromise = null;
      });
  }
  return refreshSessionPromise;
};

const clearAdminSession = () => {
  safeStorageRemove('admin_token');
  safeStorageRemove('admin_refresh_token');
  safeStorageRemove('admin_user');
};

const compressImageForUpload = async (file: File): Promise<File> => {
  const compressible = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type);
  if (!compressible || file.size <= 650 * 1024) return file;
  try {
    const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Image decode failed'));
      };
      img.src = objUrl;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width || 1, bitmap.height || 1));
    const width = Math.max(1, Math.round((bitmap.width || 1) * scale));
    const height = Math.max(1, Math.round((bitmap.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outType, outType === 'image/jpeg' ? 0.84 : undefined)
    );
    if (!blob || blob.size >= file.size) return file;
    const safeName = file.name.replace(/\.[^.]+$/, '') + (outType === 'image/png' ? '.png' : '.jpg');
    return new File([blob], safeName, { type: outType });
  } catch {
    return file;
  }
};

const api = async (url: string, options?: RequestInit, retryAuth = true): Promise<any> => {
  const token = safeStorageGet('admin_token');
  const isFormData = options?.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(url, {
      cache: 'no-store',
      ...options,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers
      }
    });
  } catch {
    throw new Error('Could not reach the server. Please check your internet connection or try a smaller file.');
  }
  if (res.status === 401 && retryAuth) {
    const newToken = await refreshAdminSession();
    if (newToken) {
      return api(url, options, false);
    }
  }
  if (!res.ok) {
    throw new Error((await res.json().catch(() => ({ message: 'Request failed' }))).message || 'Request failed');
  }
  return res.json();
};

const uploadMediaFiles = async (files: FileList | File[], folder = 'media') => {
  const prepared = await Promise.all(Array.from(files).map((file) => compressImageForUpload(file)));
  const formData = new FormData();
  prepared.forEach((file) => formData.append('files', file));
  const data = await api(`/api/uploads?folder=${encodeURIComponent(folder)}`, {
    method: 'POST',
    body: formData
  });
  return (data.files || []) as Array<{ url: string; name: string; type: 'image' | 'video' }>;
};

const money = (n: number) => `Rs ${Math.round(n || 0).toLocaleString('en-PK')}`;

const cleanWhatsapp = (num?: string) => {
  const digits = (num || '03052617230').replace(/[^0-9]/g, '');
  if (digits.startsWith('03') && digits.length === 11) return '92' + digits.slice(1);
  return digits || '923052617230';
};

const cleanTel = (num?: string) => {
  const cleaned = (num || '03052617230').replace(/[^\d+]/g, '');
  return cleaned || '03052617230';
};

const isValidMediaUrl = (url?: string) =>
  !!url && /^(https?:\/\/|\/|data:)/i.test(String(url).trim());

const DEFAULT_LOGO_URL = '/images/profile-logo.png';
const resolveLogoUrl = (url?: string) =>
  isValidMediaUrl(url) ? String(url).trim() : DEFAULT_LOGO_URL;

const formatPakPhone = (raw: string) => {
  let clean = raw.replace(/[^\d+]/g, '');
  if (clean.includes('+')) {
    clean = (clean.startsWith('+') ? '+' : '') + clean.replace(/\+/g, '');
  }
  return clean.startsWith('+') ? clean.slice(0, 13) : clean.slice(0, 11);
};

const validatePakPhone = (phone: string, required = true): string => {
  const val = phone.trim();
  if (!val) return required ? 'Phone number is required' : '';
  if (/^03\d{9}$/.test(val) || /^\+923\d{9}$/.test(val)) return '';
  return 'Enter a valid Pakistani number starting with 03 (11 digits) or +923 (e.g. +923XXXXXXXXX).';
};

function BrandLogo({
  settings,
  subtitleOverride
}: {
  settings: SiteSettings;
  subtitleOverride?: string;
}) {
  const name = settings.company_name || 'Salman Solar & Electronics';
  const shortTitle = name.split(' ')[0] || 'Salman';
  const subtitle =
    subtitleOverride ||
    settings.tagline ||
    (name.includes(' ') ? name.slice(shortTitle.length).trim() : 'Solar & Electronics');
  const logoUrl = resolveLogoUrl(settings.logo_url);

  return (
    <>
      <span className="brand-mark has-logo">
        <img src={logoUrl} alt={name} className="brand-logo-img" />
      </span>
      <span>
        <strong>{shortTitle}</strong>
        <small>{subtitle}</small>
      </span>
    </>
  );
}

function Header({
  cartCount,
  settings,
  categories
}: {
  cartCount: number;
  settings: SiteSettings;
  categories: Category[];
}) {
  const [open, setOpen] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setOpen(false);
    setDropOpen(false);
  }, [loc.pathname, loc.search]);

  const topCategories = useMemo(() => categories.filter((c) => !c.parent_id), [categories]);
  const childrenOf = useCallback(
    (parentId: number) => categories.filter((c) => c.parent_id === parentId),
    [categories]
  );

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <a
              href={`tel:${cleanTel(settings.phone)}`}
              style={{ color: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
            >
              <Phone size={14} /> Call: {settings.phone || '03052617230'}
            </a>
            <a
              href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${encodeURIComponent(
                'Hello, I am interested in your solar and electronics products. Please share details.'
              )}`}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#86efac', display: 'inline-flex', alignItems: 'center', gap: 5, textDecoration: 'none', fontWeight: 700 }}
            >
              WhatsApp: {settings.phone || '03052617230'}
            </a>
          </span>
        </div>
      </header>
      <nav className="nav">
        <div className="container nav-inner">
          <Link className="brand" to="/">
            <BrandLogo settings={settings} />
          </Link>
          <button className="menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">
            {open ? <X /> : <Menu />}
          </button>
          <div className={`nav-links ${open ? 'open' : ''}`}>
            <Link to="/">Home</Link>
            <Link to="/about">About</Link>
            <div
              className={`nav-dropdown ${dropOpen ? 'open' : ''}`}
              onMouseEnter={() => setDropOpen(true)}
              onMouseLeave={() => setDropOpen(false)}
            >
              <div className="nav-drop-trigger">
                <Link to="/products">Products</Link>
                <button
                  type="button"
                  className="nav-drop-caret"
                  aria-label="Toggle product categories"
                  onClick={() => setDropOpen((v) => !v)}
                >
                  <ChevronDown size={14} />
                </button>
              </div>
              <div className="nav-drop-menu">
                <Link className="nav-drop-all" to="/products">
                  <Grid2X2 size={15} /> All Solar &amp; Electronic Products
                </Link>
                <div className="nav-drop-cols">
                  {topCategories.map((cat) => {
                    const subs = childrenOf(cat.id);
                    return (
                      <div key={cat.id} className="nav-drop-group">
                        <Link
                          className="nav-drop-item"
                          to={`/products?category=${encodeURIComponent(cat.slug)}`}
                        >
                          {cat.image_url ? (
                            <img src={cat.image_url} alt={cat.name} className="cat-mini-img" />
                          ) : (
                            <CategoryIcon name={cat.icon} size={15} />
                          )}
                          <span>{cat.name}</span>
                        </Link>
                        {subs.length > 0 && (
                          <div className="nav-drop-subs">
                            {subs.map((sub) => (
                              <Link
                                key={sub.id}
                                className="nav-drop-sub"
                                to={`/products?category=${encodeURIComponent(sub.slug)}`}
                              >
                                {sub.image_url ? (
                                  <img src={sub.image_url} alt={sub.name} className="cat-mini-img" />
                                ) : (
                                  <CategoryIcon name={sub.icon} size={13} />
                                )}
                                <span>{sub.name}</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <Link to="/services">Installation</Link>
            <Link to="/projects">Projects</Link>
            <Link to="/contact">Contact</Link>
          </div>
          <div className="nav-actions">
            <Link to="/cart" className="icon-btn cart-icon">
              <ShoppingCart />
              <b>{cartCount}</b>
            </Link>
          </div>
        </div>
      </nav>
    </>
  );
}

function Footer({ settings }: { settings: SiteSettings }) {
  return (
    <footer>
      <div className="container footer-grid">
        <div>
          <div className="brand footer-brand">
            <BrandLogo settings={settings} />
          </div>
          <p>Reliable solar and electronics solutions for homes, businesses and industry.</p>
        </div>
        <div>
          <h4>Quick Links</h4>
          <Link to="/products">Products</Link>
          <Link to="/services">Installation</Link>
          <Link to="/projects">Projects</Link>
          <Link to="/contact">Contact</Link>
        </div>
        <div>
          <h4>Contact</h4>
          <a href={`tel:${cleanTel(settings.phone)}`} style={{ display: 'block', marginBottom: 6 }}>
            Call: {settings.phone || '03052617230'}
          </a>
          <a
            href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${encodeURIComponent(
              'Hello, I would like to inquire about your solar and electronics products.'
            )}`}
            target="_blank"
            rel="noreferrer"
            style={{ display: 'block', marginBottom: 6 }}
          >
            WhatsApp: {settings.phone || '03052617230'}
          </a>
          <p>
            <a href={`mailto:${settings.email || 'salmansolarandelectronics@gmail.com'}`}>
              {settings.email || 'salmansolarandelectronics@gmail.com'}
            </a>
          </p>
          <p>{settings.address || 'Pashat Bazar, Tehsile Salarazi, Distric Bajaur'}</p>
        </div>
      </div>
      <div className="container copyright">
        © 2026 {settings.company_name || 'Salman Solar & Electronics'}. All rights reserved.
      </div>
    </footer>
  );
}

function WhatsApp({ settings }: { settings: SiteSettings }) {
  const text = encodeURIComponent(
    'Hello, I am interested in your solar and electronics products. Please contact me with more details.'
  );
  return (
    <a
      className="whatsapp"
      href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${text}`}
      target="_blank"
      rel="noreferrer"
      aria-label="WhatsApp"
      title={`Chat on WhatsApp (${settings.phone || '03052617230'})`}
    >
      <Phone />
    </a>
  );
}

const getProductOfferLabel = (p: Partial<Product>): string => {
  const custom = String(p.offer_label || '').trim();
  if (custom) return custom;
  const explicitPct = Number(p.offer_percent || 0);
  if (explicitPct > 0) return `${explicitPct}% OFF`;
  const sell = Number(p.selling_price || 0);
  const disc = Number(p.discount_price || 0);
  if (sell > 0 && disc > 0 && disc < sell) {
    const calc = Math.round(((sell - disc) / sell) * 100);
    return calc > 0 ? `${calc}% OFF` : 'SPECIAL OFFER';
  }
  return '';
};

const buildOfferShareText = (p: Product, shopName = 'Salman Solar & Electronics') => {
  const offer = getProductOfferLabel(p);
  const sell = Number(p.selling_price || 0);
  const disc = Number(p.discount_price || 0);
  const finalPrice = disc > 0 && disc < sell ? disc : sell;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const productUrl = origin ? `${origin}/products/${p.slug}` : `/products/${p.slug}`;
  return [
    offer ? `🔥 *${offer} — ${shopName}*` : `☀️ *${shopName} Featured Product*`,
    ``,
    `*${p.name}*`,
    p.category ? `Category: ${p.category}` : '',
    p.brand ? `Brand: ${p.brand}` : '',
    offer && disc > 0 && disc < sell
      ? `Original Price: ~${money(sell)}~\nOffer Price: *${money(finalPrice)}* (${offer})`
      : `Price: *${money(finalPrice)}*`,
    p.short_description ? `\n${p.short_description}` : '',
    ``,
    `View full details & order: ${productUrl}`
  ]
    .filter(Boolean)
    .join('\n');
};

function ProductCard({
  p,
  add,
  settings
}: {
  p: Product;
  add: (p: Product) => void;
  settings: SiteSettings;
}) {
  const price = p.discount_price || p.selling_price;
  const hasVideo = (p.videos || []).length > 0;
  const picCount = (p.images || []).length;
  const offerText = getProductOfferLabel(p);
  return (
    <article className="product-card">
      <Link className="product-media" to={`/products/${p.slug}`}>
        <img src={p.images?.[0] || FALLBACK_IMG} alt={p.name} loading="lazy" />
        {offerText && (
          <span className="offer-tag">
            <Tag size={11} /> {offerText}
          </span>
        )}
        <span className="stock-tag">{p.stock > 0 ? 'In Stock' : 'Out of Stock'}</span>
        {hasVideo && (
          <span className="video-tag">
            <Play size={11} /> Video
          </span>
        )}
        {picCount > 1 && <span className="proj-pic-count">{picCount} photos</span>}
      </Link>
      <div className="product-body">
        <div className="product-meta-row">
          <small>{p.category || p.brand || 'General'}</small>
          {offerText && <span className="offer-inline-pill">{offerText}</span>}
        </div>
        <Link className="product-title" to={`/products/${p.slug}`}>
          {p.name}
        </Link>
        {p.short_description && <p className="product-short-desc">{p.short_description}</p>}
        <div className="price">
          <strong>{money(price)}</strong>
          {p.discount_price && p.discount_price < p.selling_price && <del>{money(p.selling_price)}</del>}
        </div>
        <div className="product-actions">
          <button className="btn btn-primary" disabled={p.stock < 1} onClick={() => add(p)}>
            <ShoppingCart size={16} /> Add to Cart
          </button>
          <Link className="btn btn-soft" to={`/products/${p.slug}`}>
            Details
          </Link>
          <a
            className="btn btn-soft"
            href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${encodeURIComponent(
              `Hello, I am interested in ${p.name}. Please provide more information and the latest price.`
            )}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`Inquire about ${p.name} on WhatsApp`}
          >
            <Phone size={16} />
          </a>
        </div>
      </div>
    </article>
  );
}

function Home({
  products,
  categories,
  add,
  settings
}: {
  products: Product[];
  categories: Category[];
  add: (p: Product) => void;
  settings: SiteSettings;
}) {
  const heroPhone = settings.phone || '03052617230';
  const heroPhoneHref = `tel:${cleanTel(heroPhone)}`;
  const heroEmail = settings.email || 'salmansolarandelectronics@gmail.com';
  const heroAddress = settings.address || 'Pashat Bazar, Tehsile Salarazi, Distric Bajaur';

  return (
    <>
      <section className="hero-banner-section">
        <div className="hero-banner-frame">
          <img
            src="/images/hero-banner.jpg"
            alt="Salman Solar & Electronics — Clean Energy Bright Future. Solar Panels, Inverters, Batteries, Electronics and Home Appliances."
            className="hero-banner-img"
            width={1024}
            height={576}
            fetchPriority="high"
          />
        </div>
        <div className="hero-action-bar">
          <div className="container hero-action-inner">
            <div className="hero-actions-row">
              <Link className="btn btn-primary btn-lg" to="/products">
                Shop Products <ArrowRight size={18} />
              </Link>
              <Link className="btn btn-gold btn-lg" to="/services">
                Request Installation
              </Link>
            </div>
            <div className="hero-contact-strip" aria-label="Business Contact Details">
              <a className="hero-contact-pill" href={heroPhoneHref}>
                <Phone size={15} />
                <span>{heroPhone}</span>
              </a>
              <a className="hero-contact-pill" href={`mailto:${heroEmail}`}>
                <Mail size={15} />
                <span>{heroEmail}</span>
              </a>
              <Link className="hero-contact-pill" to="/contact">
                <MapPin size={15} />
                <span>{heroAddress}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
      <section className="trust-strip">
        <div className="container trust-grid">
          <div>
            <ShieldCheck />
            <span>
              <strong>Genuine Products</strong>
              <small>Trusted global brands</small>
            </span>
          </div>
          <div>
            <Truck />
            <span>
              <strong>Delivery Available</strong>
              <small>Across the region</small>
            </span>
          </div>
          <div>
            <Headphones />
            <span>
              <strong>Expert Support</strong>
              <small>Sales & technical help</small>
            </span>
          </div>
          <div>
            <HeartHandshake />
            <span>
              <strong>Warranty Service</strong>
              <small>Reliable after-sales care</small>
            </span>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Our Range</span>
              <h2>Shop by category</h2>
            </div>
            <Link to="/products">
              View all <ArrowRight size={16} />
            </Link>
          </div>
          <div className="category-grid">
            {categories
              .filter((c) => !c.parent_id)
              .map((c) => {
                const subs = categories.filter((s) => s.parent_id === c.id);
                return (
                  <div className="category-card-wrap" key={c.id}>
                    <Link
                      className="category"
                      to={`/products?category=${encodeURIComponent(c.slug)}`}
                    >
                      <div className="category-icon">
                        {c.image_url ? (
                          <img src={c.image_url} alt={c.name} className="cat-card-img" />
                        ) : (
                          <CategoryIcon name={c.icon} size={22} />
                        )}
                      </div>
                      <strong>{c.name}</strong>
                      <span>
                        {c.description || `${c.product_count ?? 0} products`} <ArrowRight size={14} />
                      </span>
                    </Link>
                    {subs.length > 0 && (
                      <div className="home-sub-chips">
                        {subs.map((sub) => (
                          <Link
                            key={sub.id}
                            className="home-sub-chip"
                            to={`/products?category=${encodeURIComponent(sub.slug)}`}
                          >
                            {sub.image_url && <img src={sub.image_url} alt={sub.name} />}
                            <span>{sub.name}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      </section>
      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Customer Favorites</span>
              <h2>Featured products</h2>
            </div>
            <Link to="/products">
              View catalog <ArrowRight size={16} />
            </Link>
          </div>
          <div className="product-grid">
            {products
              .filter((p) => p.featured)
              .slice(0, 4)
              .map((p) => (
                <ProductCard p={p} add={add} settings={settings} key={p.id} />
              ))}
          </div>
        </div>
      </section>

      {products.some((p) => Boolean(getProductOfferLabel(p))) && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">Limited-Time Deals</span>
                <h2>Special Product Offers</h2>
              </div>
              <Link to="/products">
                Explore all offers <ArrowRight size={16} />
              </Link>
            </div>
            <div className="product-grid">
              {products
                .filter((p) => Boolean(getProductOfferLabel(p)))
                .slice(0, 4)
                .map((p) => (
                  <ProductCard p={p} add={add} settings={settings} key={`offer-${p.id}`} />
                ))}
            </div>
          </div>
        </section>
      )}

      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Browse Every Department</span>
              <h2>Products by Category</h2>
            </div>
            <Link to="/products">
              Open full store <ArrowRight size={16} />
            </Link>
          </div>
          <div className="home-cat-showcases">
            {categories
              .filter((c) => !c.parent_id)
              .map((cat) => {
                const subIds = categories.filter((s) => s.parent_id === cat.id).map((s) => s.id);
                const catProducts = products.filter(
                  (p) => p.category_id === cat.id || subIds.includes(p.category_id || -1)
                );
                if (!catProducts.length && !cat.image_url) return null;
                const coverImg =
                  cat.image_url || catProducts.find((p) => p.images?.length)?.images?.[0] || FALLBACK_IMG;
                return (
                  <div key={cat.id} className="home-cat-showcase panel">
                    <div className="home-cat-banner">
                      <Link
                        to={`/products?category=${encodeURIComponent(cat.slug)}`}
                        className="home-cat-photo"
                      >
                        <img src={coverImg} alt={cat.name} loading="lazy" />
                      </Link>
                      <div className="home-cat-meta">
                        <span className="eyebrow">{catProducts.length} Products Available</span>
                        <h3>{cat.name}</h3>
                        <p>
                          {cat.description ||
                            `Explore genuine ${cat.name} products with warranty, clear specs, and fast delivery.`}
                        </p>
                        <div className="home-cat-actions">
                          <Link
                            to={`/products?category=${encodeURIComponent(cat.slug)}`}
                            className="btn btn-primary btn-sm"
                          >
                            View {cat.name} <ArrowRight size={14} />
                          </Link>
                          {categories
                            .filter((s) => s.parent_id === cat.id)
                            .slice(0, 4)
                            .map((sub) => (
                              <Link
                                key={sub.id}
                                to={`/products?category=${encodeURIComponent(sub.slug)}`}
                                className="home-sub-chip"
                              >
                                {sub.image_url && <img src={sub.image_url} alt={sub.name} />}
                                <span>{sub.name}</span>
                              </Link>
                            ))}
                        </div>
                      </div>
                    </div>
                    {catProducts.length > 0 && (
                      <div className="product-grid home-cat-products">
                        {catProducts.slice(0, 4).map((p) => (
                          <ProductCard p={p} add={add} settings={settings} key={p.id} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container split">
          <div>
            <span className="eyebrow">Complete Solar Solutions</span>
            <h2>From 8-panel homes to big industrial plants</h2>
            <p>
              Explore our 8, 12, and 16 solar panel home setups, commercial big plants, and clean
              inverter installations engineered for reliable long-term performance.
            </p>
            <div className="feature-list">
              <div>
                <span>01</span>
                <p>
                  <strong>Site Assessment</strong>
                  <small>Professional load and roof analysis</small>
                </p>
              </div>
              <div>
                <span>02</span>
                <p>
                  <strong>System Design</strong>
                  <small>8, 12, 16 panels, big plants & inverter setups</small>
                </p>
              </div>
              <div>
                <span>03</span>
                <p>
                  <strong>Certified Installation</strong>
                  <small>Safe, neat and tested execution</small>
                </p>
              </div>
            </div>
            <Link className="btn btn-primary" to="/services">
              Explore installations <ArrowRight size={16} />
            </Link>
          </div>
          <img
            className="split-image"
            src="https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=1000&q=85"
            alt="Solar panels on an industrial roof"
          />
        </div>
      </section>
      <section className="cta">
        <div className="container cta-inner">
          <div>
            <span>Have a project in mind?</span>
            <h2>Get a custom solar solution today.</h2>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a className="btn btn-white btn-lg" href={`tel:${cleanTel(settings.phone)}`}>
              <Phone size={18} /> Call {settings.phone || '03052617230'}
            </a>
            <a
              className="btn btn-whatsapp btn-lg"
              href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${encodeURIComponent(
                'Hello, I want to discuss solar and electronics products.'
              )}`}
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp Us
            </a>
            <Link className="btn btn-white btn-lg" to="/contact">
              Contact Form <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Products({
  products,
  categories,
  add,
  settings
}: {
  products: Product[];
  categories: Category[];
  add: (p: Product) => void;
  settings: SiteSettings;
}) {
  const loc = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const urlCat = new URLSearchParams(loc.search).get('category') || 'All';
  const [selectedCategory, setSelectedCategory] = useState(urlCat);

  useEffect(() => {
    setSelectedCategory(new URLSearchParams(loc.search).get('category') || 'All');
  }, [loc.search]);

  const chooseCategory = (catValue: string) => {
    setSelectedCategory(catValue);
    if (catValue === 'All') navigate('/products', { replace: true });
    else navigate(`/products?category=${encodeURIComponent(catValue)}`, { replace: true });
  };

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.slug === selectedCategory || c.name === selectedCategory) || null,
    [categories, selectedCategory]
  );

  const [expandedParents, setExpandedParents] = useState<Record<number, boolean>>({});
  const toggleExpand = (id: number) =>
    setExpandedParents((prev) => ({ ...prev, [id]: !prev[id] }));

  useEffect(() => {
    // Auto-expand electronic devices parent or the active category's parent
    const next: Record<number, boolean> = {};
    categories.forEach((c) => {
      if (!c.parent_id && categories.some((s) => s.parent_id === c.id)) {
        next[c.id] = true;
      }
    });
    setExpandedParents((prev) => ({ ...next, ...prev }));
  }, [categories]);

  const filtered = useMemo(() => {
    const activeCatId = activeCategoryObj?.id ?? null;
    const childIds = activeCatId
      ? categories.filter((c) => c.parent_id === activeCatId).map((c) => c.id)
      : [];
    return products.filter((p) => {
      const matchesCat =
        selectedCategory === 'All' ||
        p.category_slug === selectedCategory ||
        p.category === selectedCategory ||
        (activeCatId !== null && (p.category_id === activeCatId || childIds.includes(p.category_id || -1)));
      const matchesSearch =
        !search ||
        `${p.name} ${p.brand} ${p.sku} ${p.category}`.toLowerCase().includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [products, categories, selectedCategory, activeCategoryObj, search]);

  const topCategories = useMemo(() => categories.filter((c) => !c.parent_id), [categories]);

  return (
    <main>
      <div className="page-head">
        <div className="container">
          <span>Store</span>
          <h1>{activeCategoryObj ? activeCategoryObj.name : 'Solar & Electronics'}</h1>
        </div>
      </div>
      <section className="section">
        <div className="container shop-layout">
          <aside className="category-sidebar">
            <div className="cat-side-header">
              <Layers size={16} />
              <strong>Categories</strong>
            </div>
            <div className="cat-side-list">
              <button
                type="button"
                className={`cat-side-btn ${selectedCategory === 'All' ? 'active' : ''}`}
                onClick={() => chooseCategory('All')}
              >
                <span className="cat-side-label">
                  <Grid2X2 size={16} />
                  <span>All Products</span>
                </span>
                <span className="cat-count">{products.length}</span>
              </button>
              {topCategories.map((c) => {
                const isActive = selectedCategory === c.slug || selectedCategory === c.name;
                const subs = categories.filter((s) => s.parent_id === c.id);
                const subIds = subs.map((s) => s.id);
                const count = products.filter(
                  (p) => p.category_id === c.id || subIds.includes(p.category_id || -1)
                ).length;
                const isOpen = !!expandedParents[c.id];
                return (
                  <div key={c.id} className="cat-side-group">
                    <div className={`cat-side-row ${isActive ? 'active' : ''}`}>
                      <button
                        type="button"
                        className={`cat-side-btn ${isActive ? 'active' : ''}`}
                        onClick={() => chooseCategory(c.slug)}
                      >
                        <span className="cat-side-label">
                          {c.image_url ? (
                            <img src={c.image_url} alt={c.name} className="cat-mini-img" />
                          ) : (
                            <CategoryIcon name={c.icon} size={16} />
                          )}
                          <span>{c.name}</span>
                        </span>
                        <span className="cat-count">{count}</span>
                      </button>
                      {subs.length > 0 && (
                        <button
                          type="button"
                          className={`cat-expand-btn ${isOpen ? 'open' : ''}`}
                          onClick={() => toggleExpand(c.id)}
                          aria-label={`Toggle ${c.name} subcategories`}
                        >
                          <ChevronDown size={14} />
                        </button>
                      )}
                    </div>
                    {subs.length > 0 && isOpen && (
                      <div className="cat-sub-list">
                        {subs.map((sub) => {
                          const subActive =
                            selectedCategory === sub.slug || selectedCategory === sub.name;
                          const subCount = products.filter((p) => p.category_id === sub.id).length;
                          return (
                            <button
                              type="button"
                              key={sub.id}
                              className={`cat-side-btn cat-sub-btn ${subActive ? 'active' : ''}`}
                              onClick={() => chooseCategory(sub.slug)}
                            >
                              <span className="cat-side-label">
                                {sub.image_url ? (
                                  <img src={sub.image_url} alt={sub.name} className="cat-mini-img" />
                                ) : (
                                  <CategoryIcon name={sub.icon} size={14} />
                                )}
                                <span>{sub.name}</span>
                              </span>
                              <span className="cat-count">{subCount}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          <div className="shop-main">
            <div className="shop-toolbar">
              <label className="search-box">
                <Search size={17} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search products by name, brand or SKU"
                />
              </label>
              <span>{filtered.length} products</span>
            </div>
            {activeCategoryObj && (
              <div className="category-hero-banner panel">
                <img
                  src={
                    activeCategoryObj.image_url ||
                    filtered.find((p) => p.images?.length)?.images?.[0] ||
                    FALLBACK_IMG
                  }
                  alt={activeCategoryObj.name}
                />
                <div>
                  <span className="eyebrow">Category Overview</span>
                  <h2>{activeCategoryObj.name}</h2>
                  <p>
                    {activeCategoryObj.description ||
                      `Browse ${filtered.length} available ${activeCategoryObj.name} items below. Click any product for full specifications, pictures, and ordering options.`}
                  </p>
                  {categories.some((s) => s.parent_id === activeCategoryObj.id) && (
                    <div className="home-sub-chips" style={{ marginTop: 10 }}>
                      {categories
                        .filter((s) => s.parent_id === activeCategoryObj.id)
                        .map((sub) => (
                          <button
                            type="button"
                            key={sub.id}
                            className="home-sub-chip"
                            onClick={() => chooseCategory(sub.slug)}
                          >
                            {sub.image_url && <img src={sub.image_url} alt={sub.name} />}
                            <span>{sub.name}</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="product-grid store-grid">
              {filtered.map((p) => (
                <ProductCard p={p} add={add} settings={settings} key={p.id} />
              ))}
            </div>
            {filtered.length === 0 && (
              <div className="empty">No products match your selected category or search.</div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function ProductDetail({
  products,
  add,
  settings
}: {
  products: Product[];
  add: (p: Product) => void;
  settings: SiteSettings;
}) {
  const { slug } = useParams();
  const [fetched, setFetched] = useState<Product | null>(null);
  const [activeMedia, setActiveMedia] = useState(0);

  const p = products.find((x) => x.slug === slug) || fetched;

  useEffect(() => {
    setActiveMedia(0);
    if (!products.find((x) => x.slug === slug) && slug) {
      fetch(`/api/products/${slug}`)
        .then((r) => (r.ok ? r.json() : null))
        .then(setFetched)
        .catch(() => {});
    }
  }, [slug, products]);

  if (!p) return <div className="empty">Product not found.</div>;

  const mediaItems: Array<{ kind: 'image' | 'video'; url: string }> = [
    ...(p.images || []).map((url) => ({ kind: 'image' as const, url })),
    ...(p.videos || []).map((url) => ({ kind: 'video' as const, url }))
  ];
  if (!mediaItems.length) {
    mediaItems.push({ kind: 'image', url: FALLBACK_IMG });
  }
  const current = mediaItems[activeMedia] || mediaItems[0];
  const price = p.discount_price || p.selling_price;
  const offerText = getProductOfferLabel(p);
  const [copiedShare, setCopiedShare] = useState(false);

  const shareProductOffer = async () => {
    const text = buildOfferShareText(p, settings.company_name || 'Salman Solar & Electronics');
    const url = `${window.location.origin}/products/${p.slug}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${p.name}${offerText ? ` (${offerText})` : ''}`, text, url });
        return;
      } catch {
        // fallback to clipboard copy below
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2400);
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <main>
      <div className="container detail">
        <div className="detail-gallery-wrap">
          <div className="detail-gallery">
            {current.kind === 'video' ? (
              <video key={current.url} src={current.url} controls playsInline className="detail-video" />
            ) : (
              <img src={current.url} alt={p.name} />
            )}
          </div>
          {mediaItems.length > 1 && (
            <div className="gallery-thumbs">
              {mediaItems.map((m, idx) => (
                <button
                  type="button"
                  key={`${m.url}-${idx}`}
                  className={`thumb-btn ${idx === activeMedia ? 'active' : ''}`}
                  onClick={() => setActiveMedia(idx)}
                >
                  {m.kind === 'video' ? (
                    <span className="thumb-video">
                      <Play size={18} />
                      <small>Video</small>
                    </span>
                  ) : (
                    <img src={m.url} alt={`${p.name} ${idx + 1}`} />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="detail-info">
          <span className="eyebrow">
            {p.brand} · {p.category || 'Product'}
          </span>
          <h1>{p.name}</h1>
          <div className="price detail-price">
            <strong>{money(price)}</strong>
            {p.discount_price && p.discount_price < p.selling_price && <del>{money(p.selling_price)}</del>}
            {offerText && (
              <span className="offer-inline-pill">
                <Tag size={13} /> {offerText}
              </span>
            )}
          </div>
          <p>{p.description || p.short_description}</p>
          <div className="detail-meta">
            <span>
              SKU <strong>{p.sku || '-'}</strong>
            </span>
            <span>
              Model <strong>{p.model || '-'}</strong>
            </span>
            <span>
              Warranty <strong>{p.warranty || '-'}</strong>
            </span>
          </div>
          <div className="detail-actions">
            <button className="btn btn-primary btn-lg" disabled={p.stock < 1} onClick={() => add(p)}>
              <ShoppingCart size={18} /> Add to Cart
            </button>
            <a
              className="btn btn-whatsapp btn-lg"
              target="_blank"
              rel="noreferrer"
              href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${encodeURIComponent(
                `Hello, I am interested in ${p.name}. Please provide more information and the latest price.`
              )}`}
            >
              <Phone size={18} /> WhatsApp Inquiry
            </a>
            <button type="button" className="btn btn-soft btn-lg" onClick={shareProductOffer}>
              <Share2 size={18} /> {copiedShare ? 'Post Copied!' : 'Share Offer'}
            </button>
          </div>
          <div className="stock-status">
            <span className={p.stock > 0 ? 'in' : 'out'} />
            {p.stock > 0 ? `${p.stock} units available` : 'Currently unavailable'}
          </div>
        </div>
        <div className="specs">
          <h2>Specifications</h2>
          {p.specifications
            ?.split('\n')
            .filter(Boolean)
            .map((line, i) => (
              <div key={i}>
                <span>{line.split(':')[0]}</span>
                <strong>{line.split(':').slice(1).join(':').trim() || line}</strong>
              </div>
            ))}
          {p.extra_info && p.extra_info.trim() && (
            <div className="product-extra-info">
              <h3>Extra Product Information</h3>
              <p>{p.extra_info}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function InstallationPage({ settings }: { settings: SiteSettings }) {
  const [gallery, setGallery] = useState<InstallationItem[]>([]);
  const [selectedCat, setSelectedCat] = useState('All');
  const [lightbox, setLightbox] = useState<InstallationItem | null>(null);
  const [capacity, setCapacity] = useState('8 Solar Panels (4.4 kW)');
  const [phoneInput, setPhoneInput] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [reqError, setReqError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch('/api/installation-gallery')
      .then((r) => r.json())
      .then(setGallery)
      .catch(() => setGallery([]));
  }, []);

  const categories = useMemo(() => {
    const extra = gallery.map((g) => g.category).filter((c) => !INSTALLATION_CATEGORIES.includes(c));
    return [...INSTALLATION_CATEGORIES, ...Array.from(new Set(extra))];
  }, [gallery]);

  const filtered = useMemo(
    () => (selectedCat === 'All' ? gallery : gallery.filter((g) => g.category === selectedCat)),
    [gallery, selectedCat]
  );

  const requestSetup = (item: InstallationItem) => {
    const capMap: Record<string, string> = {
      '8 Solar Panels': '8 Solar Panels (4.4 kW)',
      '12 Solar Panels': '12 Solar Panels (6.6 kW)',
      '16 Solar Panels': '16 Solar Panels (8.8 kW)',
      'Big Plant': 'Big Plant (25 kW - 100 kW+)',
      'Inverter Installation': 'Inverter Installation'
    };
    setCapacity(capMap[item.category] || item.category);
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const submitRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const phoneErr = validatePakPhone(phoneInput, true);
    if (phoneErr) {
      setReqError(phoneErr);
      return;
    }
    setSubmitting(true);
    setSubmitted('');
    setReqError('');
    const f = new FormData(formEl);
    try {
      const res = await api('/api/installations', {
        method: 'POST',
        body: JSON.stringify({
          name: f.get('name'),
          phone: phoneInput,
          address: f.get('address'),
          capacity,
          details: f.get('details')
        })
      });
      formEl.reset();
      setPhoneInput('');
      setSubmitted(
        `Your installation form was submitted successfully! (Request #INST-${res.id}) Our solar engineering team will contact you shortly.`
      );
    } catch (err: any) {
      setReqError(err.message || 'Could not submit your installation request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main>
      <div className="page-head">
        <div className="container">
          <span>Solar & Inverter Installation</span>
          <h1>Packages, Real Installations & Service Request</h1>
        </div>
      </div>

      <section className="section">
        <div className="container shop-layout">
          <aside className="category-sidebar">
            <div className="cat-side-header">
              <Zap size={16} />
              <strong>Installation Types</strong>
            </div>
            <div className="cat-side-list">
              <button
                type="button"
                className={`cat-side-btn ${selectedCat === 'All' ? 'active' : ''}`}
                onClick={() => setSelectedCat('All')}
              >
                <span className="cat-side-label">
                  <Grid2X2 size={16} />
                  <span>All Installations</span>
                </span>
                <span className="cat-count">{gallery.length}</span>
              </button>
              {categories.map((cat) => {
                const count = gallery.filter((g) => g.category === cat).length;
                return (
                  <button
                    type="button"
                    key={cat}
                    className={`cat-side-btn ${selectedCat === cat ? 'active' : ''}`}
                    onClick={() => setSelectedCat(cat)}
                  >
                    <span className="cat-side-label">
                      {cat.includes('Inverter') ? <Zap size={16} /> : <Sun size={16} />}
                      <span>{cat}</span>
                    </span>
                    <span className="cat-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="shop-main">
            <div className="install-intro">
              <div>
                <span className="eyebrow">Category-Wise Showcase</span>
                <h2>{selectedCat === 'All' ? 'Solar & Inverter Installations' : selectedCat}</h2>
                <p>
                  Browse our completed 8-panel, 12-panel, 16-panel, commercial Big Plant, and
                  hybrid Inverter installations. Click any photo to enlarge or request the same
                  setup.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                Book Site Survey <ArrowRight size={16} />
              </button>
            </div>

            <div className="install-grid">
              {filtered.map((item) => (
                <article className="install-card" key={item.id}>
                  <button
                    type="button"
                    className="install-media"
                    onClick={() => setLightbox(item)}
                    title="Click to enlarge"
                  >
                    <img src={item.image_url} alt={item.title} loading="lazy" />
                    <span className="install-cat-badge">{item.category}</span>
                    {item.capacity && <span className="install-cap-badge">{item.capacity}</span>}
                  </button>
                  <div className="install-body">
                    <h3>{item.title}</h3>
                    {item.location && (
                      <small className="install-loc">
                        <MapPin size={12} /> {item.location}
                      </small>
                    )}
                    <p>{item.description}</p>
                    <div className="install-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => requestSetup(item)}
                      >
                        Request This Setup
                      </button>
                      <a
                        className="btn btn-soft btn-sm"
                        href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${encodeURIComponent(
                          `Hello, I want details and pricing for "${item.title}" (${item.category}).`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Phone size={14} /> WhatsApp
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {filtered.length === 0 && (
              <div className="empty">No installation photos in this category yet.</div>
            )}
          </div>
        </div>
      </section>

      <section className="section section-alt" ref={formRef}>
        <div className="container split simple-page">
          <div>
            <span className="eyebrow">Book an Engineer</span>
            <h2>Request Solar or Inverter Installation</h2>
            <p>
              Tell us your required system size (8, 12, 16 panels, Big Plant, or Inverter setup) and
              our team will arrange a site survey and transparent quotation.
            </p>
            <div className="feature-list">
              <div>
                <span>8P</span>
                <p>
                  <strong>8 Solar Panels (~4.4 kW)</strong>
                  <small>Fans, lights, fridge, TV & 1 inverter AC</small>
                </p>
              </div>
              <div>
                <span>12P</span>
                <p>
                  <strong>12 Solar Panels (~6.6 kW)</strong>
                  <small>Family home with 2 inverter ACs & water pump</small>
                </p>
              </div>
              <div>
                <span>16P+</span>
                <p>
                  <strong>16 Solar Panels & Big Plants</strong>
                  <small>Large villas, offices, plazas & industrial factories</small>
                </p>
              </div>
            </div>
          </div>

          <form className="inquiry-form install-request-box" onSubmit={submitRequest}>
            <h3>Installation Request Form</h3>
            {submitted && (
              <div className="form-success" role="status">
                <CheckCircle2 size={18} /> <span>{submitted}</span>
              </div>
            )}
            {reqError && (
              <div className="form-error" role="alert">
                {reqError}
              </div>
            )}
            <div className="form-grid">
              <label>
                Your Name
                <input name="name" required placeholder="Full name" />
              </label>
              <label>
                Phone / WhatsApp
                <input
                  name="phone"
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(formatPakPhone(e.target.value))}
                  placeholder="03XXXXXXXXX or +923XXXXXXXXX"
                />
              </label>
              <label>
                City / Address
                <input name="address" required placeholder="House, street, city" />
              </label>
              <label>
                Installation Package
                <select value={capacity} onChange={(e) => setCapacity(e.target.value)}>
                  <option>8 Solar Panels (4.4 kW)</option>
                  <option>12 Solar Panels (6.6 kW)</option>
                  <option>16 Solar Panels (8.8 kW)</option>
                  <option>Big Plant (25 kW - 100 kW+)</option>
                  <option>Inverter Installation</option>
                  <option>Custom System</option>
                </select>
              </label>
              <label className="full-field">
                Load / Project Details
                <textarea
                  name="details"
                  placeholder="Number of ACs, roof type, or inverter/battery requirements..."
                />
              </label>
            </div>
            <button className="btn btn-primary btn-lg full" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Installation Request'}
            </button>
          </form>
        </div>
      </section>

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="lightbox-close" onClick={() => setLightbox(null)}>
              <X size={20} />
            </button>
            <img src={lightbox.image_url} alt={lightbox.title} />
            <div className="lightbox-info">
              <span className="eyebrow">
                {lightbox.category} {lightbox.capacity ? `· ${lightbox.capacity}` : ''}
              </span>
              <h3>{lightbox.title}</h3>
              <p>{lightbox.description}</p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function ProjectsPage({ settings }: { settings: SiteSettings }) {
  const [categories, setCategories] = useState<ProjectCategory[]>([]);
  const [projects, setProjects] = useState<CompletedProject[]>([]);
  const [selectedCat, setSelectedCat] = useState<'All' | number>('All');
  const [activeProject, setActiveProject] = useState<CompletedProject | null>(null);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);

  useEffect(() => {
    Promise.all([
      fetch('/api/project-categories').then((r) => r.json()),
      fetch('/api/projects').then((r) => r.json())
    ])
      .then(([cats, projs]) => {
        setCategories(cats || []);
        setProjects(projs || []);
      })
      .catch(() => {});
  }, []);

  const filtered = useMemo(
    () =>
      selectedCat === 'All'
        ? projects
        : projects.filter((p) => p.category_id === selectedCat),
    [projects, selectedCat]
  );

  const openProject = (proj: CompletedProject) => {
    setActiveMediaIdx(0);
    setActiveProject(proj);
  };

  const activeMediaList = useMemo(() => {
    if (!activeProject) return [];
    const list: Array<{ kind: 'image' | 'video'; url: string }> = [
      ...(activeProject.images || []).map((url) => ({ kind: 'image' as const, url })),
      ...(activeProject.videos || []).map((url) => ({ kind: 'video' as const, url }))
    ];
    if (!list.length) list.push({ kind: 'image', url: FALLBACK_IMG });
    return list;
  }, [activeProject]);

  const currentMedia = activeMediaList[activeMediaIdx] || activeMediaList[0];

  return (
    <main>
      <div className="page-head">
        <div className="container">
          <span>Completed Projects</span>
          <h1>Our Solar &amp; Inverter Work Portfolio</h1>
        </div>
      </div>

      <section className="section">
        <div className="container shop-layout">
          <aside className="category-sidebar">
            <div className="cat-side-header">
              <Briefcase size={16} />
              <strong>Project Categories</strong>
            </div>
            <div className="cat-side-list">
              <button
                type="button"
                className={`cat-side-btn ${selectedCat === 'All' ? 'active' : ''}`}
                onClick={() => setSelectedCat('All')}
              >
                <span className="cat-side-label">
                  <Grid2X2 size={16} />
                  <span>All Projects</span>
                </span>
                <span className="cat-count">{projects.length}</span>
              </button>
              {categories.map((cat) => {
                const count = projects.filter((p) => p.category_id === cat.id).length;
                return (
                  <button
                    type="button"
                    key={cat.id}
                    className={`cat-side-btn ${selectedCat === cat.id ? 'active' : ''}`}
                    onClick={() => setSelectedCat(cat.id)}
                  >
                    <span className="cat-side-label">
                      <Layers size={16} />
                      <span>{cat.name}</span>
                    </span>
                    <span className="cat-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="shop-main">
            <div className="install-intro">
              <div>
                <span className="eyebrow">Work Done by Salman Solar</span>
                <h2>
                  {selectedCat === 'All'
                    ? 'All Completed Projects'
                    : categories.find((c) => c.id === selectedCat)?.name || 'Projects'}
                </h2>
                <p>
                  View real photos and short demo videos of our completed solar and inverter
                  projects. Click any project to inspect pictures and watch the work video.
                </p>
              </div>
              <Link className="btn btn-primary" to="/services">
                Request Installation <ArrowRight size={16} />
              </Link>
            </div>

            <div className="install-grid">
              {filtered.map((proj) => {
                const hasVideo = (proj.videos || []).length > 0;
                const extraPics = Math.max(0, (proj.images || []).length - 1);
                return (
                  <article className="install-card" key={proj.id}>
                    <button
                      type="button"
                      className="install-media"
                      onClick={() => openProject(proj)}
                      title="View pictures & short video"
                    >
                      <img
                        src={proj.images?.[0] || FALLBACK_IMG}
                        alt={proj.title}
                        loading="lazy"
                      />
                      <span className="install-cat-badge">
                        {proj.category || 'Completed Project'}
                      </span>
                      {proj.capacity && (
                        <span className="install-cap-badge">{proj.capacity}</span>
                      )}
                      {hasVideo && (
                        <span className="video-tag">
                          <Play size={11} /> Video
                        </span>
                      )}
                      {extraPics > 0 && (
                        <span className="proj-pic-count">+{extraPics} photos</span>
                      )}
                    </button>
                    <div className="install-body">
                      <h3>{proj.title}</h3>
                      <div className="proj-meta-row">
                        {proj.location && (
                          <small className="install-loc">
                            <MapPin size={12} /> {proj.location}
                          </small>
                        )}
                        {proj.completion_date && (
                          <small className="install-loc">
                            <Calendar size={12} /> {proj.completion_date}
                          </small>
                        )}
                      </div>
                      <p>{proj.description}</p>
                      <div className="install-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openProject(proj)}
                        >
                          {hasVideo ? 'View Photos & Video' : 'View Work Photos'}
                        </button>
                        <a
                          className="btn btn-soft btn-sm"
                          href={`https://wa.me/${cleanWhatsapp(settings.whatsapp || settings.phone)}?text=${encodeURIComponent(
                            `Hello, I saw your completed project "${proj.title}" and want a quote for a similar system.`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Phone size={14} /> WhatsApp
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            {filtered.length === 0 && (
              <div className="empty">No completed projects in this category yet.</div>
            )}
          </div>
        </div>
      </section>

      {activeProject && currentMedia && (
        <div className="lightbox" onClick={() => setActiveProject(null)}>
          <div className="lightbox-card proj-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setActiveProject(null)}
            >
              <X size={20} />
            </button>
            <div className="proj-modal-stage">
              {currentMedia.kind === 'video' ? (
                <video
                  key={currentMedia.url}
                  src={currentMedia.url}
                  controls
                  playsInline
                  autoPlay
                />
              ) : (
                <img src={currentMedia.url} alt={activeProject.title} />
              )}
            </div>
            {activeMediaList.length > 1 && (
              <div className="gallery-thumbs proj-modal-thumbs">
                {activeMediaList.map((m, idx) => (
                  <button
                    type="button"
                    key={`${m.url}-${idx}`}
                    className={`thumb-btn ${idx === activeMediaIdx ? 'active' : ''}`}
                    onClick={() => setActiveMediaIdx(idx)}
                  >
                    {m.kind === 'video' ? (
                      <span className="thumb-video">
                        <Play size={18} />
                        <small>Video</small>
                      </span>
                    ) : (
                      <img src={m.url} alt={`${activeProject.title} ${idx + 1}`} />
                    )}
                  </button>
                ))}
              </div>
            )}
            <div className="lightbox-info">
              <span className="eyebrow">
                {activeProject.category || 'Project'}{' '}
                {activeProject.capacity ? `· ${activeProject.capacity}` : ''}
              </span>
              <h3>{activeProject.title}</h3>
              <p>{activeProject.description}</p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Cart({ cart, setCart }: { cart: CartItem[]; setCart: (c: CartItem[]) => void }) {
  const navigate = useNavigate();
  const subtotal = cart.reduce((s, i) => s + (i.discount_price || i.selling_price) * i.quantity, 0);
  const update = (id: number, q: number) =>
    setCart(q < 1 ? cart.filter((i) => i.id !== id) : cart.map((i) => (i.id === id ? { ...i, quantity: q } : i)));
  if (!cart.length) {
    return (
      <main>
        <div className="container empty cart-empty">
          <ShoppingCart />
          <h1>Your cart is empty</h1>
          <Link className="btn btn-primary" to="/products">
            Browse products
          </Link>
        </div>
      </main>
    );
  }
  return (
    <main>
      <div className="page-head">
        <div className="container">
          <span>Checkout</span>
          <h1>Shopping Cart</h1>
        </div>
      </div>
      <section className="section">
        <div className="container cart-layout">
          <div className="cart-table">
            {cart.map((i) => (
              <div className="cart-row" key={i.id}>
                <img src={i.images?.[0] || FALLBACK_IMG} alt={i.name} />
                <div>
                  <strong>{i.name}</strong>
                  <small>{i.category}</small>
                  <b>{money(i.discount_price || i.selling_price)}</b>
                </div>
                <div className="qty">
                  <button onClick={() => update(i.id, i.quantity - 1)}>
                    <Minus />
                  </button>
                  <span>{i.quantity}</span>
                  <button onClick={() => update(i.id, i.quantity + 1)}>
                    <Plus />
                  </button>
                </div>
                <button className="remove" onClick={() => update(i.id, 0)}>
                  <X />
                </button>
              </div>
            ))}
          </div>
          <aside className="summary">
            <h2>Order Summary</h2>
            <div>
              <span>Subtotal</span>
              <strong>{money(subtotal)}</strong>
            </div>
            <div>
              <span>Delivery</span>
              <strong>Calculated at checkout</strong>
            </div>
            <div className="summary-total">
              <span>Total</span>
              <strong>{money(subtotal)}</strong>
            </div>
            <button className="btn btn-primary btn-lg full" onClick={() => navigate('/checkout')}>
              Proceed to Checkout
            </button>
          </aside>
        </div>
      </section>
    </main>
  );
}

function Checkout({
  cart,
  setCart,
  settings
}: {
  cart: CartItem[];
  setCart: (c: CartItem[]) => void;
  settings: SiteSettings;
}) {
  const [done, setDone] = useState<any>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const deliveryFee = Number(settings.delivery || 500);
  const subtotal = cart.reduce((s, i) => s + (i.discount_price || i.selling_price) * i.quantity, 0);
  const submit = async (e: any) => {
    e.preventDefault();
    const phoneErr = validatePakPhone(phoneInput, true);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    setLoading(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      const result = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: f.get('name'),
          phone: phoneInput,
          email: f.get('email'),
          address: f.get('address'),
          payment_method: f.get('payment'),
          delivery: deliveryFee,
          items: cart.map((i) => ({
            product_id: i.id,
            name: i.name,
            quantity: i.quantity,
            price: i.discount_price || i.selling_price
          }))
        })
      });
      setDone(result);
      setCart([]);
    } catch (x: any) {
      setError(x.message);
    } finally {
      setLoading(false);
    }
  };
  if (done) {
    const now = new Date();
    return (
      <main>
        <div className="container empty order-success">
          <ShieldCheck />
          <h1>Order Placed Successfully!</h1>
          <p>
            Thank you for shopping with <strong>{settings.company_name || 'Salman Solar & Electronics'}</strong>.
            Your order <strong>{done.orderNumber}</strong> for <strong>{money(done.total)}</strong> has
            been received and our team will contact you shortly.
          </p>
          <div className="order-transcript">
            <div><span>Order Number</span><strong>{done.orderNumber}</strong></div>
            <div><span>Date &amp; Time</span><strong>{now.toLocaleDateString()} · {now.toLocaleTimeString()}</strong></div>
            <div><span>Total Bill</span><strong>{money(done.total)}</strong></div>
            <div><span>Shop Phone</span><strong>{settings.phone || '03052617230'}</strong></div>
            <div><span>Shop Email</span><strong>{settings.email || 'salmansolarandelectronics@gmail.com'}</strong></div>
          </div>
          <Link className="btn btn-primary" to="/" style={{ marginTop: 18 }}>
            Back to Home
          </Link>
        </div>
      </main>
    );
  }
  return (
    <main>
      <div className="page-head">
        <div className="container">
          <span>Secure Checkout</span>
          <h1>Delivery Information</h1>
        </div>
      </div>
      <section className="section">
        <div className="container checkout-layout">
          <form className="checkout-form" onSubmit={submit}>
            <h2>Customer details</h2>
            <div className="form-grid">
              <label>
                Full name
                <input name="name" required />
              </label>
              <label>
                Phone number
                <input
                  name="phone"
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(formatPakPhone(e.target.value))}
                  placeholder="03XXXXXXXXX or +923XXXXXXXXX"
                />
              </label>
              <label>
                Email (optional)
                <input name="email" type="email" />
              </label>
              <label>
                Payment method
                <select name="payment">
                  <option>Cash on Delivery</option>
                  <option>Bank Transfer</option>
                  <option>Online Payment</option>
                </select>
              </label>
              <label className="full-field">
                Delivery address
                <textarea name="address" required />
              </label>
            </div>
            {error && <div className="form-error">{error}</div>}
            <button className="btn btn-primary btn-lg full" disabled={!cart.length || loading}>
              {loading ? 'Submitting...' : 'Place Order'}
            </button>
          </form>
          <aside className="summary">
            <h2>Payment Summary</h2>
            {cart.map((i) => (
              <div key={i.id}>
                <span>
                  {i.name} × {i.quantity}
                </span>
                <strong>{money((i.discount_price || i.selling_price) * i.quantity)}</strong>
              </div>
            ))}
            <div>
              <span>Delivery</span>
              <strong>{money(deliveryFee)}</strong>
            </div>
            <div className="summary-total">
              <span>Total</span>
              <strong>{money(subtotal + deliveryFee)}</strong>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

function SimplePage({ kind, settings }: { kind: string; settings?: SiteSettings }) {
  const content: any = {
    about: [
      'About Salman',
      'Built on trust, engineering and dependable service',
      'We provide complete solar and electronics solutions, from product selection and system design to installation, maintenance and after-sales support.'
    ],
    projects: [
      'Completed Projects',
      'Solar installations built for real performance',
      'Residential, commercial and industrial solar systems delivered with carefully selected equipment and complete testing.'
    ],
    contact: [
      'Contact Us',
      'Speak with our solar experts',
      'Visit our showroom or send a message to discuss products, pricing and installation requirements.'
    ]
  };
  const [title, sub, copy] = content[kind];
  const [phoneInput, setPhoneInput] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e: any) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const phoneErr = validatePakPhone(phoneInput, true);
    if (phoneErr) {
      setErr(phoneErr);
      return;
    }
    setErr('');
    setMsg('');
    const f = new FormData(formEl);
    await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customer_name: f.get('name'),
        phone: phoneInput,
        address: f.get('address'),
        notes: f.get('details'),
        items: []
      })
    });
    formEl.reset();
    setPhoneInput('');
    setMsg('Your inquiry has been submitted successfully! We will contact you shortly.');
  };
  return (
    <main>
      <div className="page-head">
        <div className="container">
          <span>{title}</span>
          <h1>{sub}</h1>
        </div>
      </div>
      <section className="section">
        <div className="container split simple-page">
          <div>
            <h2>{title}</h2>
            <p>{copy}</p>
            {kind === 'contact' && (
              <div
                style={{
                  display: 'flex',
                  gap: 12,
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  padding: '16px 18px',
                  borderRadius: 10,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  marginBottom: 20
                }}
              >
                <div style={{ flex: '1 1 220px' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                    Direct Call &amp; WhatsApp
                  </div>
                  <strong style={{ fontSize: 20, color: '#0f172a' }}>
                    {settings?.phone || '03052617230'}
                  </strong>
                  <div style={{ fontSize: 13, color: '#475569', marginTop: 2 }}>
                    {settings?.address || 'Pashat Bazar, Tehsile Salarazi, Distric Bajaur'} ·{' '}
                    {settings?.email || 'salmansolarandelectronics@gmail.com'}
                  </div>
                </div>
                <a className="btn btn-primary" href={`tel:${cleanTel(settings?.phone)}`}>
                  <Phone size={16} /> Call Now
                </a>
                <a
                  className="btn btn-whatsapp"
                  href={`https://wa.me/${cleanWhatsapp(settings?.whatsapp || settings?.phone)}?text=${encodeURIComponent(
                    'Hello, I am contacting you from your website regarding solar and electronics products.'
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Phone size={16} /> WhatsApp Chat
                </a>
              </div>
            )}
            {kind === 'about' && (
              <div className="stats">
                <div>
                  <strong>8+</strong>
                  <span>Service Areas</span>
                </div>
                <div>
                  <strong>500+</strong>
                  <span>Systems Delivered</span>
                </div>
                <div>
                  <strong>5★</strong>
                  <span>Customer Care</span>
                </div>
              </div>
            )}
            <form className="inquiry-form" onSubmit={submit}>
              <h3>{kind === 'contact' ? 'Send a message' : 'Quick inquiry'}</h3>
              {msg && <div className="form-success"><CheckCircle2 size={16} /> <span>{msg}</span></div>}
              {err && <div className="form-error">{err}</div>}
              <div className="form-grid">
                <label>
                  Name
                  <input name="name" required />
                </label>
                <label>
                  Phone
                  <input
                    name="phone"
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(formatPakPhone(e.target.value))}
                    placeholder="03XXXXXXXXX or +923XXXXXXXXX"
                  />
                </label>
                {kind === 'contact' && (
                  <label>
                    Email
                    <input name="email" type="email" />
                  </label>
                )}
                <label className="full-field">
                  Details
                  <textarea name="details" />
                </label>
              </div>
              <button className="btn btn-primary">Submit Request</button>
            </form>
          </div>
          {kind === 'projects' ? (
            <div className="project-grid">
              <img
                src="https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?auto=format&fit=crop&w=700&q=85"
                alt="Completed solar project"
              />
              <img
                src="https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?auto=format&fit=crop&w=700&q=85"
                alt="Commercial solar installation"
              />
            </div>
          ) : (
            <img
              className="split-image"
              src="https://images.unsplash.com/photo-1497440001374-f26997328c1b?auto=format&fit=crop&w=900&q=85"
              alt={title}
            />
          )}
        </div>
      </section>
    </main>
  );
}

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="password-field">
      <input
        {...props}
        type={show ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setShow((prev) => !prev)}
        aria-label={show ? 'Hide password' : 'Show password'}
        title={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

function AdminLogin({ settings }: { settings: SiteSettings }) {
  const nav = useNavigate();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') || '').trim().toLowerCase();
    const password = String(f.get('password') || '');
    try {
      const r = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      if (!r?.token) {
        throw new Error('Server did not return a login session token. Please try again.');
      }
      safeStorageSet('admin_token', r.token);
      if (r.refresh_token) {
        safeStorageSet('admin_refresh_token', r.refresh_token);
      }
      if (r.user) {
        safeStorageSet('admin_user', JSON.stringify(r.user));
      }
      nav('/admin.xyz', { replace: true });
    } catch (x: any) {
      setError(x?.message || 'Unable to sign in. Check the server and try again.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="brand login-brand">
          <BrandLogo settings={settings} subtitleOverride="Administration" />
        </div>
        <h1>Staff & Admin Login</h1>
        <p>Sign in as Admin or Editor to manage the store.</p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            defaultValue=""
            placeholder="Enter admin or editor email"
            required
          />
        </label>
        <label>
          Password
          <PasswordInput
            name="password"
            autoComplete="current-password"
            defaultValue=""
            placeholder="Enter password"
            required
          />
        </label>
        <button className="btn btn-primary btn-lg full" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
        <Link to="/">← Back to website</Link>
      </form>
    </main>
  );
}

type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  role_id?: number;
  active?: number;
};

const EDITOR_ALLOWED_TABS = new Set(['Products', 'Projects', 'Installations', 'Account']);

type AdminNotify = (
  text: string,
  opts?: { returnToMain?: boolean; delayMs?: number }
) => void;

function Admin({
  settings,
  onDataChange
}: {
  settings: SiteSettings;
  onDataChange: () => void;
}) {
  const nav = useNavigate();
  const [tab, setTab] = useState('Products');
  const [returnTab, setReturnTab] = useState('Products');
  const [adminNotice, setAdminNotice] = useState<{ id: number; text: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const returnTimerRef = useRef<number | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const saved = safeStorageGet('admin_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [adminLoadError, setAdminLoadError] = useState('');
  const [data, setData] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [period, setPeriod] = useState('monthly');
  const [menu, setMenu] = useState(false);

  const isAdmin = currentUser?.role === 'Super Admin';

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (returnTimerRef.current) window.clearTimeout(returnTimerRef.current);
    };
  }, []);

  const switchTab = useCallback(
    (nextTab: string) => {
      if (returnTimerRef.current) {
        window.clearTimeout(returnTimerRef.current);
        returnTimerRef.current = null;
      }
      if (nextTab !== tab && tab !== 'Settings' && tab !== 'Account') {
        setReturnTab(tab);
      }
      setTab(nextTab);
      setMenu(false);
    },
    [tab]
  );

  const resolveReturnTab = useCallback(() => {
    if (isAdmin) {
      return returnTab && returnTab !== 'Settings' && returnTab !== 'Account'
        ? returnTab
        : 'Overview';
    }
    return EDITOR_ALLOWED_TABS.has(returnTab) && returnTab !== 'Account' ? returnTab : 'Products';
  }, [isAdmin, returnTab]);

  const notifyAdmin: AdminNotify = useCallback(
    (text, opts) => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (returnTimerRef.current) window.clearTimeout(returnTimerRef.current);
      setAdminNotice({ id: Date.now(), text });
      noticeTimerRef.current = window.setTimeout(() => {
        setAdminNotice(null);
      }, 4500);
      if (opts?.returnToMain) {
        const target = resolveReturnTab();
        returnTimerRef.current = window.setTimeout(() => {
          setTab(target);
          returnTimerRef.current = null;
        }, opts.delayMs ?? 900);
      }
    },
    [resolveReturnTab]
  );

  const loadAdminCatalog = useCallback(async () => {
    setAdminLoadError('');
    const me = await api('/api/auth/me');
    setCurrentUser(me);
    safeStorageSet('admin_user', JSON.stringify(me));
    try {
      if (me?.role === 'Super Admin') {
        const [d, p, c] = await Promise.all([
          api(`/api/admin/dashboard?period=${period}`),
          api('/api/admin/products'),
          api('/api/admin/categories')
        ]);
        setData(d);
        setProducts(p);
        setCategories(c);
      } else {
        const [p, c] = await Promise.all([api('/api/admin/products'), api('/api/admin/categories')]);
        setData(null);
        setProducts(p);
        setCategories(c);
      }
    } catch (err: any) {
      setAdminLoadError(err?.message || 'Unable to load some admin data. Tap Retry.');
    }
  }, [period]);

  useEffect(() => {
    if (!safeStorageGet('admin_token')) {
      nav('/admin.xyz/login', { replace: true });
      return;
    }
    loadAdminCatalog().catch((err: any) => {
      const msg = String(err?.message || '').toLowerCase();
      if (
        msg.includes('authentication') ||
        msg.includes('expired') ||
        msg.includes('invalid') ||
        msg.includes('inactive') ||
        msg.includes('unauthorized')
      ) {
        clearAdminSession();
        nav('/admin.xyz/login', { replace: true });
      } else {
        setAdminLoadError(err?.message || 'Unable to connect to the server. Tap Retry.');
      }
    });
  }, [nav, loadAdminCatalog]);

  useEffect(() => {
    if (currentUser && currentUser.role !== 'Super Admin' && !EDITOR_ALLOWED_TABS.has(tab)) {
      setTab('Products');
    }
  }, [currentUser, tab]);

  const refreshAll = async () => {
    await loadAdminCatalog();
    onDataChange();
  };

  const logout = async () => {
    const token = safeStorageGet('admin_token');
    clearAdminSession();
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => {});
    }
    nav('/admin.xyz/login', { replace: true });
  };

  const allNavItems = [
    ['Overview', BarChart3],
    ['Products', Package],
    ['Projects', Briefcase],
    ['Installations', Zap],
    ['POS', CreditCard],
    ['Sales', FileSpreadsheet],
    ['Payments', Wallet],
    ['Inventory', Box],
    ['Orders', ReceiptText],
    ['Customers', Users],
    ['Suppliers', Truck],
    ['Expenses', BarChart3],
    ['QR Code', QrCode],
    ['Settings', Settings],
    ['Backup', Database],
    ['Account', ShieldCheck]
  ];

  const navItems = currentUser
    ? isAdmin
      ? allNavItems
      : allNavItems.filter(([name]) => EDITOR_ALLOWED_TABS.has(String(name)))
    : allNavItems.filter(([name]) => EDITOR_ALLOWED_TABS.has(String(name)));

  return (
    <div className="admin-shell">
      {menu && (
        <div
          className="admin-sidebar-backdrop no-print"
          onClick={() => setMenu(false)}
          aria-hidden="true"
        />
      )}
      <aside className={`admin-sidebar no-print ${menu ? 'open' : ''}`}>
        <div className="admin-sidebar-head">
          <div className="brand admin-brand">
            <BrandLogo settings={settings} subtitleOverride="Management" />
          </div>
          <button
            type="button"
            className="admin-sidebar-close"
            onClick={() => setMenu(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>
        <nav>
          {navItems.map(([name, Icon]: any) => (
            <button
              className={tab === name ? 'active' : ''}
              onClick={() => switchTab(name)}
              key={name}
            >
              <Icon /> {name}
            </button>
          ))}
        </nav>
        <button className="logout" onClick={logout}>
          Sign Out
        </button>
      </aside>
      <main className="admin-main">
        {adminNotice && (
          <div className="admin-toast no-print" role="status" aria-live="polite" key={adminNotice.id}>
            <CheckCircle2 size={18} />
            <span className="admin-toast-text">{adminNotice.text}</span>
            <button
              type="button"
              className="admin-toast-close"
              onClick={() => setAdminNotice(null)}
              aria-label="Dismiss message"
            >
              <X size={15} />
            </button>
          </div>
        )}
        <header className="admin-top no-print">
          <button className="menu-btn" onClick={() => setMenu(!menu)}>
            <Menu />
          </button>
          <div>
            <small>
              {currentUser ? `${currentUser.name} (${currentUser.role || 'Staff'})` : 'Loading...'}
            </small>
            <strong>{tab}</strong>
          </div>
          <div className="admin-top-actions">
            <button className="btn btn-soft btn-sm" onClick={() => switchTab('Account')}>
              <ShieldCheck size={15} /> Account
            </button>
            {isAdmin && (
              <>
                <button className="btn btn-soft btn-sm" onClick={() => switchTab('Settings')}>
                  <Settings size={15} /> Settings
                </button>
                <button className="btn btn-soft btn-sm" onClick={() => switchTab('QR Code')}>
                  <QrCode size={15} /> Print QR
                </button>
              </>
            )}
            <Link className="btn btn-soft btn-sm" to="/">
              View Website
            </Link>
          </div>
        </header>
        {adminLoadError && (
          <div className="admin-content" style={{ paddingBottom: 0 }}>
            <div className="form-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span>{adminLoadError}</span>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => loadAdminCatalog().catch(() => {})}>
                Retry
              </button>
            </div>
          </div>
        )}
        {isAdmin && tab === 'Overview' && data && (
          <Overview
            data={data}
            period={period}
            setPeriod={setPeriod}
            settings={settings}
            onCleaned={refreshAll}
            onNotify={notifyAdmin}
          />
        )}
        {tab === 'Products' && (
          <AdminProducts
            products={products}
            categories={categories}
            refresh={refreshAll}
            onNotify={notifyAdmin}
          />
        )}
        {tab === 'Projects' && <AdminProjects onNotify={notifyAdmin} />}
        {tab === 'Installations' && <AdminInstallations onNotify={notifyAdmin} />}
        {isAdmin && tab === 'QR Code' && <AdminQR settings={settings} />}
        {isAdmin && tab === 'POS' && (
          <AdminPOS
            products={products}
            categories={categories}
            settings={settings}
            refresh={refreshAll}
          />
        )}
        {isAdmin && tab === 'Sales' && (
          <AdminSales
            products={products}
            settings={settings}
            refresh={refreshAll}
            onNotify={notifyAdmin}
          />
        )}
        {isAdmin && tab === 'Payments' && (
          <AdminPayments onNotify={notifyAdmin} />
        )}
        {isAdmin && tab === 'Inventory' && (
          <AdminInventory categories={categories} refreshCatalog={refreshAll} onNotify={notifyAdmin} />
        )}
        {isAdmin && tab === 'Orders' && <AdminOrders onNotify={notifyAdmin} />}
        {isAdmin && tab === 'Customers' && <AdminCustomers />}
        {isAdmin && tab === 'Expenses' && <AdminExpenses onNotify={notifyAdmin} />}
        {isAdmin && tab === 'Settings' && (
          <AdminSettings
            onSaved={onDataChange}
            onOpenQR={() => switchTab('QR Code')}
            onOpenBackup={() => switchTab('Backup')}
            onBack={() => switchTab(resolveReturnTab())}
            onNotify={notifyAdmin}
          />
        )}
        {isAdmin && tab === 'Backup' && (
          <AdminBackup onRestored={refreshAll} onNotify={notifyAdmin} />
        )}
        {isAdmin && tab === 'Suppliers' && (
          <AdminSuppliers products={products} refreshCatalog={refreshAll} onNotify={notifyAdmin} />
        )}
        {tab === 'Account' && currentUser && (
          <AdminAccount
            currentUser={currentUser}
            onUserUpdated={(updated) => setCurrentUser(updated)}
            onBack={() => switchTab(resolveReturnTab())}
            onNotify={notifyAdmin}
          />
        )}
      </main>
    </div>
  );
}

function StatCards({ data }: { data: any }) {
  const tm = data.thisMonth || {};
  const stats = [
    ['Total Revenue', money(data.revenue), BarChart3],
    ['Net Profit', money(data.netProfit), TrendingUp],
    [`This Month (${tm.month || ''}) Rev`, money(tm.revenue), ReceiptText],
    [`This Month Net Profit`, money(tm.netProfit), TrendingUp],
    ['Expenses', money(data.expenses), CreditCard],
    ['Pending Orders', data.pendingOrders, Truck],
    ['Installation Requests', data.totalInstallations ?? 0, Zap],
    ['Available Stock', data.stock, Box]
  ];
  return (
    <div className="stat-grid">
      {stats.map(([label, value, Icon]: any) => (
        <div className="stat" key={label}>
          <span>
            <Icon />
          </span>
          <div>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        </div>
      ))}
    </div>
  );
}

function Overview({
  data,
  period,
  setPeriod,
  settings,
  onCleaned,
  onNotify
}: {
  data: any;
  period: string;
  setPeriod: (p: string) => void;
  settings: SiteSettings;
  onCleaned: () => Promise<void>;
  onNotify?: AdminNotify;
}) {
  const [savedReports, setSavedReports] = useState<any[]>([]);
  const [reportMsg, setReportMsg] = useState('');
  const [reportErr, setReportErr] = useState('');
  const [savingReport, setSavingReport] = useState(false);
  const [stockValuation, setStockValuation] = useState<any>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [showItemValuation, setShowItemValuation] = useState(false);

  const [showCleanBox, setShowCleanBox] = useState(false);
  const [cleanOpts, setCleanOpts] = useState({
    clearOrders: true,
    clearSales: true,
    clearExpenses: true,
    clearReports: true,
    clearInstallations: false
  });
  const [cleaning, setCleaning] = useState(false);

  const loadReports = useCallback(() => {
    api('/api/admin/reports/monthly').then(setSavedReports).catch(() => {});
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleCleanOverview = async () => {
    if (
      !confirm(
        'Are you sure you want to clean the selected Overview records? Available Stock, Stock Purchase Amount, Products, Categories, Customers, Projects & Settings will NOT be deleted.'
      )
    ) {
      return;
    }
    setCleaning(true);
    setReportMsg('');
    setReportErr('');
    try {
      const res = await api('/api/admin/dashboard/clean', {
        method: 'POST',
        body: JSON.stringify(cleanOpts)
      });
      await onCleaned();
      loadReports();
      if (stockValuation) {
        await calculateStockValuation();
      }
      setShowCleanBox(false);
      setReportMsg(res.message || 'Overview records cleaned successfully! Stock amount preserved.');
      onNotify?.('Done! Overview records cleaned.');
    } catch (err: any) {
      setReportErr(err.message || 'Could not clean overview records');
    } finally {
      setCleaning(false);
    }
  };

  const deleteSavedReport = async (id: number) => {
    if (!confirm('Delete this saved monthly report?')) return;
    await api(`/api/admin/reports/monthly/${id}`, { method: 'DELETE' });
    loadReports();
    onNotify?.('Done! Monthly report deleted.');
  };

  const calculateStockValuation = async () => {
    setCalcLoading(true);
    try {
      const res = await api('/api/admin/dashboard/stock-value');
      setStockValuation(res);
    } finally {
      setCalcLoading(false);
    }
  };

  const downloadValuationExcel = () => {
    if (!stockValuation) return;
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      [settings.company_name || 'Salman Solar & Electronics', 'Shop Stock Purchase Valuation'].map(esc).join(','),
      ['Calculated At', new Date(stockValuation.calculatedAt).toLocaleString()].map(esc).join(','),
      ['Total Products', stockValuation.totalProducts].map(esc).join(','),
      ['Total Units in Stock', stockValuation.totalUnits].map(esc).join(','),
      ['Total Stock Purchase Value (Rs)', stockValuation.totalPurchaseValue].map(esc).join(','),
      [],
      ['Category', 'Products', 'Units in Stock', 'Purchase Value (Rs)'].map(esc).join(','),
      ...(stockValuation.byCategory || []).map((c: any) =>
        [c.category, c.productCount, c.units, c.purchaseValue].map(esc).join(',')
      ),
      [],
      ['Product', 'Category', 'SKU', 'Stock', 'Unit Purchase Price (Rs)', 'Total Purchase Amount (Rs)'].map(esc).join(','),
      ...(stockValuation.items || []).map((i: any) =>
        [i.name, i.category, i.sku || '-', i.stock, i.purchase_price, i.purchase_total].map(esc).join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salman-stock-purchase-value-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const saveMonthlyReport = async () => {
    setSavingReport(true);
    setReportMsg('');
    try {
      const tm = data.thisMonth || {};
      const res = await api('/api/admin/reports/monthly', {
        method: 'POST',
        body: JSON.stringify({
          month_key: tm.month || data.currentMonth,
          total_revenue: tm.revenue || 0,
          gross_profit: tm.grossProfit || 0,
          expenses: tm.expenses || 0,
          net_profit: tm.netProfit || 0,
          orders_count: tm.ordersCount || 0,
          pos_sales_count: tm.posSalesCount || 0,
          notes: `Saved from Overview (${period} view)`
        })
      });
      setReportMsg(res.message || 'Monthly report saved!');
      onNotify?.('Done! Monthly report saved.');
      loadReports();
    } finally {
      setSavingReport(false);
    }
  };

  const downloadExcelSheet = () => {
    const csvEscape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const tm = data.thisMonth || {};
    const lines: string[] = [
      [settings.company_name || 'Salman Solar & Electronics', 'Monthly Profit & Revenue Report'].map(csvEscape).join(','),
      ['Generated At', new Date().toLocaleString()].map(csvEscape).join(','),
      [],
      ['Current Month Summary', tm.month || data.currentMonth].map(csvEscape).join(','),
      ['Metric', 'Amount / Count'].map(csvEscape).join(','),
      ['Monthly Revenue (Orders + POS)', tm.revenue || 0].map(csvEscape).join(','),
      ['Monthly Gross Profit', tm.grossProfit || 0].map(csvEscape).join(','),
      ['Monthly Expenses', tm.expenses || 0].map(csvEscape).join(','),
      ['Monthly Net Profit', tm.netProfit || 0].map(csvEscape).join(','),
      ['Completed Website Orders', tm.ordersCount || 0].map(csvEscape).join(','),
      ['POS Counter Sales', tm.posSalesCount || 0].map(csvEscape).join(','),
      [],
      ['Monthly Sales & Profit Breakdown'].map(csvEscape).join(','),
      ['Month', 'Total Sales (Rs)', 'Gross Profit (Rs)', 'Expenses (Rs)', 'Net Profit (Rs)'].map(csvEscape).join(','),
      ...(data.chart || []).map((row: any) =>
        [row.label, row.sales, row.grossProfit, row.expenses, row.profit].map(csvEscape).join(',')
      ),
      [],
      ['Recent Orders'].map(csvEscape).join(','),
      ['Order #', 'Customer', 'Source', 'Total (Rs)', 'Status'].map(csvEscape).join(','),
      ...(data.recentOrders || []).map((o: any) =>
        [o.order_number, o.customer_name || 'Guest', o.source, o.total, o.status].map(csvEscape).join(',')
      )
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salman-profit-report-${tm.month || 'monthly'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setReportMsg('Excel report (.csv) downloaded successfully! Open it directly in Microsoft Excel.');
  };

  return (
    <div className="admin-content">
      <div className="admin-heading no-print">
        <div>
          <h1>Business Overview &amp; Monthly Profit</h1>
          <p>Automatic monthly revenue, gross profit, expenses, and net profit tracking</p>
        </div>
        <div className="admin-head-actions">
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
          <button
            type="button"
            className="btn btn-soft"
            disabled={savingReport}
            onClick={saveMonthlyReport}
          >
            <Database size={15} /> {savingReport ? 'Saving...' : 'Save Monthly Report'}
          </button>
          <button type="button" className="btn btn-primary" onClick={downloadExcelSheet}>
            <FileSpreadsheet size={15} /> Download Excel
          </button>
          <button type="button" className="btn btn-soft" onClick={() => window.print()}>
            <Printer size={15} /> Print
          </button>
          <button
            type="button"
            className="btn btn-soft"
            style={{ color: '#b83232' }}
            onClick={() => {
              setReportErr('');
              setShowCleanBox((v) => !v);
            }}
          >
            <Trash2 size={15} /> Clean Records
          </button>
        </div>
      </div>

      {reportMsg && (
        <div className="form-success no-print">
          <CheckCircle2 size={16} /> <span>{reportMsg}</span>
        </div>
      )}
      {reportErr && <div className="form-error no-print">{reportErr}</div>}

      {showCleanBox && (
        <div className="panel admin-form no-print" style={{ borderColor: '#f3caca' }}>
          <div className="admin-form-head">
            <h3>Clean Overview Records (Reset Test / Old Data)</h3>
            <button type="button" className="icon-mini" onClick={() => setShowCleanBox(false)}>
              <X size={16} />
            </button>
          </div>
          <p className="qr-hint" style={{ marginTop: 0 }}>
            Choose which Overview records to clear. Your{' '}
            <strong>
              Available Stock, Stock Purchase Amount, Products, Categories, Customers, Suppliers,
              Projects, Logo &amp; Settings
            </strong>{' '}
            will remain 100% safe and untouched.
          </p>
          <div className="checkbox-row" style={{ marginTop: 12 }}>
            <label className="check-label">
              <input
                type="checkbox"
                checked={cleanOpts.clearOrders}
                onChange={(e) => setCleanOpts((p) => ({ ...p, clearOrders: e.target.checked }))}
              />
              Website Orders
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={cleanOpts.clearSales}
                onChange={(e) => setCleanOpts((p) => ({ ...p, clearSales: e.target.checked }))}
              />
              POS Counter Sales
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={cleanOpts.clearExpenses}
                onChange={(e) => setCleanOpts((p) => ({ ...p, clearExpenses: e.target.checked }))}
              />
              Expenses
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={cleanOpts.clearReports}
                onChange={(e) => setCleanOpts((p) => ({ ...p, clearReports: e.target.checked }))}
              />
              Stored Monthly Reports
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={cleanOpts.clearInstallations}
                onChange={(e) =>
                  setCleanOpts((p) => ({ ...p, clearInstallations: e.target.checked }))
                }
              />
              Installation Requests
            </label>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-soft" onClick={() => setShowCleanBox(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#b83232' }}
              disabled={cleaning}
              onClick={handleCleanOverview}
            >
              <Trash2 size={15} /> {cleaning ? 'Cleaning...' : 'Clean Selected Records'}
            </button>
          </div>
        </div>
      )}

      <StatCards data={data} />

      <section className="panel valuation-panel" style={{ marginTop: 14 }}>
        <div className="valuation-head">
          <div>
            <h3>Shop Stock Purchase Value (On-Demand)</h3>
            <p>
              Calculate the total purchase cost of all products currently in your shop stock whenever
              you need it.
            </p>
          </div>
          <div className="admin-head-actions no-print">
            <button
              type="button"
              className="btn btn-primary"
              disabled={calcLoading}
              onClick={calculateStockValuation}
            >
              <Calculator size={16} />{' '}
              {calcLoading
                ? 'Calculating...'
                : stockValuation
                ? 'Recalculate Purchase Value'
                : 'Calculate Stock Purchase Value'}
            </button>
            {stockValuation && (
              <>
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={downloadValuationExcel}
                >
                  <FileSpreadsheet size={15} /> Export Excel
                </button>
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => setStockValuation(null)}
                >
                  Hide
                </button>
              </>
            )}
          </div>
        </div>

        {stockValuation && (
          <div className="valuation-body">
            <div className="valuation-summary">
              <div className="valuation-highlight">
                <small>Total Shop Stock in Purchase Price</small>
                <strong>{money(stockValuation.totalPurchaseValue)}</strong>
              </div>
              <div className="valuation-stat">
                <small>Total Units in Stock</small>
                <strong>{stockValuation.totalUnits}</strong>
              </div>
              <div className="valuation-stat">
                <small>Total Products</small>
                <strong>{stockValuation.totalProducts}</strong>
              </div>
              <div className="valuation-stat">
                <small>Calculated At</small>
                <strong>{new Date(stockValuation.calculatedAt).toLocaleTimeString()}</strong>
              </div>
            </div>

            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Products</th>
                    <th>Units in Stock</th>
                    <th>Total Purchase Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {(stockValuation.byCategory || []).map((c: any) => (
                    <tr key={c.category}>
                      <td><strong>{c.category}</strong></td>
                      <td>{c.productCount}</td>
                      <td>{c.units}</td>
                      <td><strong className="qty-plus">{money(c.purchaseValue)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="text-btn no-print"
                onClick={() => setShowItemValuation((v) => !v)}
              >
                {showItemValuation ? 'Hide Product-by-Product Breakdown' : 'Show Product-by-Product Breakdown'}
              </button>
            </div>

            {showItemValuation && (
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Category</th>
                      <th>Stock Qty</th>
                      <th>Unit Purchase Price</th>
                      <th>Total Purchase Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stockValuation.items || []).map((item: any) => (
                      <tr key={item.id}>
                        <td><strong>{item.name}</strong></td>
                        <td>{item.category}</td>
                        <td>{item.stock}</td>
                        <td>{money(item.purchase_price)}</td>
                        <td><strong>{money(item.purchase_total)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <h3>Monthly Sales &amp; Profit Indication</h3>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.chart || []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip formatter={(val: any) => money(Number(val || 0))} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Monthly Sales (Rs)"
                  stroke="#167447"
                  fill="#d9eee2"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name="Net Profit (Rs)"
                  stroke="#d97706"
                  fill="#fef3c7"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel">
          <h3>Recent Orders</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.recentOrders.map((o: any) => (
                  <tr key={o.id}>
                    <td>{o.order_number}</td>
                    <td>{o.customer_name || 'Guest'}</td>
                    <td>{money(o.total)}</td>
                    <td>
                      <span className="status">{o.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="dashboard-grid" style={{ marginTop: 14 }}>
        <section className="panel table-wrap">
          <h3>Monthly Revenue &amp; Profit Summary</h3>
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Total Sales</th>
                <th>Gross Profit</th>
                <th>Expenses</th>
                <th>Net Profit</th>
              </tr>
            </thead>
            <tbody>
              {(data.chart || []).map((m: any) => (
                <tr key={m.label}>
                  <td><strong>{m.label}</strong></td>
                  <td>{money(m.sales)}</td>
                  <td>{money(m.grossProfit)}</td>
                  <td>{money(m.expenses)}</td>
                  <td>
                    <strong className={m.profit >= 0 ? 'qty-plus' : 'qty-minus'}>
                      {money(m.profit)}
                    </strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel table-wrap">
          <h3>Stored Monthly Reports ({savedReports.length})</h3>
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Revenue</th>
                <th>Expenses</th>
                <th>Net Profit</th>
                <th>Saved</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {savedReports.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.month_key}</strong></td>
                  <td>{money(r.total_revenue)}</td>
                  <td>{money(r.expenses)}</td>
                  <td>
                    <strong className={r.net_profit >= 0 ? 'qty-plus' : 'qty-minus'}>
                      {money(r.net_profit)}
                    </strong>
                  </td>
                  <td>{new Date(r.saved_at).toLocaleDateString()}</td>
                  <td>
                    <button
                      type="button"
                      className="text-btn danger no-print"
                      onClick={() => deleteSavedReport(r.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {savedReports.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-cell">
                    Click <strong>Save Monthly Report</strong> above to store a snapshot in MySQL.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

function AdminProducts({
  products,
  categories,
  refresh,
  onNotify
}: {
  products: Product[];
  categories: Category[];
  refresh: () => Promise<void>;
  onNotify?: AdminNotify;
}) {
  const [selectedCat, setSelectedCat] = useState<'all' | 'uncategorized' | number>('all');
  const [search, setSearch] = useState('');

  const [catForm, setCatForm] = useState<Partial<Category> | null>(null);
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catUploadingImg, setCatUploadingImg] = useState(false);
  const [catError, setCatError] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [expandedCatIds, setExpandedCatIds] = useState<Record<number, boolean>>({});

  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [prodError, setProdError] = useState('');
  const [prodSaving, setProdSaving] = useState(false);

  const [purchasePriceInput, setPurchasePriceInput] = useState<string>('0');
  const [sellingPriceInput, setSellingPriceInput] = useState<string>('0');
  const [discountPriceInput, setDiscountPriceInput] = useState<string>('');
  const [offerPercentInput, setOfferPercentInput] = useState<string>('0');
  const [offerLabelInput, setOfferLabelInput] = useState<string>('');
  const [sharingProduct, setSharingProduct] = useState<Product | null>(null);
  const [sharePostText, setSharePostText] = useState('');
  const [shareCopied, setShareCopied] = useState(false);

  // Quick Add Stock directly from Products list
  const [restocking, setRestocking] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState(5);
  const [restockNote, setRestockNote] = useState('');
  const [restockMsg, setRestockMsg] = useState('');
  const [restockingBusy, setRestockingBusy] = useState(false);

  const selectedCategoryObj = useMemo(
    () => (typeof selectedCat === 'number' ? categories.find((c) => c.id === selectedCat) || null : null),
    [categories, selectedCat]
  );

  const uncategorizedCount = useMemo(() => products.filter((p) => !p.category_id).length, [products]);

  const filteredProducts = useMemo(() => {
    const childIds =
      typeof selectedCat === 'number'
        ? categories.filter((c) => c.parent_id === selectedCat).map((c) => c.id)
        : [];
    return products.filter((p) => {
      const catMatch =
        selectedCat === 'all'
          ? true
          : selectedCat === 'uncategorized'
          ? !p.category_id
          : p.category_id === selectedCat || childIds.includes(p.category_id || -1);
      const q = search.trim().toLowerCase();
      const searchMatch =
        !q ||
        `${p.name} ${p.brand} ${p.sku} ${p.model} ${p.category || ''}`.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [products, categories, selectedCat, search]);

  const openNewProduct = () => {
    setProdError('');
    setImages([]);
    setVideos([]);
    setImageUrlInput('');
    setVideoUrlInput('');
    setPurchasePriceInput('0');
    setSellingPriceInput('0');
    setDiscountPriceInput('');
    setOfferPercentInput('0');
    setOfferLabelInput('');
    setEditing({
      category_id: typeof selectedCat === 'number' ? selectedCat : categories[0]?.id ?? null,
      published: 1,
      featured: 0,
      best_selling: 0,
      stock: 0,
      min_stock: 5,
      offer_percent: 0,
      offer_label: ''
    });
  };

  const openEditProduct = (p: Product) => {
    setProdError('');
    setImages((p.images || []).slice(0, 3));
    setVideos(p.videos || []);
    setImageUrlInput('');
    setVideoUrlInput('');
    const inferredPct =
      Number(p.offer_percent || 0) ||
      (p.selling_price > 0 && p.discount_price && p.discount_price < p.selling_price
        ? Math.round(((p.selling_price - p.discount_price) / p.selling_price) * 100)
        : 0);
    setPurchasePriceInput(String(p.purchase_price ?? 0));
    setSellingPriceInput(String(p.selling_price ?? 0));
    setDiscountPriceInput(p.discount_price !== null && p.discount_price !== undefined ? String(p.discount_price) : '');
    setOfferPercentInput(String(inferredPct || 0));
    setOfferLabelInput(p.offer_label || (inferredPct > 0 ? `${inferredPct}% OFF` : ''));
    setEditing(p);
  };

  const applyOfferPercent = (pctVal: string) => {
    const cleanNum = Math.max(0, Math.min(95, Number(pctVal || 0)));
    setOfferPercentInput(String(cleanNum));
    const sell = Number(sellingPriceInput || 0);
    if (cleanNum > 0) {
      if (sell > 0) {
        setDiscountPriceInput(String(Math.round(sell * (1 - cleanNum / 100))));
      }
      setOfferLabelInput(`${cleanNum}% OFF`);
    } else {
      setDiscountPriceInput('');
      setOfferLabelInput('');
    }
  };

  const openShareOfferModal = (p: Product) => {
    setSharingProduct(p);
    setSharePostText(buildOfferShareText(p));
    setShareCopied(false);
  };

  const setSlotImage = (slotIdx: number, url: string) => {
    setImages((prev) => {
      const slots = [prev[0] || '', prev[1] || '', prev[2] || ''];
      slots[slotIdx] = url;
      return slots.filter(Boolean).slice(0, 3);
    });
  };

  const handleSlotUpload = async (slotIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingImage(true);
    setProdError('');
    try {
      const uploaded = await uploadMediaFiles(files, 'products');
      if (uploaded[0]?.url) {
        setImages((prev) => {
          const slots = [prev[0] || '', prev[1] || '', prev[2] || ''];
          slots[slotIdx] = uploaded[0].url;
          return slots.filter(Boolean).slice(0, 3);
        });
      }
    } catch (err: any) {
      setProdError(err.message || 'Image upload failed');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingImage(true);
    setProdError('');
    try {
      const uploaded = await uploadMediaFiles(files, 'products');
      setImages((prev) => [...prev, ...uploaded.map((f) => f.url)].filter(Boolean).slice(0, 3));
    } catch (err: any) {
      setProdError(err.message || 'Image upload failed');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingVideo(true);
    setProdError('');
    try {
      const uploaded = await uploadMediaFiles(files, 'products');
      setVideos((prev) => [...prev, ...uploaded.map((f) => f.url)]);
    } catch (err: any) {
      setProdError(err.message || 'Video upload failed');
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  };

  const addImageUrl = () => {
    const u = imageUrlInput.trim();
    if (!u) return;
    setImages((prev) => [...prev, u]);
    setImageUrlInput('');
  };

  const addVideoUrl = () => {
    const u = videoUrlInput.trim();
    if (!u) return;
    setVideos((prev) => [...prev, u]);
    setVideoUrlInput('');
  };

  const saveProduct = async (e: any) => {
    e.preventDefault();
    setProdSaving(true);
    setProdError('');
    const f = new FormData(e.currentTarget);
    const body = {
      name: f.get('name'),
      brand: f.get('brand'),
      model: f.get('model'),
      sku: f.get('sku'),
      warranty: f.get('warranty'),
      selling_price: Number(sellingPriceInput || f.get('selling_price') || 0),
      purchase_price: Number(purchasePriceInput || f.get('purchase_price') || 0),
      discount_price: discountPriceInput.trim() ? Number(discountPriceInput) : null,
      offer_percent: Math.max(0, Math.min(95, Number(offerPercentInput || 0))),
      offer_label: offerLabelInput.trim(),
      stock: Number(f.get('stock') || 0),
      min_stock: Number(f.get('min_stock') || 5),
      category_id: f.get('category_id') ? Number(f.get('category_id')) : null,
      short_description: f.get('short_description'),
      description: f.get('description'),
      specifications: f.get('specifications'),
      extra_info: f.get('extra_info'),
      images: images.map((u) => u.trim()).filter(Boolean).slice(0, 3),
      videos,
      published: f.get('published') === 'on',
      featured: f.get('featured') === 'on',
      best_selling: f.get('best_selling') === 'on'
    };

    try {
      const wasEditing = Boolean(editing?.id);
      if (editing?.id) {
        await api(`/api/admin/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        });
      } else {
        await api('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(body)
        });
      }
      setEditing(null);
      await refresh();
      onNotify?.(wasEditing ? 'Done! Product updated.' : 'Done! Product added.');
    } catch (err: any) {
      setProdError(err.message || 'Failed to save product');
    } finally {
      setProdSaving(false);
    }
  };

  const deleteProduct = async (p: Product) => {
    if (!confirm(`Delete product "${p.name}"?`)) return;
    await api(`/api/admin/products/${p.id}`, { method: 'DELETE' });
    if (editing?.id === p.id) setEditing(null);
    await refresh();
    onNotify?.('Done! Product deleted.');
  };

  const applyQuickRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restocking || restockQty < 1) return;
    setRestockingBusy(true);
    setProdError('');
    setRestockMsg('');
    try {
      const res = await api('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: restocking.id,
          type: 'STOCK_IN',
          quantity: Number(restockQty),
          note: restockNote || 'Quick restock from Products'
        })
      });
      setRestockMsg(
        `Added +${restockQty} units to "${restocking.name}". Updated stock: ${res.stock} units.`
      );
      setRestocking(null);
      setRestockQty(5);
      setRestockNote('');
      await refresh();
      onNotify?.('Done! Product stock updated.');
    } catch (err: any) {
      setProdError(err.message || 'Could not update stock');
    } finally {
      setRestockingBusy(false);
    }
  };

  useEffect(() => {
    const initOpen: Record<number, boolean> = {};
    categories.forEach((c) => {
      if (!c.parent_id && categories.some((s) => s.parent_id === c.id)) initOpen[c.id] = true;
    });
    setExpandedCatIds((prev) => ({ ...initOpen, ...prev }));
  }, [categories]);

  const openCatForm = (cat: Partial<Category>) => {
    setCatError('');
    setCatImageUrl(cat.image_url || '');
    setCatForm(cat);
  };

  const handleCatImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setCatUploadingImg(true);
    setCatError('');
    try {
      const uploaded = await uploadMediaFiles(files, 'categories');
      if (uploaded[0]?.url) setCatImageUrl(uploaded[0].url);
    } catch (err: any) {
      setCatError(err.message || 'Category image upload failed');
    } finally {
      setCatUploadingImg(false);
      e.target.value = '';
    }
  };

  const saveCategory = async (e: any) => {
    e.preventDefault();
    setCatSaving(true);
    setCatError('');
    const f = new FormData(e.currentTarget);
    const parentVal = f.get('parent_id');
    const body = {
      name: String(f.get('name') || '').trim(),
      parent_id: parentVal ? Number(parentVal) : null,
      description: String(f.get('description') || '').trim(),
      icon: String(f.get('icon') || 'package'),
      image_url: catImageUrl.trim(),
      sort_order: Number(f.get('sort_order') || 0)
    };
    try {
      const wasEditing = Boolean(catForm?.id);
      if (catForm?.id) {
        await api(`/api/admin/categories/${catForm.id}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        });
      } else {
        const created = await api('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(body)
        });
        if (created?.id) setSelectedCat(created.id);
      }
      setCatForm(null);
      await refresh();
      onNotify?.(wasEditing ? 'Done! Category updated.' : 'Done! Category added.');
    } catch (err: any) {
      setCatError(err.message || 'Failed to save category');
    } finally {
      setCatSaving(false);
    }
  };

  const deleteCategory = async (cat: Category) => {
    const msg =
      cat.product_count && cat.product_count > 0
        ? `Delete category "${cat.name}"? Its ${cat.product_count} product(s) will remain saved under Uncategorized.`
        : `Delete category "${cat.name}"?`;
    if (!confirm(msg)) return;
    await api(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
    if (selectedCat === cat.id) setSelectedCat('all');
    if (catForm?.id === cat.id) setCatForm(null);
    await refresh();
    onNotify?.('Done! Category deleted.');
  };

  return (
    <div className="admin-content">
      <div className="admin-catalog-layout">
        <aside className="panel admin-cat-sidebar">
          <div className="admin-cat-head">
            <div>
              <strong>Categories</strong>
              <small>{categories.length} total</small>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                openCatForm({
                  icon: 'package',
                  parent_id: typeof selectedCat === 'number' ? selectedCat : null,
                  sort_order: categories.length + 1
                })
              }
            >
              <FolderPlus size={15} /> Add
            </button>
          </div>

          {catForm && (
            <form className="admin-cat-form" onSubmit={saveCategory}>
              <div className="admin-cat-form-head">
                <strong>{catForm.id ? 'Edit Category' : 'New Category'}</strong>
                <button
                  type="button"
                  className="icon-mini"
                  onClick={() => setCatForm(null)}
                  aria-label="Close category form"
                >
                  <X size={14} />
                </button>
              </div>
              {catError && <div className="form-error">{catError}</div>}
              <label>
                Category Name
                <input
                  name="name"
                  defaultValue={catForm.name || ''}
                  placeholder="e.g. LED Bulbs, Chargers"
                  required
                />
              </label>
              <label>
                Parent Category (for dropdown subcategories)
                <select
                  name="parent_id"
                  defaultValue={catForm.parent_id ? String(catForm.parent_id) : ''}
                >
                  <option value="">Main Category (Top Level)</option>
                  {categories
                    .filter((c) => !c.parent_id && c.id !== catForm.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Inside: {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Short Subtitle
                <input
                  name="description"
                  defaultValue={catForm.description || ''}
                  placeholder="e.g. AC/DC solar bulbs & lights"
                />
              </label>
              <label>
                Category Picture
                <div className="cat-img-input-row">
                  <input
                    type="text"
                    value={catImageUrl}
                    onChange={(e) => setCatImageUrl(e.target.value)}
                    placeholder="Image URL or upload"
                  />
                  <label className="btn btn-soft btn-sm upload-trigger">
                    <Upload size={13} /> {catUploadingImg ? '...' : 'Photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      hidden
                      disabled={catUploadingImg}
                      onChange={handleCatImageUpload}
                    />
                  </label>
                </div>
                {catImageUrl && (
                  <img src={catImageUrl} alt="Category preview" className="cat-form-preview" />
                )}
              </label>
              <div className="cat-form-row">
                <label>
                  Icon
                  <select name="icon" defaultValue={catForm.icon || 'package'}>
                    {ICON_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Order
                  <input name="sort_order" type="number" defaultValue={catForm.sort_order ?? 0} />
                </label>
              </div>
              <div className="cat-form-actions">
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setCatForm(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={catSaving || catUploadingImg}
                >
                  {catSaving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          )}

          <div className="admin-cat-list">
            <div
              className={`admin-cat-item ${selectedCat === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCat('all')}
            >
              <div className="admin-cat-select">
                <Grid2X2 size={16} />
                <span>All Categories</span>
              </div>
              <span className="cat-count">{products.length}</span>
            </div>

            {categories
              .filter((c) => !c.parent_id)
              .map((cat) => {
                const subs = categories.filter((s) => s.parent_id === cat.id);
                const isExpanded = !!expandedCatIds[cat.id];
                return (
                  <div key={cat.id} className="admin-cat-group">
                    <div className={`admin-cat-item ${selectedCat === cat.id ? 'active' : ''}`}>
                      {subs.length > 0 && (
                        <button
                          type="button"
                          className={`cat-expand-mini ${isExpanded ? 'open' : ''}`}
                          onClick={() =>
                            setExpandedCatIds((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                          }
                          title="Show/hide subcategories"
                        >
                          <ChevronDown size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="admin-cat-select"
                        onClick={() => setSelectedCat(cat.id)}
                      >
                        {cat.image_url ? (
                          <img src={cat.image_url} alt={cat.name} className="cat-mini-img" />
                        ) : (
                          <CategoryIcon name={cat.icon} size={16} />
                        )}
                        <span>{cat.name}</span>
                        <span className="cat-count">{cat.product_count ?? 0}</span>
                      </button>
                      <div className="admin-cat-actions">
                        <button
                          type="button"
                          title="Edit category"
                          className="icon-mini"
                          onClick={() => openCatForm(cat)}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          title="Delete category"
                          className="icon-mini danger"
                          onClick={() => deleteCategory(cat)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    {subs.length > 0 && isExpanded && (
                      <div className="admin-sub-list">
                        {subs.map((sub) => (
                          <div
                            key={sub.id}
                            className={`admin-cat-item admin-sub-item ${
                              selectedCat === sub.id ? 'active' : ''
                            }`}
                          >
                            <button
                              type="button"
                              className="admin-cat-select"
                              onClick={() => setSelectedCat(sub.id)}
                            >
                              {sub.image_url ? (
                                <img src={sub.image_url} alt={sub.name} className="cat-mini-img" />
                              ) : (
                                <CategoryIcon name={sub.icon} size={14} />
                              )}
                              <span>{sub.name}</span>
                              <span className="cat-count">{sub.product_count ?? 0}</span>
                            </button>
                            <div className="admin-cat-actions">
                              <button
                                type="button"
                                title="Edit subcategory"
                                className="icon-mini"
                                onClick={() => openCatForm(sub)}
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                title="Delete subcategory"
                                className="icon-mini danger"
                                onClick={() => deleteCategory(sub)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

            {uncategorizedCount > 0 && (
              <div
                className={`admin-cat-item ${selectedCat === 'uncategorized' ? 'active' : ''}`}
                onClick={() => setSelectedCat('uncategorized')}
              >
                <div className="admin-cat-select">
                  <Package size={16} />
                  <span>Uncategorized</span>
                </div>
                <span className="cat-count">{uncategorizedCount}</span>
              </div>
            )}
          </div>
        </aside>

        <div className="admin-cat-main">
          <div className="admin-heading">
            <div>
              <h1>
                {selectedCategoryObj
                  ? selectedCategoryObj.name
                  : selectedCat === 'uncategorized'
                  ? 'Uncategorized Products'
                  : 'All Products'}
              </h1>
              <p>
                {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'} shown
                {selectedCategoryObj?.description ? ` · ${selectedCategoryObj.description}` : ''}
              </p>
            </div>
            <div className="admin-head-actions">
              {selectedCategoryObj && (
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => openCatForm(selectedCategoryObj)}
                >
                  <Pencil size={15} /> Edit Category
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={openNewProduct}>
                <Plus size={16} /> Add Product
              </button>
            </div>
          </div>

          {editing && (
            <form className="admin-form panel" onSubmit={saveProduct}>
              <div className="admin-form-head">
                <h3>{editing.id ? `Edit Product: ${editing.name}` : 'Add New Product'}</h3>
                <button
                  type="button"
                  className="icon-mini"
                  onClick={() => setEditing(null)}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              {prodError && <div className="form-error">{prodError}</div>}

              <div className="form-grid">
                <label>
                  Product Name
                  <input name="name" defaultValue={editing.name || ''} required />
                </label>
                <label>
                  Category
                  <select
                    name="category_id"
                    defaultValue={editing.category_id ? String(editing.category_id) : ''}
                  >
                    <option value="">Uncategorized</option>
                    {categories
                      .filter((c) => !c.parent_id)
                      .map((parent) => {
                        const subs = categories.filter((s) => s.parent_id === parent.id);
                        return (
                          <optgroup label={parent.name} key={parent.id}>
                            <option value={parent.id}>{parent.name} (General)</option>
                            {subs.map((sub) => (
                              <option value={sub.id} key={sub.id}>
                                ↳ {sub.name}
                              </option>
                            ))}
                          </optgroup>
                        );
                      })}
                  </select>
                </label>
                <label>
                  Brand
                  <input name="brand" defaultValue={editing.brand || ''} />
                </label>
                <label>
                  Model
                  <input name="model" defaultValue={editing.model || ''} />
                </label>
                <label>
                  SKU
                  <input name="sku" defaultValue={editing.sku || ''} />
                </label>
                <label>
                  Warranty
                  <input name="warranty" defaultValue={editing.warranty || ''} placeholder="e.g. 5 years" />
                </label>
                <label>
                  Purchase Price (Rs)
                  <input
                    name="purchase_price"
                    type="number"
                    min={0}
                    step="any"
                    value={purchasePriceInput}
                    onChange={(e) => setPurchasePriceInput(e.target.value)}
                    placeholder="Cost / purchase price"
                  />
                </label>
                <label>
                  Selling Price (Rs)
                  <input
                    name="selling_price"
                    type="number"
                    min={0}
                    step="any"
                    value={sellingPriceInput}
                    onChange={(e) => {
                      const nextSell = e.target.value;
                      setSellingPriceInput(nextSell);
                      const pct = Number(offerPercentInput || 0);
                      const sellNum = Number(nextSell || 0);
                      if (pct > 0 && sellNum > 0) {
                        setDiscountPriceInput(String(Math.round(sellNum * (1 - pct / 100))));
                      }
                    }}
                    placeholder="Customer retail price"
                    required
                  />
                  {(() => {
                    const buy = Number(purchasePriceInput || 0);
                    const effectiveSell = Number(discountPriceInput || sellingPriceInput || 0);
                    const profit = effectiveSell - buy;
                    if (buy <= 0 && effectiveSell <= 0) return null;
                    return (
                      <small style={{ color: profit >= 0 ? 'var(--green)' : '#b83232', fontWeight: 700, marginTop: 4 }}>
                        Est. Profit: {money(profit)}
                        {buy > 0 ? ` (${Math.round((profit / buy) * 100)}%)` : ''}
                      </small>
                    );
                  })()}
                </label>
                <label>
                  Offer Discount (%)
                  <div className="offer-percent-row">
                    <input
                      name="offer_percent"
                      type="number"
                      min={0}
                      max={95}
                      value={offerPercentInput}
                      onChange={(e) => applyOfferPercent(e.target.value)}
                    />
                    <div className="offer-presets">
                      {[10, 15, 20, 0].map((pct) => (
                        <button
                          type="button"
                          key={pct}
                          className={`btn btn-sm ${Number(offerPercentInput) === pct && pct > 0 ? 'btn-primary' : 'btn-soft'}`}
                          onClick={() => applyOfferPercent(String(pct))}
                        >
                          {pct === 0 ? 'Clear' : `${pct}%`}
                        </button>
                      ))}
                    </div>
                  </div>
                </label>
                <label>
                  Offer Badge Label (Editable)
                  <input
                    name="offer_label"
                    value={offerLabelInput}
                    onChange={(e) => setOfferLabelInput(e.target.value)}
                    placeholder="e.g. 10% OFF or Eid Offer"
                  />
                </label>
                <label>
                  Offer / Discount Price (Rs, optional)
                  <input
                    name="discount_price"
                    type="number"
                    step="any"
                    value={discountPriceInput}
                    onChange={(e) => setDiscountPriceInput(e.target.value)}
                  />
                </label>
                <label>
                  Stock Quantity
                  <input name="stock" type="number" defaultValue={editing.stock ?? 0} />
                </label>
                <label>
                  Low Stock Alert
                  <input name="min_stock" type="number" defaultValue={editing.min_stock ?? 5} />
                </label>
                <label>
                  Short Summary
                  <input
                    name="short_description"
                    defaultValue={editing.short_description || ''}
                    placeholder="One-line highlight"
                  />
                </label>
                <label className="full-field">
                  Full Description
                  <textarea name="description" defaultValue={editing.description || ''} />
                </label>
                <label className="full-field">
                  Specifications (one per line, e.g. Power: 550W)
                  <textarea name="specifications" defaultValue={editing.specifications || ''} />
                </label>
                <label className="full-field">
                  Extra Info About Product (Package contents, usage notes, installation tips)
                  <textarea
                    name="extra_info"
                    defaultValue={editing.extra_info || ''}
                    placeholder="Enter any extra product information, compatibility, accessories included, or notes for customers"
                  />
                </label>

                <div className="full-field media-box">
                  <div className="media-box-head">
                    <div>
                      <strong>
                        <ImagePlus size={16} /> Product Pictures (Up to 3 Pictures)
                      </strong>
                      <small>Upload or paste up to 3 pictures for this product (Picture 1 is Main)</small>
                    </div>
                    <label className="btn btn-soft btn-sm upload-trigger">
                      <Upload size={14} />
                      {uploadingImage ? 'Uploading...' : 'Upload All (Max 3)'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        multiple
                        hidden
                        disabled={uploadingImage}
                        onChange={handleImageUpload}
                      />
                    </label>
                  </div>
                  <div className="media-slot-grid">
                    {[0, 1, 2].map((slotIdx) => {
                      const slotUrl = images[slotIdx] || '';
                      return (
                        <div className="media-slot-card" key={slotIdx}>
                          <div className="media-slot-top">
                            <strong>{slotIdx === 0 ? 'Picture 1 (Main)' : `Picture ${slotIdx + 1}`}</strong>
                            {slotUrl && (
                              <button
                                type="button"
                                className="media-mini-btn danger"
                                onClick={() => setSlotImage(slotIdx, '')}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="media-slot-preview">
                            {slotUrl ? (
                              <img src={slotUrl} alt={`Slot ${slotIdx + 1}`} />
                            ) : (
                              <span>No picture</span>
                            )}
                          </div>
                          <div className="media-slot-actions">
                            <label className="btn btn-soft btn-sm upload-trigger full-btn">
                              <Upload size={13} /> {uploadingImage ? '...' : slotUrl ? 'Change' : 'Upload'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                hidden
                                disabled={uploadingImage}
                                onChange={(e) => handleSlotUpload(slotIdx, e)}
                              />
                            </label>
                            {slotIdx !== 0 && slotUrl && (
                              <button
                                type="button"
                                className="media-mini-btn"
                                onClick={() =>
                                  setImages((prev) => [
                                    slotUrl,
                                    ...prev.filter((_, i) => i !== slotIdx)
                                  ])
                                }
                              >
                                Make Main
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            className="media-slot-url"
                            value={slotUrl}
                            onChange={(e) => {
                              const val = e.target.value;
                              setImages((prev) => {
                                const next = [prev[0] || '', prev[1] || '', prev[2] || ''];
                                next[slotIdx] = val;
                                return next;
                              });
                            }}
                            placeholder={`Paste Picture ${slotIdx + 1} URL`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="full-field media-box">
                  <div className="media-box-head">
                    <div>
                      <strong>
                        <Video size={16} /> Short Product Video
                      </strong>
                      <small>Upload short demo video (MP4, WebM, MOV up to 50MB) or paste video URL</small>
                    </div>
                    <label className="btn btn-soft btn-sm upload-trigger">
                      <Film size={14} />
                      {uploadingVideo ? 'Uploading...' : 'Upload Short Video'}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/ogg"
                        hidden
                        disabled={uploadingVideo}
                        onChange={handleVideoUpload}
                      />
                    </label>
                  </div>
                  <div className="media-url-row">
                    <input
                      type="url"
                      value={videoUrlInput}
                      onChange={(e) => setVideoUrlInput(e.target.value)}
                      placeholder="Or paste video URL (https://...mp4)"
                    />
                    <button type="button" className="btn btn-soft btn-sm" onClick={addVideoUrl}>
                      Add URL
                    </button>
                  </div>
                  {videos.length > 0 && (
                    <div className="video-preview-grid">
                      {videos.map((url, idx) => (
                        <div className="video-preview-item" key={`${url}-${idx}`}>
                          <video src={url} controls playsInline />
                          <button
                            type="button"
                            className="media-mini-btn danger"
                            onClick={() => setVideos((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            Remove Video
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="full-field checkbox-row">
                  <label className="check-label">
                    <input type="checkbox" name="published" defaultChecked={editing.published !== 0} />
                    Published on website
                  </label>
                  <label className="check-label">
                    <input type="checkbox" name="featured" defaultChecked={!!editing.featured} />
                    Featured product
                  </label>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      name="best_selling"
                      defaultChecked={!!editing.best_selling}
                    />
                    Best selling
                  </label>
                </div>
              </div>

              <div className="form-actions">
                <button type="button" className="btn btn-soft" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button
                  className="btn btn-primary"
                  disabled={prodSaving || uploadingImage || uploadingVideo}
                >
                  {prodSaving ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          )}

          {restockMsg && (
            <div className="form-success">
              <CheckCircle2 size={16} /> <span>{restockMsg}</span>
            </div>
          )}

          {restocking && (
            <form className="panel admin-form" onSubmit={applyQuickRestock}>
              <div className="admin-form-head">
                <h3>
                  Increase Stock: {restocking.name} (Current: {restocking.stock})
                </h3>
                <button type="button" className="icon-mini" onClick={() => setRestocking(null)}>
                  <X size={16} />
                </button>
              </div>
              <div className="drive-chips" style={{ marginTop: 0, marginBottom: 12 }}>
                <span>Quick add:</span>
                {[1, 5, 10, 20, 50].map((n) => (
                  <button
                    type="button"
                    key={n}
                    className={`pos-pill ${restockQty === n ? 'active' : ''}`}
                    onClick={() => setRestockQty(n)}
                  >
                    +{n}
                  </button>
                ))}
              </div>
              <div className="form-grid">
                <label>
                  Quantity to Add
                  <input
                    type="number"
                    min="1"
                    value={restockQty}
                    onChange={(e) => setRestockQty(Number(e.target.value || 1))}
                    required
                  />
                </label>
                <label>
                  Note (optional)
                  <input
                    value={restockNote}
                    onChange={(e) => setRestockNote(e.target.value)}
                    placeholder="e.g. New battery shipment arrived"
                  />
                </label>
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-soft" onClick={() => setRestocking(null)}>
                  Cancel
                </button>
                <button className="btn btn-primary" disabled={restockingBusy}>
                  {restockingBusy ? 'Adding...' : `Add +${restockQty} to Stock`}
                </button>
              </div>
            </form>
          )}

          {sharingProduct && (
            <div className="panel offer-share-panel">
              <div className="admin-form-head">
                <h3>
                  <Share2 size={16} /> Share Offer Post: {sharingProduct.name}
                </h3>
                <button
                  type="button"
                  className="icon-mini"
                  onClick={() => setSharingProduct(null)}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="offer-share-grid">
                <div className="offer-share-preview">
                  <div className="offer-share-img-wrap">
                    <img
                      src={sharingProduct.images?.[0] || FALLBACK_IMG}
                      alt={sharingProduct.name}
                    />
                    {getProductOfferLabel(sharingProduct) && (
                      <span className="offer-tag">
                        <Tag size={11} /> {getProductOfferLabel(sharingProduct)}
                      </span>
                    )}
                  </div>
                  <div className="offer-share-card-body">
                    <small>{sharingProduct.category || sharingProduct.brand || 'Offer Post'}</small>
                    <strong>{sharingProduct.name}</strong>
                    <div className="price">
                      <strong>
                        {money(sharingProduct.discount_price || sharingProduct.selling_price)}
                      </strong>
                      {sharingProduct.discount_price &&
                        sharingProduct.discount_price < sharingProduct.selling_price && (
                          <del>{money(sharingProduct.selling_price)}</del>
                        )}
                    </div>
                  </div>
                </div>
                <div className="offer-share-composer">
                  <label>
                    Post Caption (Editable before sharing)
                    <textarea
                      rows={7}
                      value={sharePostText}
                      onChange={(e) => setSharePostText(e.target.value)}
                    />
                  </label>
                  <div className="admin-head-actions" style={{ flexWrap: 'wrap', marginTop: 10 }}>
                    <a
                      className="btn btn-whatsapp btn-sm"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://wa.me/?text=${encodeURIComponent(sharePostText)}`}
                    >
                      <Share2 size={14} /> Share on WhatsApp
                    </a>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(sharePostText).catch(() => {});
                        setShareCopied(true);
                        onNotify?.('Offer post copied to clipboard!');
                      }}
                    >
                      <Copy size={14} /> {shareCopied ? 'Copied!' : 'Copy Post'}
                    </button>
                    {typeof navigator !== 'undefined' && 'share' in navigator && (
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() =>
                          navigator
                            .share({
                              title: sharingProduct.name,
                              text: sharePostText,
                              url: `${window.location.origin}/products/${sharingProduct.slug}`
                            })
                            .catch(() => {})
                        }
                      >
                        <Share2 size={14} /> More Apps
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="panel table-wrap">
            <div className="table-toolbar">
              <label className="search-box">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search inside this category..."
                />
              </label>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Media</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="admin-prod-cell">
                        <img
                          className="admin-prod-thumb"
                          src={p.images?.[0] || FALLBACK_IMG}
                          alt={p.name}
                        />
                        <div>
                          <strong>{p.name}</strong>
                          <small>{[p.brand, p.sku].filter(Boolean).join(' · ') || 'No SKU'}</small>
                        </div>
                      </div>
                    </td>
                    <td>{p.category || 'Uncategorized'}</td>
                    <td>
                      <strong>{money(p.discount_price || p.selling_price)}</strong>
                      <small>Buy: {money(p.purchase_price || 0)}</small>
                      {getProductOfferLabel(p) && (
                        <span className="offer-inline-pill" style={{ display: 'inline-flex', marginTop: 4 }}>
                          {getProductOfferLabel(p)}
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`stock-pill ${
                          p.stock <= 0 ? 'out' : p.stock <= p.min_stock ? 'low' : ''
                        }`}
                      >
                        {p.stock}
                      </span>
                    </td>
                    <td>
                      <span className="media-pill">
                        {p.images?.length || 0} pic{(p.images?.length || 0) === 1 ? '' : 's'}
                        {(p.videos?.length || 0) > 0 && ` · ${p.videos.length} video`}
                      </span>
                    </td>
                    <td>
                      <span className="status">{p.published ? 'Published' : 'Hidden'}</span>
                    </td>
                    <td className="row-actions">
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => openShareOfferModal(p)}
                      >
                        <Share2 size={13} /> Share
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => {
                          setRestockMsg('');
                          setRestockQty(5);
                          setRestocking(p);
                        }}
                      >
                        + Stock
                      </button>
                      <button type="button" className="text-btn" onClick={() => openEditProduct(p)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-btn danger"
                        onClick={() => deleteProduct(p)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="empty-cell">
                      No products in this category yet. Click <strong>Add Product</strong> to add
                      one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function MediaAttachments({
  images,
  setImages,
  videos,
  setVideos,
  imageLabel = 'Pictures',
  videoLabel = 'Short Video',
  onError
}: {
  images: string[];
  setImages: React.Dispatch<React.SetStateAction<string[]>>;
  videos: string[];
  setVideos: React.Dispatch<React.SetStateAction<string[]>>;
  imageLabel?: string;
  videoLabel?: string;
  onError: (msg: string) => void;
}) {
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingImage(true);
    onError('');
    try {
      const uploaded = await uploadMediaFiles(files, 'projects');
      setImages((prev) => [...prev, ...uploaded.map((f) => f.url)]);
    } catch (err: any) {
      onError(err.message || 'Image upload failed');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingVideo(true);
    onError('');
    try {
      const uploaded = await uploadMediaFiles(files, 'projects');
      setVideos((prev) => [...prev, ...uploaded.map((f) => f.url)]);
    } catch (err: any) {
      onError(err.message || 'Video upload failed');
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  };

  return (
    <>
      <div className="full-field media-box">
        <div className="media-box-head">
          <div>
            <strong>
              <ImagePlus size={16} /> {imageLabel}
            </strong>
            <small>Upload JPG, PNG, WebP images or paste an image URL</small>
          </div>
          <label className="btn btn-soft btn-sm upload-trigger">
            <Upload size={14} />
            {uploadingImage ? 'Uploading...' : 'Upload Picture(s)'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              hidden
              disabled={uploadingImage}
              onChange={handleImageUpload}
            />
          </label>
        </div>
        <div className="media-url-row">
          <input
            type="url"
            value={imageUrlInput}
            onChange={(e) => setImageUrlInput(e.target.value)}
            placeholder="Or paste image URL (https://...)"
          />
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => {
              const u = imageUrlInput.trim();
              if (!u) return;
              setImages((prev) => [...prev, u]);
              setImageUrlInput('');
            }}
          >
            Add URL
          </button>
        </div>
        {images.length > 0 && (
          <div className="media-preview-grid">
            {images.map((url, idx) => (
              <div className="media-preview-item" key={`${url}-${idx}`}>
                <img src={url} alt={`Work ${idx + 1}`} />
                {idx === 0 && <span className="media-badge">Main</span>}
                <div className="media-item-actions">
                  {idx !== 0 && (
                    <button
                      type="button"
                      className="media-mini-btn"
                      onClick={() => setImages((prev) => [url, ...prev.filter((_, i) => i !== idx)])}
                    >
                      Make Main
                    </button>
                  )}
                  <button
                    type="button"
                    className="media-mini-btn danger"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="full-field media-box">
        <div className="media-box-head">
          <div>
            <strong>
              <Video size={16} /> {videoLabel}
            </strong>
            <small>Upload short work video (MP4, WebM, MOV up to 50MB) or paste video URL</small>
          </div>
          <label className="btn btn-soft btn-sm upload-trigger">
            <Film size={14} />
            {uploadingVideo ? 'Uploading...' : 'Upload Short Video'}
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/ogg"
              hidden
              disabled={uploadingVideo}
              onChange={handleVideoUpload}
            />
          </label>
        </div>
        <div className="media-url-row">
          <input
            type="url"
            value={videoUrlInput}
            onChange={(e) => setVideoUrlInput(e.target.value)}
            placeholder="Or paste video URL (https://...mp4)"
          />
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => {
              const u = videoUrlInput.trim();
              if (!u) return;
              setVideos((prev) => [...prev, u]);
              setVideoUrlInput('');
            }}
          >
            Add URL
          </button>
        </div>
        {videos.length > 0 && (
          <div className="video-preview-grid">
            {videos.map((url, idx) => (
              <div className="video-preview-item" key={`${url}-${idx}`}>
                <video src={url} controls playsInline />
                <button
                  type="button"
                  className="media-mini-btn danger"
                  onClick={() => setVideos((prev) => prev.filter((_, i) => i !== idx))}
                >
                  Remove Video
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function AdminProjects({ onNotify }: { onNotify?: AdminNotify }) {
  const [categories, setCategories] = useState<ProjectCategory[]>([]);
  const [projects, setProjects] = useState<CompletedProject[]>([]);
  const [selectedCat, setSelectedCat] = useState<'all' | 'uncategorized' | number>('all');
  const [search, setSearch] = useState('');

  const [catForm, setCatForm] = useState<Partial<ProjectCategory> | null>(null);
  const [catError, setCatError] = useState('');
  const [catSaving, setCatSaving] = useState(false);

  const [editing, setEditing] = useState<Partial<CompletedProject> | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [projError, setProjError] = useState('');
  const [projSaving, setProjSaving] = useState(false);

  const load = useCallback(async () => {
    const [cats, projs] = await Promise.all([
      api('/api/admin/project-categories'),
      api('/api/admin/projects')
    ]);
    setCategories(cats);
    setProjects(projs);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selectedCategoryObj = useMemo(
    () => (typeof selectedCat === 'number' ? categories.find((c) => c.id === selectedCat) || null : null),
    [categories, selectedCat]
  );

  const uncategorizedCount = useMemo(
    () => projects.filter((p) => !p.category_id).length,
    [projects]
  );

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      const catMatch =
        selectedCat === 'all'
          ? true
          : selectedCat === 'uncategorized'
          ? !p.category_id
          : p.category_id === selectedCat;
      const q = search.trim().toLowerCase();
      const searchMatch =
        !q ||
        `${p.title} ${p.location} ${p.capacity} ${p.category || ''}`.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [projects, selectedCat, search]);

  const openNewProject = () => {
    setProjError('');
    setImages([]);
    setVideos([]);
    setEditing({
      category_id: typeof selectedCat === 'number' ? selectedCat : categories[0]?.id ?? null,
      published: 1,
      featured: 0
    });
  };

  const openEditProject = (p: CompletedProject) => {
    setProjError('');
    setImages(p.images || []);
    setVideos(p.videos || []);
    setEditing(p);
  };

  const saveCategory = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCatSaving(true);
    setCatError('');
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get('name') || '').trim(),
      description: String(f.get('description') || '').trim(),
      sort_order: Number(f.get('sort_order') || 0)
    };
    try {
      const wasEditing = Boolean(catForm?.id);
      if (catForm?.id) {
        await api(`/api/admin/project-categories/${catForm.id}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        });
      } else {
        const created = await api('/api/admin/project-categories', {
          method: 'POST',
          body: JSON.stringify(body)
        });
        if (created?.id) setSelectedCat(created.id);
      }
      setCatForm(null);
      await load();
      onNotify?.(wasEditing ? 'Done! Project category updated.' : 'Done! Project category added.');
    } catch (err: any) {
      setCatError(err.message || 'Failed to save project category');
    } finally {
      setCatSaving(false);
    }
  };

  const deleteCategory = async (cat: ProjectCategory) => {
    if (!confirm(`Delete project category "${cat.name}"?`)) return;
    await api(`/api/admin/project-categories/${cat.id}`, { method: 'DELETE' });
    if (selectedCat === cat.id) setSelectedCat('all');
    if (catForm?.id === cat.id) setCatForm(null);
    await load();
    onNotify?.('Done! Project category deleted.');
  };

  const saveProject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProjSaving(true);
    setProjError('');
    const f = new FormData(e.currentTarget);
    const body = {
      title: String(f.get('title') || '').trim(),
      category_id: f.get('category_id') ? Number(f.get('category_id')) : null,
      capacity: String(f.get('capacity') || '').trim(),
      location: String(f.get('location') || '').trim(),
      completion_date: String(f.get('completion_date') || '').trim(),
      description: String(f.get('description') || '').trim(),
      images,
      videos,
      published: f.get('published') === 'on',
      featured: f.get('featured') === 'on'
    };
    try {
      const wasEditing = Boolean(editing?.id);
      if (editing?.id) {
        await api(`/api/admin/projects/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        });
      } else {
        await api('/api/admin/projects', {
          method: 'POST',
          body: JSON.stringify(body)
        });
      }
      setEditing(null);
      await load();
      onNotify?.(wasEditing ? 'Done! Project updated.' : 'Done! Project added.');
    } catch (err: any) {
      setProjError(err.message || 'Failed to save completed project');
    } finally {
      setProjSaving(false);
    }
  };

  const deleteProject = async (p: CompletedProject) => {
    if (!confirm(`Delete project "${p.title}"?`)) return;
    await api(`/api/admin/projects/${p.id}`, { method: 'DELETE' });
    if (editing?.id === p.id) setEditing(null);
    await load();
    onNotify?.('Done! Project deleted.');
  };

  return (
    <div className="admin-content">
      <div className="admin-catalog-layout">
        <aside className="panel admin-cat-sidebar">
          <div className="admin-cat-head">
            <div>
              <strong>Project Categories</strong>
              <small>{categories.length} total</small>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setCatError('');
                setCatForm({ sort_order: categories.length + 1 });
              }}
            >
              <FolderPlus size={15} /> Add
            </button>
          </div>

          {catForm && (
            <form className="admin-cat-form" onSubmit={saveCategory}>
              <div className="admin-cat-form-head">
                <strong>{catForm.id ? 'Edit Category' : 'New Project Category'}</strong>
                <button type="button" className="icon-mini" onClick={() => setCatForm(null)}>
                  <X size={14} />
                </button>
              </div>
              {catError && <div className="form-error">{catError}</div>}
              <label>
                Category Name
                <input
                  name="name"
                  defaultValue={catForm.name || ''}
                  placeholder="e.g. Agricultural Solar"
                  required
                />
              </label>
              <label>
                Short Subtitle
                <input
                  name="description"
                  defaultValue={catForm.description || ''}
                  placeholder="e.g. Tube-well & farm setups"
                />
              </label>
              <label>
                Order
                <input name="sort_order" type="number" defaultValue={catForm.sort_order ?? 0} />
              </label>
              <div className="cat-form-actions">
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setCatForm(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={catSaving}>
                  {catSaving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          )}

          <div className="admin-cat-list">
            <div
              className={`admin-cat-item ${selectedCat === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCat('all')}
            >
              <div className="admin-cat-select">
                <Grid2X2 size={16} />
                <span>All Projects</span>
              </div>
              <span className="cat-count">{projects.length}</span>
            </div>

            {categories.map((cat) => (
              <div
                key={cat.id}
                className={`admin-cat-item ${selectedCat === cat.id ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="admin-cat-select"
                  onClick={() => setSelectedCat(cat.id)}
                >
                  <Briefcase size={16} />
                  <span>{cat.name}</span>
                  <span className="cat-count">{cat.project_count ?? 0}</span>
                </button>
                <div className="admin-cat-actions">
                  <button
                    type="button"
                    title="Edit category"
                    className="icon-mini"
                    onClick={() => {
                      setCatError('');
                      setCatForm(cat);
                    }}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    title="Delete category"
                    className="icon-mini danger"
                    onClick={() => deleteCategory(cat)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}

            {uncategorizedCount > 0 && (
              <div
                className={`admin-cat-item ${selectedCat === 'uncategorized' ? 'active' : ''}`}
                onClick={() => setSelectedCat('uncategorized')}
              >
                <div className="admin-cat-select">
                  <Package size={16} />
                  <span>Uncategorized</span>
                </div>
                <span className="cat-count">{uncategorizedCount}</span>
              </div>
            )}
          </div>
        </aside>

        <div className="admin-cat-main">
          <div className="admin-heading">
            <div>
              <h1>
                {selectedCategoryObj
                  ? selectedCategoryObj.name
                  : selectedCat === 'uncategorized'
                  ? 'Uncategorized Projects'
                  : 'Completed Projects'}
              </h1>
              <p>
                {filtered.length} completed project{filtered.length === 1 ? '' : 's'} · upload
                pictures and short video of your work
              </p>
            </div>
            <div className="admin-head-actions">
              {selectedCategoryObj && (
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => {
                    setCatError('');
                    setCatForm(selectedCategoryObj);
                  }}
                >
                  <Pencil size={15} /> Edit Category
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={openNewProject}>
                <Plus size={16} /> Add Completed Project
              </button>
            </div>
          </div>

          {editing && (
            <form className="admin-form panel" onSubmit={saveProject}>
              <div className="admin-form-head">
                <h3>{editing.id ? `Edit Project: ${editing.title}` : 'Add Completed Project'}</h3>
                <button type="button" className="icon-mini" onClick={() => setEditing(null)}>
                  <X size={16} />
                </button>
              </div>
              {projError && <div className="form-error">{projError}</div>}
              <div className="form-grid">
                <label>
                  Project Title
                  <input
                    name="title"
                    defaultValue={editing.title || ''}
                    placeholder="e.g. 12-Panel Home Solar Installation"
                    required
                  />
                </label>
                <label>
                  Project Category
                  <select
                    name="category_id"
                    defaultValue={editing.category_id ? String(editing.category_id) : ''}
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option value={c.id} key={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Capacity / System Size
                  <input
                    name="capacity"
                    defaultValue={editing.capacity || ''}
                    placeholder="e.g. 10 kW · 16 Panels"
                  />
                </label>
                <label>
                  Location
                  <input
                    name="location"
                    defaultValue={editing.location || ''}
                    placeholder="e.g. Model Town, Lahore"
                  />
                </label>
                <label>
                  Completion Date
                  <input
                    name="completion_date"
                    defaultValue={editing.completion_date || ''}
                    placeholder="e.g. May 2026"
                  />
                </label>
                <label className="full-field">
                  Work Description
                  <textarea
                    name="description"
                    defaultValue={editing.description || ''}
                    placeholder="Describe panels, inverter, battery, structure, and results..."
                  />
                </label>

                <MediaAttachments
                  images={images}
                  setImages={setImages}
                  videos={videos}
                  setVideos={setVideos}
                  imageLabel="Work Pictures"
                  videoLabel="Short Video of Project Work"
                  onError={setProjError}
                />

                <div className="full-field checkbox-row">
                  <label className="check-label">
                    <input
                      type="checkbox"
                      name="published"
                      defaultChecked={editing.published !== 0}
                    />
                    Show on Projects page
                  </label>
                  <label className="check-label">
                    <input type="checkbox" name="featured" defaultChecked={!!editing.featured} />
                    Featured project
                  </label>
                </div>
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-soft" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button className="btn btn-primary" disabled={projSaving}>
                  {projSaving ? 'Saving...' : 'Save Completed Project'}
                </button>
              </div>
            </form>
          )}

          <div className="panel" style={{ padding: '12px 14px', marginBottom: 14 }}>
            <label className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search completed projects..."
              />
            </label>
          </div>

          <div className="admin-install-grid">
            {filtered.map((p) => {
              const hasVideo = (p.videos || []).length > 0;
              const extraPics = Math.max(0, (p.images || []).length - 1);
              return (
                <article className="panel admin-install-card" key={p.id}>
                  <div className="admin-proj-media">
                    <img src={p.images?.[0] || FALLBACK_IMG} alt={p.title} />
                    {hasVideo && (
                      <span className="video-tag">
                        <Play size={11} /> Video
                      </span>
                    )}
                    {extraPics > 0 && (
                      <span className="proj-pic-count">+{extraPics} photos</span>
                    )}
                  </div>
                  <div className="admin-install-body">
                    <div className="admin-proj-badges">
                      <span className="status">{p.category || 'Uncategorized'}</span>
                      {!p.published && <span className="stock-pill out">Hidden</span>}
                    </div>
                    <strong>{p.title}</strong>
                    <small>
                      {[p.capacity, p.location, p.completion_date].filter(Boolean).join(' · ') ||
                        'Completed Project'}
                    </small>
                    <p>{p.description}</p>
                    <div className="row-actions">
                      <button type="button" className="text-btn" onClick={() => openEditProject(p)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-btn danger"
                        onClick={() => deleteProject(p)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
            {filtered.length === 0 && (
              <div className="panel empty-cell" style={{ gridColumn: '1 / -1' }}>
                No completed projects in this category yet. Click{' '}
                <strong>Add Completed Project</strong> above to upload pictures &amp; details.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminInstallations({ onNotify }: { onNotify?: AdminNotify }) {
  const [subTab, setSubTab] = useState<'gallery' | 'requests'>('requests');
  const [gallery, setGallery] = useState<InstallationItem[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState('All');
  const [editingItem, setEditingItem] = useState<Partial<InstallationItem> | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [g, r] = await Promise.all([
      api('/api/installation-gallery'),
      api('/api/admin/installations')
    ]);
    setGallery(g);
    setRequests(r);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => {
    const extra = gallery.map((g) => g.category).filter((c) => !INSTALLATION_CATEGORIES.includes(c));
    return [...INSTALLATION_CATEGORIES, ...Array.from(new Set(extra))];
  }, [gallery]);

  const filteredGallery = useMemo(
    () => (selectedCat === 'All' ? gallery : gallery.filter((g) => g.category === selectedCat)),
    [gallery, selectedCat]
  );

  const openNew = () => {
    setError('');
    setImageUrl('');
    setEditingItem({
      category: selectedCat === 'All' ? INSTALLATION_CATEGORIES[0] : selectedCat,
      sort_order: gallery.length + 1
    });
  };

  const openEdit = (item: InstallationItem) => {
    setError('');
    setImageUrl(item.image_url);
    setEditingItem(item);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploading(true);
    setError('');
    try {
      const uploaded = await uploadMediaFiles(files, 'installations');
      if (uploaded[0]?.url) setImageUrl(uploaded[0].url);
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const saveItem = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const f = new FormData(e.currentTarget);
    const body = {
      category: String(f.get('category') || '').trim(),
      title: String(f.get('title') || '').trim(),
      capacity: String(f.get('capacity') || '').trim(),
      location: String(f.get('location') || '').trim(),
      description: String(f.get('description') || '').trim(),
      image_url: imageUrl.trim(),
      sort_order: Number(f.get('sort_order') || 0)
    };
    try {
      const wasEditing = Boolean(editingItem?.id);
      if (editingItem?.id) {
        await api(`/api/admin/installation-gallery/${editingItem.id}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        });
      } else {
        await api('/api/admin/installation-gallery', {
          method: 'POST',
          body: JSON.stringify(body)
        });
      }
      setEditingItem(null);
      await load();
      onNotify?.(
        wasEditing ? 'Done! Installation item updated.' : 'Done! Installation item added.'
      );
    } catch (err: any) {
      setError(err.message || 'Failed to save installation item');
    }
  };

  const deleteItem = async (item: InstallationItem) => {
    if (!confirm(`Delete "${item.title}"?`)) return;
    await api(`/api/admin/installation-gallery/${item.id}`, { method: 'DELETE' });
    await load();
    onNotify?.('Done! Installation item deleted.');
  };

  const updateRequest = async (id: number, status: string) => {
    const reqObj = requests.find((r) => r.id === id);
    await api(`/api/admin/installations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...reqObj, status })
    });
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    onNotify?.('Done! Installation status updated.');
  };

  const deleteRequest = async (id: number) => {
    if (!confirm('Delete this installation request?')) return;
    await api(`/api/admin/installations/${id}`, { method: 'DELETE' });
    setRequests((prev) => prev.filter((r) => r.id !== id));
    onNotify?.('Done! Installation request deleted.');
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Solar & Inverter Installations</h1>
          <p>Manage category-wise installation photos (8, 12, 16 panels, Big Plant, Inverter) and customer requests</p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className={`btn ${subTab === 'gallery' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('gallery')}
          >
            Installation Gallery ({gallery.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'requests' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('requests')}
          >
            Customer Requests ({requests.length})
          </button>
        </div>
      </div>

      {subTab === 'gallery' ? (
        <div className="admin-catalog-layout">
          <aside className="panel admin-cat-sidebar">
            <div className="admin-cat-head">
              <div>
                <strong>Installation Categories</strong>
                <small>{categories.length} groups</small>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
                <Plus size={15} /> Add
              </button>
            </div>
            <div className="admin-cat-list">
              <div
                className={`admin-cat-item ${selectedCat === 'All' ? 'active' : ''}`}
                onClick={() => setSelectedCat('All')}
              >
                <div className="admin-cat-select">
                  <Grid2X2 size={16} />
                  <span>All Installations</span>
                </div>
                <span className="cat-count">{gallery.length}</span>
              </div>
              {categories.map((cat) => (
                <div
                  key={cat}
                  className={`admin-cat-item ${selectedCat === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCat(cat)}
                >
                  <div className="admin-cat-select">
                    {cat.includes('Inverter') ? <Zap size={16} /> : <Sun size={16} />}
                    <span>{cat}</span>
                  </div>
                  <span className="cat-count">
                    {gallery.filter((g) => g.category === cat).length}
                  </span>
                </div>
              ))}
            </div>
          </aside>

          <div className="admin-cat-main">
            {editingItem && (
              <form className="panel admin-form" onSubmit={saveItem}>
                <div className="admin-form-head">
                  <h3>{editingItem.id ? 'Edit Installation Photo' : 'Add Installation Photo'}</h3>
                  <button
                    type="button"
                    className="icon-mini"
                    onClick={() => setEditingItem(null)}
                  >
                    <X size={16} />
                  </button>
                </div>
                {error && <div className="form-error">{error}</div>}
                <div className="form-grid">
                  <label>
                    Installation Category
                    <select name="category" defaultValue={editingItem.category || INSTALLATION_CATEGORIES[0]}>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Title
                    <input
                      name="title"
                      defaultValue={editingItem.title || ''}
                      placeholder="e.g. 12 Solar Panels Hybrid Setup"
                      required
                    />
                  </label>
                  <label>
                    Capacity / Package Label
                    <input
                      name="capacity"
                      defaultValue={editingItem.capacity || ''}
                      placeholder="e.g. 12 Panels · 6.6 kW"
                    />
                  </label>
                  <label>
                    Location
                    <input
                      name="location"
                      defaultValue={editingItem.location || ''}
                      placeholder="e.g. Residential Rooftop"
                    />
                  </label>
                  <label>
                    Display Order
                    <input name="sort_order" type="number" defaultValue={editingItem.sort_order ?? 0} />
                  </label>
                  <label className="full-field">
                    Description
                    <textarea name="description" defaultValue={editingItem.description || ''} />
                  </label>
                  <div className="full-field media-box">
                    <div className="media-box-head">
                      <div>
                        <strong>
                          <ImagePlus size={16} /> Installation Picture
                        </strong>
                        <small>Upload a real photo or paste an image URL</small>
                      </div>
                      <label className="btn btn-soft btn-sm upload-trigger">
                        <Upload size={14} /> {uploading ? 'Uploading...' : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          hidden
                          disabled={uploading}
                          onChange={handlePhotoUpload}
                        />
                      </label>
                    </div>
                    <div className="media-url-row">
                      <input
                        type="url"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="Image URL (https://... or /uploads/...)"
                        required
                      />
                    </div>
                    {imageUrl && (
                      <div className="logo-preview-wrap">
                        <img src={imageUrl} alt="Installation preview" className="install-form-preview" />
                      </div>
                    )}
                  </div>
                </div>
                <div className="form-actions">
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => setEditingItem(null)}
                  >
                    Cancel
                  </button>
                  <button className="btn btn-primary" disabled={uploading}>
                    Save Installation Photo
                  </button>
                </div>
              </form>
            )}

            <div className="admin-install-grid">
              {filteredGallery.map((item) => (
                <article className="panel admin-install-card" key={item.id}>
                  <img src={item.image_url} alt={item.title} />
                  <div className="admin-install-body">
                    <span className="status">{item.category}</span>
                    <strong>{item.title}</strong>
                    <small>{[item.capacity, item.location].filter(Boolean).join(' · ')}</small>
                    <p>{item.description}</p>
                    <div className="row-actions">
                      <button type="button" className="text-btn" onClick={() => openEdit(item)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-btn danger"
                        onClick={() => deleteItem(item)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Package / Capacity</th>
                <th>Address & Details</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.customer_name}</strong>
                  </td>
                  <td>{r.phone}</td>
                  <td>{r.capacity || '-'}</td>
                  <td>
                    {r.address}
                    {r.details && <small>{r.details}</small>}
                  </td>
                  <td>
                    <select
                      className="status-select"
                      value={r.status || 'New Request'}
                      onChange={(e) => updateRequest(r.id, e.target.value)}
                    >
                      {[
                        'New Request',
                        'Site Survey',
                        'Scheduled',
                        'In Progress',
                        'Completed',
                        'Cancelled'
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-btn danger"
                      onClick={() => deleteRequest(r.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {requests.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-cell">
                    No customer installation requests yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminQR({ settings }: { settings: SiteSettings }) {
  const defaultCatalogUrl = `${(settings.public_url || window.location.origin).replace(/\/$/, '')}/products`;
  const [targetUrl, setTargetUrl] = useState(defaultCatalogUrl);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    setTargetUrl(`${(settings.public_url || window.location.origin).replace(/\/$/, '')}/products`);
  }, [settings.public_url]);

  useEffect(() => {
    if (!targetUrl) return;
    QRCode.toDataURL(targetUrl, {
      width: 520,
      margin: 2,
      color: { dark: '#10281d', light: '#ffffff' }
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [targetUrl]);

  const downloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = 'salman-products-qr-code.png';
    link.click();
  };

  return (
    <div className="admin-content">
      <div className="admin-heading no-print">
        <div>
          <h1>Printable Website QR Code</h1>
          <p>
            When anyone scans this QR code with their phone, it opens all website products organized
            by category so they can browse and choose easily.
          </p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-soft" onClick={downloadPng}>
            <Download size={16} /> Download PNG
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={16} /> Print QR Poster
          </button>
        </div>
      </div>

      <div className="qr-workspace">
        <div className="panel qr-controls no-print">
          <h3>QR Code Link Settings</h3>
          <label>
            Destination URL (All Products Catalog)
            <input
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://yourdomain.com/products"
            />
          </label>
          <small className="qr-hint">
            Tip: For customers scanning on phones in your shop, set this to your live website domain
            (or your computer&apos;s local Wi-Fi IP, e.g. <code>http://192.168.1.10:5173/products</code>)
            instead of <code>localhost</code>. You can also save your default Public URL in Settings.
          </small>
        </div>

        <div className="panel qr-poster" id="printable-qr-poster">
          <div className="qr-poster-brand">
            <span className="brand-mark has-logo">
              <img
                src={resolveLogoUrl(settings.logo_url)}
                alt={settings.company_name || 'Logo'}
                className="brand-logo-img"
              />
            </span>
            <div>
              <strong>{settings.company_name || 'Salman Solar & Electronics'}</strong>
              <small>{settings.tagline || 'Solar & Electronics'}</small>
            </div>
          </div>

          <h2>Scan to Browse All Products</h2>
          <p>
            Point your phone camera at this QR code to view all solar panels, inverters, lithium
            batteries &amp; electronics, compare prices, and order easily.
          </p>

          <div className="qr-frame">
            {qrDataUrl && <img src={qrDataUrl} alt="Website Products QR Code" />}
          </div>

          <div className="qr-url-pill">{targetUrl}</div>

          <div className="qr-poster-footer">
            <span>{settings.phone || '03052617230'}</span>
            <span>·</span>
            <span>{settings.address || 'Pashat Bazar, Tehsile Salarazi, Distric Bajaur'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminOrders({ onNotify }: { onNotify?: AdminNotify }) {
  const [categoryTab, setCategoryTab] = useState<'website' | 'installations' | 'pos'>('website');
  const [orders, setOrders] = useState<any[]>([]);
  const [installations, setInstallations] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);

  const loadAll = useCallback(() => {
    Promise.all([
      api('/api/admin/orders'),
      api('/api/admin/installations'),
      api('/api/admin/sales')
    ])
      .then(([o, i, s]) => {
        setOrders(o || []);
        setInstallations(i || []);
        setSales(s || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateOrderStatus = async (id: number, status: string) => {
    await api(`/api/admin/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
    setOrders((v) => v.map((o) => (o.id === id ? { ...o, status } : o)));
    onNotify?.('Done! Order status updated.');
  };

  const updateInstallStatus = async (id: number, status: string) => {
    const item = installations.find((x) => x.id === id);
    await api(`/api/admin/installations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...item, status })
    });
    setInstallations((v) => v.map((x) => (x.id === id ? { ...x, status } : x)));
    onNotify?.('Done! Installation status updated.');
  };

  const deleteInstall = async (id: number) => {
    if (!confirm('Delete this installation request?')) return;
    await api(`/api/admin/installations/${id}`, { method: 'DELETE' });
    setInstallations((v) => v.filter((x) => x.id !== id));
    onNotify?.('Done! Installation request deleted.');
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Orders &amp; Installation Requests</h1>
          <p>Separate categories for Website Orders, Installation Orders, and POS Counter Sales</p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className={`btn ${categoryTab === 'website' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setCategoryTab('website')}
          >
            Website Orders ({orders.length})
          </button>
          <button
            type="button"
            className={`btn ${categoryTab === 'installations' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setCategoryTab('installations')}
          >
            Installation Requests ({installations.length})
          </button>
          <button
            type="button"
            className={`btn ${categoryTab === 'pos' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setCategoryTab('pos')}
          >
            POS Counter Sales ({sales.length})
          </button>
        </div>
      </div>

      {categoryTab === 'website' && (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Source</th>
                <th>Total</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><strong>{o.order_number}</strong></td>
                  <td>
                    {o.customer_name || o.customer_name_db || 'Guest'}
                    <small>{o.phone}</small>
                  </td>
                  <td>{o.source}</td>
                  <td>{money(o.total)}</td>
                  <td>{new Date(o.created_at).toLocaleString()}</td>
                  <td>
                    <select
                      className="status-select"
                      value={o.status}
                      onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                    >
                      {[
                        'Pending',
                        'Confirmed',
                        'Processing',
                        'Shipped',
                        'Ready for Pickup',
                        'Completed',
                        'Cancelled',
                        'Returned'
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-cell">No website orders yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {categoryTab === 'installations' && (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Request #</th>
                <th>Customer</th>
                <th>Package / Capacity</th>
                <th>Address &amp; Details</th>
                <th>Submitted</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {installations.map((r) => (
                <tr key={r.id}>
                  <td><strong>INST-{r.id}</strong></td>
                  <td>
                    <strong>{r.customer_name}</strong>
                    <small>{r.phone}</small>
                  </td>
                  <td><span className="status">{r.capacity || 'Custom'}</span></td>
                  <td>
                    {r.address}
                    {r.details && <small>{r.details}</small>}
                  </td>
                  <td>{r.created_at ? new Date(r.created_at).toLocaleString() : '-'}</td>
                  <td>
                    <select
                      className="status-select"
                      value={r.status || 'New Request'}
                      onChange={(e) => updateInstallStatus(r.id, e.target.value)}
                    >
                      {[
                        'New Request',
                        'Site Survey',
                        'Scheduled',
                        'In Progress',
                        'Completed',
                        'Cancelled'
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-btn danger"
                      onClick={() => deleteInstall(r.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {installations.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    No customer installation requests submitted yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {categoryTab === 'pos' && (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bill #</th>
                <th>Customer</th>
                <th>Payment</th>
                <th>Items</th>
                <th>Total</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.sale_number}</strong></td>
                  <td>
                    {s.customer_name || 'Walk-in Customer'}
                    {s.customer_phone && <small>{s.customer_phone}</small>}
                  </td>
                  <td>{s.payment_method}</td>
                  <td>{s.item_count}</td>
                  <td><strong>{money(s.total)}</strong></td>
                  <td>{new Date(s.created_at).toLocaleString()}</td>
                </tr>
              ))}
              {sales.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-cell">No POS counter sales yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminSales({
  products,
  settings,
  refresh,
  onNotify
}: {
  products: Product[];
  settings: SiteSettings;
  refresh: () => Promise<void>;
  onNotify?: AdminNotify;
}) {
  const [view, setView] = useState<'create' | 'history'>('create');
  const [customers, setCustomers] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [productQty, setProductQty] = useState<number>(1);
  const [items, setItems] = useState<
    Array<{ product_id: number; name: string; sku: string; stock: number; price: number; quantity: number }>
  >([]);
  const [discount, setDiscount] = useState<string>('0');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [reference, setReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [invoice, setInvoice] = useState<any>(null);

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const loadSales = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    if (statusFilter !== 'All') params.set('payment_status', statusFilter);
    const qs = params.toString();
    const list = await api(`/api/admin/sales${qs ? `?${qs}` : ''}`).catch(() => []);
    setSales(list || []);
  }, [search, fromDate, toDate, statusFilter]);

  useEffect(() => {
    api('/api/admin/customers')
      .then((c) => setCustomers(c || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discountVal = Math.max(0, Number(discount || 0));
  const grandTotal = Math.max(0, Number((subtotal - discountVal).toFixed(2)));
  const paidVal =
    paidAmount.trim() === ''
      ? grandTotal
      : Math.max(0, Math.min(grandTotal, Number(paidAmount || 0)));
  const remainingVal = Math.max(0, Number((grandTotal - paidVal).toFixed(2)));

  const addProductItem = () => {
    const pid = Number(selectedProductId);
    const p = products.find((x) => x.id === pid);
    if (!p) return;
    if (p.stock < 1) {
      setError(`${p.name} is out of stock.`);
      return;
    }
    setError('');
    const qty = Math.max(1, Math.min(Number(productQty || 1), p.stock));
    const unitPrice = Number(p.discount_price || p.selling_price || 0);
    setItems((prev) => {
      const existing = prev.find((i) => i.product_id === p.id);
      if (existing) {
        return prev.map((i) =>
          i.product_id === p.id
            ? { ...i, quantity: Math.min(i.quantity + qty, p.stock) }
            : i
        );
      }
      return [
        ...prev,
        {
          product_id: p.id,
          name: p.name,
          sku: p.sku || '',
          stock: p.stock,
          price: unitPrice,
          quantity: qty
        }
      ];
    });
    setSelectedProductId('');
    setProductQty(1);
  };

  const updateItemQty = (productId: number, qty: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.product_id === productId
          ? { ...i, quantity: Math.max(1, Math.min(qty || 1, i.stock)) }
          : i
      )
    );
  };

  const updateItemPrice = (productId: number, price: number) => {
    setItems((prev) =>
      prev.map((i) => (i.product_id === productId ? { ...i, price: Math.max(0, price || 0) } : i))
    );
  };

  const removeItem = (productId: number) => {
    setItems((prev) => prev.filter((i) => i.product_id !== productId));
  };

  const createInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!items.length) {
      setError('Add at least one product to create a sales invoice.');
      return;
    }
    if (paidAmount.trim() !== '' && Number(paidAmount) > grandTotal) {
      setError('Initial paid amount cannot exceed the grand total.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const created = await api('/api/admin/sales', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: selectedCustomerId ? Number(selectedCustomerId) : null,
          customer_name: selectedCustomerId ? '' : walkinName.trim(),
          phone: selectedCustomerId ? '' : walkinPhone.trim(),
          items: items.map((i) => ({
            product_id: i.product_id,
            quantity: i.quantity,
            price: i.price
          })),
          discount: discountVal,
          paid_amount: paidVal,
          payment_method: paymentMethod,
          reference: reference.trim(),
          notes: notes.trim()
        })
      });
      setInvoice(created);
      setItems([]);
      setSelectedCustomerId('');
      setWalkinName('');
      setWalkinPhone('');
      setDiscount('0');
      setPaidAmount('');
      setReference('');
      setNotes('');
      await refresh();
      await loadSales();
      onNotify?.(`Sales invoice ${created.sale_number} created!`);
    } catch (err: any) {
      setError(err.message || 'Could not create sales invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  const openInvoice = async (id: number) => {
    try {
      const full = await api(`/api/admin/sales/${id}`);
      setInvoice(full);
    } catch (err: any) {
      setError(err.message || 'Could not load invoice details.');
    }
  };

  const statusBadgeClass = (status?: string) => {
    const s = String(status || '').toLowerCase();
    if (s === 'paid') return 'pay-badge paid';
    if (s === 'partial') return 'pay-badge partial';
    return 'pay-badge unpaid';
  };

  return (
    <div className="admin-content">
      <div className="admin-heading no-print">
        <div>
          <h1>Sales Management</h1>
          <p>Create customer sales invoices, print bills, and track sales history</p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className={`btn ${view === 'create' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setView('create')}
          >
            <Plus size={15} /> New Sales Invoice
          </button>
          <button
            type="button"
            className={`btn ${view === 'history' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setView('history')}
          >
            <FileSpreadsheet size={15} /> Sales History ({sales.length})
          </button>
        </div>
      </div>

      {invoice && (
        <div className="panel pos-receipt" id="printable-sales-invoice">
          <div className="pos-receipt-head no-print">
            <strong>Sales Invoice — {invoice.sale_number}</strong>
            <div className="admin-head-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                <Printer size={14} /> Print Invoice
              </button>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setInvoice(null)}>
                Close
              </button>
            </div>
          </div>
          <div className="pos-receipt-paper invoice-paper">
            <div className="pos-receipt-brand">
              <img
                src={resolveLogoUrl(settings.logo_url)}
                alt={settings.company_name || 'Logo'}
                className="pos-receipt-logo"
              />
              <strong>{settings.company_name || 'Salman Solar & Electronics'}</strong>
              {settings.tagline && <small>{settings.tagline}</small>}
              <small>
                Phone: {settings.phone || '03052617230'} · Email: {settings.email || 'salmansolarandelectronics@gmail.com'}
              </small>
              {settings.address && <small>{settings.address}</small>}
            </div>
            <div className="pos-receipt-meta">
              <span>Invoice #: <strong>{invoice.sale_number}</strong></span>
              <span>
                Date:{' '}
                <strong>
                  {new Date(invoice.created_at).toLocaleDateString('en-PK', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  })}
                </strong>
              </span>
              <span>Customer: <strong>{invoice.customer_name || 'Walk-in Customer'}</strong></span>
              <span>Phone: <strong>{invoice.phone || invoice.customer_phone || '-'}</strong></span>
              <span>Payment Method: <strong>{invoice.payment_method}</strong></span>
              <span>
                Payment Status:{' '}
                <span className={statusBadgeClass(invoice.payment_status)}>
                  {invoice.payment_status || 'Paid'}
                </span>
              </span>
            </div>
            <table className="pos-receipt-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th>Line Total</th>
                </tr>
              </thead>
              <tbody>
                {(invoice.items || []).map((i: any, idx: number) => (
                  <tr key={idx}>
                    <td>
                      {i.name}
                      {i.sku ? ` (${i.sku})` : ''}
                    </td>
                    <td>{i.quantity}</td>
                    <td>{money(i.price)}</td>
                    <td>{money(Number(i.price) * Number(i.quantity))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pos-receipt-totals">
              <div><span>Subtotal</span><strong>{money(invoice.subtotal)}</strong></div>
              {Number(invoice.discount || 0) > 0 && (
                <div><span>Discount</span><strong>-{money(invoice.discount)}</strong></div>
              )}
              <div className="grand"><span>Grand Total</span><strong>{money(invoice.total)}</strong></div>
              <div><span>Paid Amount</span><strong>{money(invoice.paid_amount ?? invoice.total)}</strong></div>
              <div>
                <span>Remaining Balance</span>
                <strong>{money(invoice.remaining_balance ?? 0)}</strong>
              </div>
            </div>
            {invoice.notes && (
              <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 10 }}>Notes: {invoice.notes}</p>
            )}
            <div className="pos-receipt-footer">
              Thank you for choosing {settings.company_name || 'Salman Solar & Electronics'}!
            </div>
          </div>
        </div>
      )}

      {view === 'create' ? (
        <form className="sales-layout no-print" onSubmit={createInvoice}>
          <div className="panel" style={{ padding: 18 }}>
            <h3 style={{ marginTop: 0 }}>1. Customer &amp; Products</h3>
            <div className="form-grid" style={{ marginBottom: 14 }}>
              <label>
                Select Existing Customer
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                >
                  <option value="">Walk-in / New Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              {!selectedCustomerId && (
                <>
                  <label>
                    Customer Name (optional)
                    <input
                      value={walkinName}
                      onChange={(e) => setWalkinName(e.target.value)}
                      placeholder="Walk-in Customer"
                    />
                  </label>
                  <label>
                    Customer Phone (optional)
                    <input
                      value={walkinPhone}
                      onChange={(e) => setWalkinPhone(formatPakPhone(e.target.value))}
                      placeholder="03XXXXXXXXX"
                    />
                  </label>
                </>
              )}
            </div>

            <div className="form-grid" style={{ alignItems: 'end', marginBottom: 14 }}>
              <label style={{ gridColumn: 'span 1' }}>
                Select Product
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                >
                  <option value="">Choose a product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.stock < 1}>
                      {p.name} — {money(p.discount_price || p.selling_price)} (Stock: {p.stock})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Quantity
                <input
                  type="number"
                  min={1}
                  value={productQty}
                  onChange={(e) => setProductQty(Math.max(1, Number(e.target.value || 1)))}
                />
              </label>
              <button
                type="button"
                className="btn btn-primary"
                onClick={addProductItem}
                disabled={!selectedProductId}
              >
                <Plus size={15} /> Add Item
              </button>
            </div>

            <div className="table-wrap sales-items-table">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Unit Price</th>
                    <th>Quantity</th>
                    <th>Total</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.product_id}>
                      <td>
                        <strong>{item.name}</strong>
                        <small>In stock: {item.stock}</small>
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          value={item.price}
                          onChange={(e) => updateItemPrice(item.product_id, Number(e.target.value))}
                        />
                      </td>
                      <td>
                        <div className="qty pos-qty">
                          <button
                            type="button"
                            onClick={() => updateItemQty(item.product_id, item.quantity - 1)}
                          >
                            <Minus size={12} />
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateItemQty(item.product_id, item.quantity + 1)}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </td>
                      <td><strong>{money(item.price * item.quantity)}</strong></td>
                      <td>
                        <button
                          type="button"
                          className="text-btn danger"
                          onClick={() => removeItem(item.product_id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!items.length && (
                    <tr>
                      <td colSpan={5} className="empty-cell">
                        Select a product above and click Add Item to build the invoice.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <aside className="panel" style={{ padding: 18 }}>
            <h3 style={{ marginTop: 0 }}>2. Invoice Summary &amp; Payment</h3>
            <div className="pos-bill-inputs">
              <label>
                Discount (Rs)
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </label>
              <label>
                Payment Method
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="JazzCash">JazzCash</option>
                  <option value="Easypaisa">Easypaisa</option>
                  <option value="Card">Card</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label>
                Paid Amount (blank = full)
                <input
                  type="number"
                  min={0}
                  max={grandTotal}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder={String(grandTotal)}
                />
              </label>
              <label>
                Reference #
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Optional ref"
                />
              </label>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, marginBottom: 12 }}>
              Invoice Notes (optional)
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Warranty / delivery / payment terms"
                style={{ height: 36, border: '1px solid var(--line)', borderRadius: 5, padding: '0 10px' }}
              />
            </label>
            <div className="pos-summary-line">
              <span>Subtotal</span>
              <strong>{money(subtotal)}</strong>
            </div>
            <div className="pos-summary-line">
              <span>Discount</span>
              <strong>-{money(discountVal)}</strong>
            </div>
            <div className="pos-summary-line grand">
              <span>Grand Total</span>
              <strong>{money(grandTotal)}</strong>
            </div>
            <div className="pos-summary-line">
              <span>Initial Paid</span>
              <strong>{money(paidVal)}</strong>
            </div>
            <div className="pos-summary-line">
              <span>Remaining Balance</span>
              <strong style={{ color: remainingVal > 0 ? '#b83232' : 'var(--green)' }}>
                {money(remainingVal)}
              </strong>
            </div>
            {error && <div className="form-error" style={{ marginTop: 10 }}>{error}</div>}
            <button
              type="submit"
              className="btn btn-primary full"
              style={{ marginTop: 14 }}
              disabled={submitting || !items.length}
            >
              {submitting ? 'Saving Invoice...' : 'Save & Generate Invoice'}
            </button>
          </aside>
        </form>
      ) : (
        <div className="panel table-wrap no-print">
          <div className="expense-filter-bar">
            <label className="search-box" style={{ flex: 1, minWidth: 200 }}>
              <Search size={15} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice #, customer, phone, method..."
              />
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              title="From date"
              style={{ height: 40, border: '1px solid var(--line)', borderRadius: 6, padding: '0 10px' }}
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              title="To date"
              style={{ height: 40, border: '1px solid var(--line)', borderRadius: 6, padding: '0 10px' }}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="All">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>
          <table>
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.sale_number}</strong>
                    <small>{s.source}</small>
                  </td>
                  <td>{new Date(s.created_at).toLocaleDateString()}</td>
                  <td>
                    {s.customer_name || 'Walk-in Customer'}
                    {s.customer_phone && <small>{s.customer_phone}</small>}
                  </td>
                  <td>{s.item_count}</td>
                  <td><strong>{money(s.total)}</strong></td>
                  <td>{money(s.paid_amount)}</td>
                  <td>{money(s.remaining_balance)}</td>
                  <td>
                    <span className={statusBadgeClass(s.payment_status)}>{s.payment_status}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => openInvoice(s.id)}
                    >
                      <Printer size={13} /> Invoice
                    </button>
                  </td>
                </tr>
              ))}
              {!sales.length && (
                <tr>
                  <td colSpan={9} className="empty-cell">No sales records match your filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminPayments({ onNotify }: { onNotify?: AdminNotify }) {
  const [sales, setSales] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [method, setMethod] = useState<string>('Cash');
  const [paymentDate, setPaymentDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadData = useCallback(async () => {
    const payParams = new URLSearchParams();
    if (search.trim()) payParams.set('search', search.trim());
    if (methodFilter !== 'All') payParams.set('method', methodFilter);
    if (fromDate) payParams.set('from', fromDate);
    if (toDate) payParams.set('to', toDate);
    const qs = payParams.toString();

    const [saleRows, orderRows, customerRows, paymentRows] = await Promise.all([
      api('/api/admin/sales').catch(() => []),
      api('/api/admin/orders').catch(() => []),
      api('/api/admin/customers').catch(() => []),
      api(`/api/admin/payments${qs ? `?${qs}` : ''}`).catch(() => [])
    ]);
    setSales(Array.isArray(saleRows) ? saleRows : []);
    setOrders(Array.isArray(orderRows) ? orderRows : []);
    setCustomers(Array.isArray(customerRows) ? customerRows : []);
    setPayments(Array.isArray(paymentRows) ? paymentRows : []);
  }, [search, methodFilter, fromDate, toDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const parsedTarget = useMemo(() => {
    if (!selectedTarget) return null;
    if (selectedTarget === 'walkin') {
      return { kind: 'walkin' as const, label: 'Walk-in / General Payment', row: null as any };
    }
    const [kind, rawId] = selectedTarget.split(':');
    if (kind === 'sale') {
      const row = sales.find((s) => String(s.id) === rawId) || null;
      return row ? { kind: 'sale' as const, label: row.sale_number, row } : null;
    }
    if (kind === 'order') {
      const row = orders.find((o) => String(o.id) === rawId) || null;
      return row ? { kind: 'order' as const, label: row.order_number || `ORD-${row.id}`, row } : null;
    }
    if (kind === 'customer') {
      const row = customers.find((c) => String(c.id) === rawId) || null;
      return row ? { kind: 'customer' as const, label: row.name, row } : null;
    }
    return null;
  }, [selectedTarget, sales, orders, customers]);

  const totals = useMemo(() => {
    const bills = [...sales, ...orders];
    const invoiced = bills.reduce((sum, b) => sum + Number(b.total || 0), 0);
    const paidFromPayments = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const remaining = bills.reduce((sum, b) => sum + Number(b.remaining_balance ?? b.total ?? 0), 0);
    return { invoiced, paid: paidFromPayments, remaining };
  }, [sales, orders, payments]);

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedTarget) {
      setError('Please select a sales invoice, website order, or customer.');
      return;
    }
    const amt = Number(amount || 0);
    if (!amt || amt <= 0) {
      setError('Enter a payment amount greater than 0.');
      return;
    }
    if (
      (parsedTarget.kind === 'sale' || parsedTarget.kind === 'order') &&
      amt > Number(parsedTarget.row.remaining_balance ?? parsedTarget.row.total ?? 0) + 0.01
    ) {
      setError(
        `Amount cannot exceed remaining balance (${money(
          parsedTarget.row.remaining_balance ?? parsedTarget.row.total
        )}).`
      );
      return;
    }

    setSubmitting(true);
    setError('');
    setMsg('');
    try {
      const payload: Record<string, any> = {
        amount: amt,
        method,
        payment_date: paymentDate,
        reference: reference.trim(),
        notes: notes.trim()
      };
      if (parsedTarget.kind === 'sale') {
        payload.sale_id = parsedTarget.row.id;
        payload.customer_id = parsedTarget.row.customer_id || null;
      } else if (parsedTarget.kind === 'order') {
        payload.order_id = parsedTarget.row.id;
        payload.customer_id = parsedTarget.row.customer_id || null;
      } else if (parsedTarget.kind === 'customer') {
        payload.customer_id = parsedTarget.row.id;
      }

      const res = await api('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setMsg(
        parsedTarget.kind === 'sale' || parsedTarget.kind === 'order'
          ? `Recorded ${money(amt)} (${method}) for ${parsedTarget.label}. Remaining balance: ${money(
              res.remaining_balance ?? 0
            )}.`
          : `Recorded ${money(amt)} (${method}) for ${parsedTarget.label}.`
      );
      onNotify?.(`Payment recorded for ${parsedTarget.label}!`);
      setAmount('');
      setReference('');
      setNotes('');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Could not record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Payment Management</h1>
          <p>Record partial or full payments for sales invoices, website orders, or customers</p>
        </div>
      </div>

      <div className="stats-grid" style={{ marginBottom: 18 }}>
        <div className="panel stat-card">
          <small>Total Invoices &amp; Orders</small>
          <strong>{money(totals.invoiced)}</strong>
        </div>
        <div className="panel stat-card">
          <small>Total Paid Amount</small>
          <strong style={{ color: 'var(--green)' }}>{money(totals.paid)}</strong>
        </div>
        <div className="panel stat-card">
          <small>Remaining Balance</small>
          <strong style={{ color: totals.remaining > 0 ? '#b83232' : 'var(--green)' }}>
            {money(totals.remaining)}
          </strong>
        </div>
        <div className="panel stat-card">
          <small>Payment Entries</small>
          <strong>{payments.length}</strong>
        </div>
      </div>

      <form className="panel" style={{ padding: 18, marginBottom: 18 }} onSubmit={submitPayment}>
        <h3 style={{ marginTop: 0 }}>Record Customer Payment</h3>
        <div className="form-grid">
          <label>
            Invoice / Order / Customer
            <select
              value={selectedTarget}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedTarget(val);
                setError('');
                const [kind, rawId] = val.split(':');
                const found =
                  kind === 'sale'
                    ? sales.find((s) => String(s.id) === rawId)
                    : kind === 'order'
                      ? orders.find((o) => String(o.id) === rawId)
                      : null;
                const rem = found ? Number(found.remaining_balance ?? found.total ?? 0) : 0;
                setAmount(rem > 0 ? String(rem) : '');
              }}
              required
            >
              <option value="">Select invoice, website order, or customer...</option>
              {sales.length > 0 && (
                <optgroup label="Sales Invoices">
                  {sales.map((s) => (
                    <option key={`sale-${s.id}`} value={`sale:${s.id}`}>
                      {s.sale_number} · {s.customer_name || 'Walk-in'} · Total: {money(s.total)} ·
                      Remaining: {money(s.remaining_balance)} ({s.payment_status})
                    </option>
                  ))}
                </optgroup>
              )}
              {orders.length > 0 && (
                <optgroup label="Website Orders">
                  {orders.map((o) => {
                    const rem = Number(o.remaining_balance ?? o.total ?? 0);
                    return (
                      <option key={`order-${o.id}`} value={`order:${o.id}`}>
                        {o.order_number || `ORD-${o.id}`} · {o.customer_name || 'Customer'} · Total:{' '}
                        {money(o.total)} · Remaining: {money(rem)} ({o.status})
                      </option>
                    );
                  })}
                </optgroup>
              )}
              {customers.length > 0 && (
                <optgroup label="Direct Customer Payment">
                  {customers.map((c) => (
                    <option key={`cust-${c.id}`} value={`customer:${c.id}`}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Other">
                <option value="walkin">Walk-in / General Receipt</option>
              </optgroup>
            </select>
          </label>
          <label>
            Payment Amount (Rs)
            <input
              type="number"
              min={1}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter partial or full amount"
              required
            />
          </label>
          <label>
            Payment Method
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="JazzCash">JazzCash</option>
              <option value="Easypaisa">Easypaisa</option>
              <option value="Card">Card</option>
              <option value="Cheque">Cheque</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label>
            Payment Date
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              required
            />
          </label>
          <label>
            Reference / Transaction ID
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Bank ref, slip #, or cheque #"
            />
          </label>
          <label>
            Notes
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment note"
            />
          </label>
        </div>

        {parsedTarget && (parsedTarget.kind === 'sale' || parsedTarget.kind === 'order') && (
          <div className="order-transcript" style={{ width: '100%', marginTop: 12 }}>
            <div>
              <span>{parsedTarget.kind === 'sale' ? 'Invoice Total' : 'Order Total'}</span>
              <strong>{money(parsedTarget.row.total)}</strong>
            </div>
            <div>
              <span>Paid So Far</span>
              <strong>{money(parsedTarget.row.paid_amount || 0)}</strong>
            </div>
            <div>
              <span>Remaining Balance</span>
              <strong
                style={{
                  color: Number(parsedTarget.row.remaining_balance ?? parsedTarget.row.total) > 0
                    ? '#b83232'
                    : 'var(--green)'
                }}
              >
                {money(parsedTarget.row.remaining_balance ?? parsedTarget.row.total)}
              </strong>
            </div>
          </div>
        )}

        <div className="admin-head-actions" style={{ marginTop: 14, flexWrap: 'wrap' }}>
          {parsedTarget &&
            (parsedTarget.kind === 'sale' || parsedTarget.kind === 'order') &&
            Number(parsedTarget.row.remaining_balance ?? parsedTarget.row.total ?? 0) > 0 && (
              <>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() =>
                    setAmount(String(parsedTarget.row.remaining_balance ?? parsedTarget.row.total))
                  }
                >
                  Full Balance ({money(parsedTarget.row.remaining_balance ?? parsedTarget.row.total)})
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() =>
                    setAmount(
                      String(
                        Math.max(
                          1,
                          Math.round(Number(parsedTarget.row.remaining_balance ?? parsedTarget.row.total) / 2)
                        )
                      )
                    )
                  }
                >
                  50% Partial
                </button>
              </>
            )}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={
              submitting ||
              !parsedTarget ||
              ((parsedTarget.kind === 'sale' || parsedTarget.kind === 'order') &&
                Number(parsedTarget.row.remaining_balance ?? parsedTarget.row.total ?? 0) <= 0)
            }
          >
            {submitting ? 'Recording...' : 'Record Payment'}
          </button>
        </div>

        {msg && <div className="form-success" style={{ marginTop: 12 }}>{msg}</div>}
        {error && <div className="form-error" style={{ marginTop: 12 }}>{error}</div>}
      </form>

      <div className="panel table-wrap">
        <div className="expense-filter-bar">
          <label className="search-box" style={{ flex: 1, minWidth: 200 }}>
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, customer, reference..."
            />
          </label>
          <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
            <option value="All">All Methods</option>
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="JazzCash">JazzCash</option>
            <option value="Easypaisa">Easypaisa</option>
            <option value="Card">Card</option>
            <option value="Cheque">Cheque</option>
            <option value="Other">Other</option>
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="From date"
            style={{ height: 40, border: '1px solid var(--line)', borderRadius: 6, padding: '0 10px' }}
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="To date"
            style={{ height: 40, border: '1px solid var(--line)', borderRadius: 6, padding: '0 10px' }}
          />
        </div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Invoice #</th>
              <th>Customer</th>
              <th>Method</th>
              <th>Reference</th>
              <th>Paid Amount</th>
              <th>Invoice Total</th>
              <th>Remaining</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{new Date(p.payment_date || p.created_at).toLocaleDateString()}</td>
                <td><strong>{p.sale_number || p.order_number || '-'}</strong></td>
                <td>
                  {p.customer_name || 'Walk-in Customer'}
                  {p.customer_phone && <small>{p.customer_phone}</small>}
                </td>
                <td>{p.method}</td>
                <td>{p.reference || '-'}</td>
                <td><strong style={{ color: 'var(--green)' }}>{money(p.amount)}</strong></td>
                <td>{p.sale_total !== null && p.sale_total !== undefined ? money(p.sale_total) : p.order_total !== null && p.order_total !== undefined ? money(p.order_total) : '-'}</td>
                <td>{money(p.remaining_balance || 0)}</td>
                <td>
                  <span
                    className={`pay-badge ${
                      (p.sale_payment_status || p.status || 'paid').toLowerCase() === 'partial'
                        ? 'partial'
                        : 'paid'
                    }`}
                  >
                    {p.sale_payment_status || p.status || 'Paid'}
                  </span>
                </td>
              </tr>
            ))}
            {!payments.length && (
              <tr>
                <td colSpan={9} className="empty-cell">No payment records found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminCustomers() {
  const [customers, setCustomers] = useState<any[]>([]);
  useEffect(() => {
    api('/api/admin/customers').then(setCustomers);
  }, []);
  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Customers</h1>
          <p>Customer records and contact details</p>
        </div>
      </div>
      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Address</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>{c.phone}</td>
                <td>{c.email}</td>
                <td>{c.address}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const EXPENSE_CATEGORIES = [
  'Shop Rent',
  'Electricity & Utility Bills',
  'Staff Salaries',
  'Transport & Delivery',
  'Installation Labor & Tools',
  'Marketing & Ads',
  'Equipment Maintenance',
  'Office & Hospitality',
  'Internet & Phone',
  'Other Expense'
];

function AdminExpenses({ onNotify }: { onNotify?: AdminNotify }) {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState('Shop Rent');
  const [customCat, setCustomCat] = useState('');
  const [dateValue, setDateValue] = useState(() => new Date().toISOString().slice(0, 10));
  const [filterCat, setFilterCat] = useState('All');
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'today' | '7d' | 'month' | 'year'>('all');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => api('/api/admin/expenses').then(setExpenses);
  useEffect(() => {
    load();
  }, []);

  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    const category = selectedCat === 'Other Expense' && customCat.trim() ? customCat.trim() : selectedCat;
    await api('/api/admin/expenses', {
      method: 'POST',
      body: JSON.stringify({
        title: f.get('title'),
        category,
        amount: f.get('amount'),
        date: dateValue,
        notes: f.get('notes') || ''
      })
    });
    formEl.reset();
    setCustomCat('');
    setMsg(`Expense recorded under "${category}" for ${dateValue}.`);
    onNotify?.('Done! Expense recorded.');
    load();
  };

  const removeExpense = async (id: number) => {
    if (!confirm('Delete this expense record?')) return;
    await api(`/api/admin/expenses/${id}`, { method: 'DELETE' });
    onNotify?.('Done! Expense deleted.');
    load();
  };

  const filtered = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);
    const yearStr = todayStr.slice(0, 4);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);

    return expenses.filter((x) => {
      const catOk = filterCat === 'All' || x.category === filterCat;
      const d = String(x.date || '');
      const periodOk =
        filterPeriod === 'all'
          ? true
          : filterPeriod === 'today'
          ? d === todayStr
          : filterPeriod === '7d'
          ? d >= sevenDaysAgo
          : filterPeriod === 'month'
          ? d.startsWith(monthStr)
          : d.startsWith(yearStr);
      const q = search.trim().toLowerCase();
      const searchOk = !q || `${x.title} ${x.category} ${x.notes || ''}`.toLowerCase().includes(q);
      return catOk && periodOk && searchOk;
    });
  }, [expenses, filterCat, filterPeriod, search]);

  const filteredTotal = filtered.reduce((s, x) => s + Number(x.amount || 0), 0);

  const exportExpensesCsv = () => {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Title', 'Category', 'Amount (Rs)', 'Date', 'Notes'].map(esc).join(','),
      ...filtered.map((x) => [x.title, x.category, x.amount, x.date, x.notes || ''].map(esc).join(','))
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salman-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Expenses</h1>
          <p>Select expense category from dropdown and filter records easily by date</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-soft" onClick={exportExpensesCsv}>
            <FileSpreadsheet size={15} /> Export Excel (.csv)
          </button>
        </div>
      </div>

      {msg && (
        <div className="form-success">
          <CheckCircle2 size={16} /> <span>{msg}</span>
        </div>
      )}

      <form className="panel admin-form" onSubmit={add}>
        <h3>Add New Expense</h3>
        <div className="form-grid">
          <label>
            Expense Title
            <input name="title" placeholder="e.g. Monthly shop electricity bill" required />
          </label>
          <label>
            Expense Category
            <select value={selectedCat} onChange={(e) => setSelectedCat(e.target.value)}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          {selectedCat === 'Other Expense' && (
            <label>
              Custom Category Name
              <input
                value={customCat}
                onChange={(e) => setCustomCat(e.target.value)}
                placeholder="Type custom expense category"
                required
              />
            </label>
          )}
          <label>
            Amount (Rs)
            <input name="amount" type="number" min="1" step="any" placeholder="0" required />
          </label>
          <label>
            Date
            <input
              type="date"
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
              required
            />
          </label>
          <label>
            Notes (optional)
            <input name="notes" placeholder="Bill # or extra details" />
          </label>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 14 }}>
          <Plus size={15} /> Add Expense
        </button>
      </form>

      <div className="panel table-wrap">
        <div className="expense-filter-bar">
          <label className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses..."
            />
          </label>
          <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            <option value="All">All Categories</option>
            {Array.from(new Set([...EXPENSE_CATEGORIES, ...expenses.map((e) => e.category).filter(Boolean)])).map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              )
            )}
          </select>
          <select value={filterPeriod} onChange={(e) => setFilterPeriod(e.target.value as any)}>
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="month">This Month</option>
            <option value="year">This Year</option>
          </select>
          <div className="expense-total-pill">
            Total ({filtered.length}): <strong>{money(filteredTotal)}</strong>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Date</th>
              <th>Notes</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((x) => (
              <tr key={x.id}>
                <td><strong>{x.title}</strong></td>
                <td><span className="status">{x.category || 'General'}</span></td>
                <td><strong>{money(x.amount)}</strong></td>
                <td>{x.date}</td>
                <td>{x.notes || '-'}</td>
                <td>
                  <button
                    type="button"
                    className="text-btn danger"
                    onClick={() => removeExpense(x.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="empty-cell">
                  No expenses match the selected category or date filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminSettings({
  onSaved,
  onOpenQR,
  onOpenBackup,
  onBack,
  onNotify
}: {
  onSaved: () => void;
  onOpenQR: () => void;
  onOpenBackup: () => void;
  onBack?: () => void;
  onNotify?: AdminNotify;
}) {
  const [form, setForm] = useState<SiteSettings>({
    company_name: '',
    tagline: 'Solar & Electronics',
    owner_name: '',
    logo_url: '',
    public_url: '',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    currency: 'PKR',
    delivery: '500'
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    api('/api/settings').then((s) => {
      setForm({
        company_name: s.company_name || '',
        tagline: s.tagline || 'Solar & Electronics',
        owner_name: s.owner_name || '',
        logo_url: s.logo_url || '',
        public_url: s.public_url || '',
        phone: s.phone || '',
        whatsapp: s.whatsapp || '',
        email: s.email || '',
        address: s.address || '',
        currency: s.currency || 'PKR',
        delivery: s.delivery || '500'
      });
    }).catch((err: any) => setErrMsg(err?.message || 'Unable to load settings'));
  }, []);

  const updateField = (key: keyof SiteSettings, val: string) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const validLogoUrl = isValidMediaUrl(form.logo_url);

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingLogo(true);
    setErrMsg('');
    setSavedMsg('');
    try {
      const uploaded = await uploadMediaFiles(files, 'branding');
      if (uploaded[0]?.url) {
        updateField('logo_url', uploaded[0].url);
        setSavedMsg('Logo uploaded! Click Save Settings & Profile to apply it across the website.');
      }
    } catch (err: any) {
      setErrMsg(err.message || 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const save = async (e: any) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setErrMsg('');
    try {
      const cleanLogo = validLogoUrl ? String(form.logo_url || '').trim() : '';
      const payload = { ...form, logo_url: cleanLogo };
      const updated = await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      if (updated && typeof updated === 'object' && 'company_name' in updated) {
        setForm({
          company_name: updated.company_name || '',
          tagline: updated.tagline || 'Solar & Electronics',
          owner_name: updated.owner_name || '',
          logo_url: updated.logo_url || '',
          public_url: updated.public_url || '',
          phone: updated.phone || '',
          whatsapp: updated.whatsapp || '',
          email: updated.email || '',
          address: updated.address || '',
          currency: updated.currency || 'PKR',
          delivery: updated.delivery || '500'
        });
      }
      await Promise.resolve(onSaved());
      setSavedMsg('Your profile info has been changed. Returning...');
      onNotify?.('Your profile info has been changed.', { returnToMain: true });
    } catch (err: any) {
      setErrMsg(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Website Settings &amp; Shop Profile</h1>
          <p>Edit shop profile, company details, phone, email, logo, and catalog QR settings</p>
        </div>
        <div className="admin-head-actions">
          {onBack && (
            <button type="button" className="btn btn-soft" onClick={onBack}>
              Back
            </button>
          )}
          <button type="button" className="btn btn-soft" onClick={onOpenBackup}>
            <Database size={16} /> Database Backup
          </button>
          <button type="button" className="btn btn-soft" onClick={onOpenQR}>
            <QrCode size={16} /> Printable QR Code
          </button>
        </div>
      </div>

      <form className="panel admin-form" onSubmit={save}>
        {savedMsg && (
          <div className="form-success">
            <CheckCircle2 size={16} /> {savedMsg}
          </div>
        )}
        {errMsg && <div className="form-error">{errMsg}</div>}

        <div className="media-box logo-settings-box">
          <div className="media-box-head">
            <div className="logo-preview-row">
              <span className="brand-mark has-logo">
                <img
                  src={validLogoUrl ? form.logo_url : DEFAULT_LOGO_URL}
                  alt="Website logo"
                  className="brand-logo-img"
                />
              </span>
              <div>
                <strong>Website Logo</strong>
                <small>
                  Upload a PNG, JPG or WebP logo (shown on Website Header, Footer &amp; POS Bills)
                </small>
              </div>
            </div>
            <div className="admin-head-actions">
              <label className="btn btn-primary btn-sm upload-trigger">
                <Upload size={14} /> {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  hidden
                  disabled={uploadingLogo}
                  onChange={uploadLogo}
                />
              </label>
              {form.logo_url && (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => updateField('logo_url', '')}
                >
                  <RotateCcw size={14} /> Reset Default
                </button>
              )}
            </div>
          </div>
          <div className="media-url-row">
            <input
              type="text"
              value={form.logo_url || ''}
              onChange={(e) => updateField('logo_url', e.target.value)}
              placeholder="Or paste logo image URL (https://... or /uploads/...)"
            />
          </div>
        </div>

        <div className="form-grid" style={{ marginTop: 18 }}>
          <label>
            Company / Shop Name
            <input
              value={form.company_name || ''}
              onChange={(e) => updateField('company_name', e.target.value)}
              required
            />
          </label>
          <label>
            Profile / Owner Name
            <input
              value={form.owner_name || ''}
              onChange={(e) => updateField('owner_name', e.target.value)}
              placeholder="e.g. Salman Khan"
            />
          </label>
          <label>
            Tagline
            <input
              value={form.tagline || ''}
              onChange={(e) => updateField('tagline', e.target.value)}
            />
          </label>
          <label>
            Shop Phone Number (shown on Bills &amp; Site)
            <input
              value={form.phone || ''}
              onChange={(e) => updateField('phone', e.target.value)}
              required
            />
          </label>
          <label>
            WhatsApp Number
            <input
              value={form.whatsapp || ''}
              onChange={(e) => updateField('whatsapp', e.target.value)}
            />
          </label>
          <label>
            Shop Email (shown on Bills &amp; Site)
            <input
              type="email"
              value={form.email || ''}
              onChange={(e) => updateField('email', e.target.value)}
              required
            />
          </label>
          <label>
            Shop Address
            <input
              value={form.address || ''}
              onChange={(e) => updateField('address', e.target.value)}
            />
          </label>
          <label>
            Currency
            <select
              value={form.currency || 'PKR'}
              onChange={(e) => updateField('currency', e.target.value)}
            >
              <option>PKR</option>
              <option>USD</option>
            </select>
          </label>
          <label>
            Delivery charge
            <input
              type="number"
              value={form.delivery || '500'}
              onChange={(e) => updateField('delivery', e.target.value)}
            />
          </label>
          <label className="full-field">
            Public Website URL (for Printable QR Code, optional)
            <input
              value={form.public_url || ''}
              onChange={(e) => updateField('public_url', e.target.value)}
              placeholder="e.g. https://salmanelectronics.pk or http://192.168.1.10:5173"
            />
          </label>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 18 }} disabled={uploadingLogo || saving}>
          {saving ? 'Saving...' : 'Save Profile & Settings'}
        </button>
      </form>
    </div>
  );
}

function AdminPOS({
  products,
  categories,
  settings,
  refresh
}: {
  products: Product[];
  categories: Category[];
  settings: SiteSettings;
  refresh: () => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<'register' | 'history'>('register');
  const [selectedCat, setSelectedCat] = useState<'all' | number>('all');
  const [search, setSearch] = useState('');
  const [bill, setBill] = useState<Array<{ product: Product; quantity: number; price: number }>>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [discount, setDiscount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [saleMessage, setSaleMessage] = useState('');
  const [receipt, setReceipt] = useState<any>(null);
  const [sales, setSales] = useState<any[]>([]);

  const loadSales = useCallback(() => {
    api('/api/admin/sales').then(setSales).catch(() => {});
  }, []);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = selectedCat === 'all' || p.category_id === selectedCat;
      const searchOk =
        !q || `${p.name} ${p.sku} ${p.brand} ${p.model}`.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [products, selectedCat, search]);

  const addToBill = (p: Product) => {
    if (p.stock < 1) return;
    setError('');
    setBill((prev) => {
      const existing = prev.find((i) => i.product.id === p.id);
      if (existing) {
        if (existing.quantity >= p.stock) return prev;
        return prev.map((i) =>
          i.product.id === p.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product: p, quantity: 1, price: p.discount_price || p.selling_price }];
    });
  };

  const updateQty = (productId: number, qty: number) => {
    if (qty < 1) {
      setBill((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setBill((prev) =>
      prev.map((i) =>
        i.product.id === productId
          ? { ...i, quantity: Math.min(qty, i.product.stock) }
          : i
      )
    );
  };

  const subtotal = bill.reduce((s, i) => s + i.price * i.quantity, 0);
  const discountAmount = Math.max(0, Number(discount || 0));
  const total = Math.max(0, subtotal - discountAmount);

  const completeSale = async () => {
    if (!bill.length) return;
    if (customerPhone.trim()) {
      const phoneErr = validatePakPhone(customerPhone, false);
      if (phoneErr) {
        setError(phoneErr);
        return;
      }
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await api('/api/admin/pos/sale', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: customerName,
          phone: customerPhone,
          payment_method: paymentMethod,
          discount: discountAmount,
          items: bill.map((i) => ({
            product_id: i.product.id,
            quantity: i.quantity,
            price: i.price
          }))
        })
      });
      setReceipt(result);
      setSaleMessage(
        `Sale completed successfully! Bill ${result.sale_number} for ${money(result.total)} (${result.payment_method}) has been saved, stock has been updated, and your printable bill is ready below.`
      );
      setBill([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscount('');
      await refresh();
      loadSales();
    } catch (err: any) {
      setError(err.message || 'Could not complete sale');
    } finally {
      setSubmitting(false);
    }
  };

  const openSavedReceipt = async (saleId: number) => {
    const full = await api(`/api/admin/sales/${saleId}`);
    setSaleMessage('');
    setReceipt(full);
  };

  return (
    <div className="admin-content">
      <div className="admin-heading no-print">
        <div>
          <h1>POS — Counter Billing</h1>
          <p>Fast walk-in shop sales with automatic stock deduction and printable receipts</p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className={`btn ${subTab === 'register' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('register')}
          >
            <CreditCard size={15} /> Counter Register
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'history' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('history')}
          >
            <ReceiptText size={15} /> Sales History ({sales.length})
          </button>
        </div>
      </div>

      {saleMessage && (
        <div className="form-success no-print">
          <CheckCircle2 size={18} />
          <span>{saleMessage}</span>
        </div>
      )}

      {receipt && (
        <div className="panel pos-receipt" id="printable-pos-receipt">
          <div className="pos-receipt-head no-print">
            <strong>Official Shop Bill — {receipt.sale_number}</strong>
            <div className="admin-head-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                <Printer size={14} /> Print Bill
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => {
                  setReceipt(null);
                  setSaleMessage('');
                }}
              >
                New Sale
              </button>
            </div>
          </div>
          <div className="pos-receipt-paper">
            <div className="pos-receipt-brand">
              <img
                src={resolveLogoUrl(settings.logo_url)}
                alt={settings.company_name || 'Logo'}
                className="pos-receipt-logo"
              />
              <strong>{settings.company_name || 'Salman Solar & Electronics'}</strong>
              {settings.tagline && <small>{settings.tagline}</small>}
              <small>
                Shop Phone: {settings.phone || '03052617230'} · Email:{' '}
                {settings.email || 'salmansolarandelectronics@gmail.com'}
              </small>
              {settings.address && <small>{settings.address}</small>}
            </div>
            <div className="pos-receipt-meta">
              <span>Bill #: <strong>{receipt.sale_number}</strong></span>
              <span>
                Date:{' '}
                <strong>
                  {new Date(receipt.created_at).toLocaleDateString('en-PK', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  })}
                </strong>
              </span>
              <span>
                Time:{' '}
                <strong>
                  {new Date(receipt.created_at).toLocaleTimeString('en-PK', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit'
                  })}
                </strong>
              </span>
              <span>Payment: <strong>{receipt.payment_method}</strong></span>
              <span>
                Customer: <strong>{receipt.customer_name || 'Walk-in Customer'}</strong>
              </span>
              <span>
                Customer Phone: <strong>{receipt.phone || receipt.customer_phone || '-'}</strong>
              </span>
            </div>
            <table className="pos-receipt-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {(receipt.items || []).map((i: any, idx: number) => (
                  <tr key={idx}>
                    <td>{i.name}</td>
                    <td>{i.quantity}</td>
                    <td>{money(i.price)}</td>
                    <td>{money(i.price * i.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pos-receipt-totals">
              <div><span>Subtotal</span><strong>{money(receipt.subtotal)}</strong></div>
              {Number(receipt.discount || 0) > 0 && (
                <div><span>Discount</span><strong>-{money(receipt.discount)}</strong></div>
              )}
              <div className="grand"><span>Total Bill Paid</span><strong>{money(receipt.total)}</strong></div>
            </div>
            <div className="pos-receipt-footer">
              Thank you for your business! For support call {settings.phone || '03052617230'} or
              email {settings.email || 'salmansolarandelectronics@gmail.com'}.
            </div>
          </div>
        </div>
      )}

      {subTab === 'register' ? (
        <div className="pos-layout no-print">
          <div className="pos-catalog">
            <div className="pos-filter-bar">
              <label className="search-box">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product by name, SKU, brand..."
                />
              </label>
              <div className="pos-cat-pills">
                <button
                  type="button"
                  className={`pos-pill ${selectedCat === 'all' ? 'active' : ''}`}
                  onClick={() => setSelectedCat('all')}
                >
                  All
                </button>
                {categories.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    className={`pos-pill ${selectedCat === c.id ? 'active' : ''}`}
                    onClick={() => setSelectedCat(c.id)}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="pos-prod-grid">
              {filteredProducts.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className={`panel pos-prod-card ${p.stock < 1 ? 'out' : ''}`}
                  disabled={p.stock < 1}
                  onClick={() => addToBill(p)}
                >
                  <img src={p.images?.[0] || FALLBACK_IMG} alt={p.name} />
                  <div className="pos-prod-info">
                    <strong>{p.name}</strong>
                    <small>{p.category || p.brand || 'Product'}</small>
                    <div className="pos-prod-bottom">
                      <b>{money(p.discount_price || p.selling_price)}</b>
                      <span className={`stock-pill ${p.stock <= 0 ? 'out' : p.stock <= p.min_stock ? 'low' : ''}`}>
                        {p.stock > 0 ? `${p.stock} in stock` : 'Out'}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <aside className="panel pos-bill">
            <div className="pos-bill-head">
              <strong>Current Bill</strong>
              <small>{bill.reduce((n, i) => n + i.quantity, 0)} items</small>
            </div>

            <div className="pos-customer-fields">
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer Name (optional)"
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(formatPakPhone(e.target.value))}
                placeholder="03XXXXXXXXX or +923..."
              />
            </div>

            <div className="pos-bill-items">
              {bill.map((i) => (
                <div className="pos-bill-row" key={i.product.id}>
                  <div className="pos-bill-name">
                    <strong>{i.product.name}</strong>
                    <small>{money(i.price)} each</small>
                  </div>
                  <div className="qty pos-qty">
                    <button type="button" onClick={() => updateQty(i.product.id, i.quantity - 1)}>
                      <Minus size={13} />
                    </button>
                    <span>{i.quantity}</span>
                    <button type="button" onClick={() => updateQty(i.product.id, i.quantity + 1)}>
                      <Plus size={13} />
                    </button>
                  </div>
                  <b className="pos-line-total">{money(i.price * i.quantity)}</b>
                  <button
                    type="button"
                    className="icon-mini danger"
                    onClick={() => updateQty(i.product.id, 0)}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              {bill.length === 0 && (
                <div className="pos-bill-empty">
                  Click any product on the left to add it to this counter bill.
                </div>
              )}
            </div>

            <div className="pos-bill-footer">
              <div className="pos-bill-inputs">
                <label>
                  Discount (Rs)
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    value={discount}
                    onChange={(e) => {
                      const cleaned = e.target.value
                        .replace(/[^0-9.]/g, '')
                        .replace(/^0+(?=\d)/, '');
                      setDiscount(cleaned);
                    }}
                  />
                </label>
                <label>
                  Payment Method
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    <option>Cash</option>
                    <option>Bank Transfer</option>
                    <option>Card</option>
                    <option>Easypaisa / JazzCash</option>
                  </select>
                </label>
              </div>
              {error && <div className="form-error">{error}</div>}
              <div className="pos-summary-line">
                <span>Subtotal</span>
                <strong>{money(subtotal)}</strong>
              </div>
              <div className="pos-summary-line grand">
                <span>Payable Total</span>
                <strong>{money(total)}</strong>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-lg full"
                disabled={!bill.length || submitting}
                onClick={completeSale}
              >
                {submitting ? 'Processing...' : `Complete Sale · ${money(total)}`}
              </button>
            </div>
          </aside>
        </div>
      ) : (
        <div className="panel table-wrap no-print">
          <table>
            <thead>
              <tr>
                <th>Sale #</th>
                <th>Customer</th>
                <th>Payment</th>
                <th>Items</th>
                <th>Total</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.sale_number}</strong></td>
                  <td>
                    {s.customer_name || 'Walk-in Customer'}
                    {s.customer_phone && <small>{s.customer_phone}</small>}
                  </td>
                  <td>{s.payment_method}</td>
                  <td>{s.item_count}</td>
                  <td><strong>{money(s.total)}</strong></td>
                  <td>{new Date(s.created_at).toLocaleString()}</td>
                  <td>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => openSavedReceipt(s.id)}
                    >
                      View Receipt
                    </button>
                  </td>
                </tr>
              ))}
              {sales.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    No counter POS sales recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminInventory({
  categories,
  refreshCatalog,
  onNotify
}: {
  categories: Category[];
  refreshCatalog: () => Promise<void>;
  onNotify?: AdminNotify;
}) {
  const [subTab, setSubTab] = useState<'stock' | 'movements'>('stock');
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({
    totalSkus: 0,
    totalUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    stockCostValue: 0,
    stockRetailValue: 0
  });
  const [selectedCat, setSelectedCat] = useState<'all' | 'low' | number>('all');
  const [search, setSearch] = useState('');
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [adjType, setAdjType] = useState<'STOCK_IN' | 'RETURN' | 'STOCK_OUT' | 'DAMAGE'>('STOCK_IN');
  const [adjQty, setAdjQty] = useState(1);
  const [adjNote, setAdjNote] = useState('');
  const [adjError, setAdjError] = useState('');
  const [adjSaving, setAdjSaving] = useState(false);

  const loadInventory = useCallback(async () => {
    const data = await api('/api/admin/inventory');
    setProducts(data.products || []);
    setMovements(data.movements || []);
    setSummary(data.summary || {});
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk =
        selectedCat === 'all'
          ? true
          : selectedCat === 'low'
          ? p.stock <= p.min_stock
          : p.category_id === selectedCat;
      const searchOk = !q || `${p.name} ${p.sku} ${p.brand}`.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [products, selectedCat, search]);

  const submitAdjustment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!adjusting) return;
    setAdjSaving(true);
    setAdjError('');
    try {
      await api('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: adjusting.id,
          type: adjType,
          quantity: Number(adjQty),
          note: adjNote
        })
      });
      setAdjusting(null);
      setAdjQty(1);
      setAdjNote('');
      await loadInventory();
      await refreshCatalog();
      onNotify?.('Done! Inventory stock updated.');
    } catch (err: any) {
      setAdjError(err.message || 'Stock adjustment failed');
    } finally {
      setAdjSaving(false);
    }
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Inventory &amp; Stock Control</h1>
          <p>Monitor live stock levels, low-stock alerts, stock-in/out adjustments and movement audit log</p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className={`btn ${subTab === 'stock' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('stock')}
          >
            <Box size={15} /> Stock Levels
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'movements' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('movements')}
          >
            <ReceiptText size={15} /> Movement Log ({movements.length})
          </button>
        </div>
      </div>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat">
          <span><Package /></span>
          <div><small>Total Units</small><strong>{summary.totalUnits}</strong></div>
        </div>
        <div className="stat">
          <span><ShieldCheck /></span>
          <div><small>Low Stock Items</small><strong>{summary.lowStockCount}</strong></div>
        </div>
        <div className="stat">
          <span><Box /></span>
          <div><small>Out of Stock</small><strong>{summary.outOfStockCount}</strong></div>
        </div>
        <div className="stat">
          <span><CreditCard /></span>
          <div><small>Stock Value (Cost)</small><strong>{money(summary.stockCostValue)}</strong></div>
        </div>
      </div>

      {subTab === 'stock' ? (
        <div className="admin-catalog-layout">
          <aside className="panel admin-cat-sidebar">
            <div className="admin-cat-head">
              <div>
                <strong>Filter Stock</strong>
                <small>{products.length} products</small>
              </div>
            </div>
            <div className="admin-cat-list">
              <div
                className={`admin-cat-item ${selectedCat === 'all' ? 'active' : ''}`}
                onClick={() => setSelectedCat('all')}
              >
                <div className="admin-cat-select">
                  <Grid2X2 size={16} />
                  <span>All Products</span>
                </div>
                <span className="cat-count">{products.length}</span>
              </div>
              <div
                className={`admin-cat-item ${selectedCat === 'low' ? 'active' : ''}`}
                onClick={() => setSelectedCat('low')}
              >
                <div className="admin-cat-select">
                  <ShieldCheck size={16} />
                  <span>Low &amp; Out of Stock</span>
                </div>
                <span className="cat-count">
                  {products.filter((p) => p.stock <= p.min_stock).length}
                </span>
              </div>
              {categories.map((c) => (
                <div
                  key={c.id}
                  className={`admin-cat-item ${selectedCat === c.id ? 'active' : ''}`}
                  onClick={() => setSelectedCat(c.id)}
                >
                  <div className="admin-cat-select">
                    <CategoryIcon name={c.icon} size={16} />
                    <span>{c.name}</span>
                  </div>
                  <span className="cat-count">
                    {products.filter((p) => p.category_id === c.id).length}
                  </span>
                </div>
              ))}
            </div>
          </aside>

          <div className="admin-cat-main">
            {adjusting && (
              <form className="panel admin-form" onSubmit={submitAdjustment}>
                <div className="admin-form-head">
                  <h3>Adjust Stock: {adjusting.name} (Current: {adjusting.stock})</h3>
                  <button type="button" className="icon-mini" onClick={() => setAdjusting(null)}>
                    <X size={16} />
                  </button>
                </div>
                {adjError && <div className="form-error">{adjError}</div>}
                <div className="form-grid">
                  <label>
                    Adjustment Type
                    <select
                      value={adjType}
                      onChange={(e) => setAdjType(e.target.value as any)}
                    >
                      <option value="STOCK_IN">Stock In (+ Add New Stock)</option>
                      <option value="RETURN">Customer Return (+ Add Stock)</option>
                      <option value="STOCK_OUT">Stock Out (- Manual Remove)</option>
                      <option value="DAMAGE">Damaged / Defective (- Remove)</option>
                    </select>
                  </label>
                  <label>
                    Quantity
                    <input
                      type="number"
                      min="1"
                      value={adjQty}
                      onChange={(e) => setAdjQty(Number(e.target.value || 1))}
                      required
                    />
                  </label>
                  <label className="full-field">
                    Reason / Note
                    <input
                      value={adjNote}
                      onChange={(e) => setAdjNote(e.target.value)}
                      placeholder="e.g. New shipment arrived from Lahore supplier"
                    />
                  </label>
                </div>
                <div className="form-actions">
                  <button type="button" className="btn btn-soft" onClick={() => setAdjusting(null)}>
                    Cancel
                  </button>
                  <button className="btn btn-primary" disabled={adjSaving}>
                    {adjSaving ? 'Updating...' : 'Apply Stock Update'}
                  </button>
                </div>
              </form>
            )}

          <div className="panel table-wrap">
              <div className="table-toolbar">
                <label className="search-box">
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search inventory by name, SKU, brand..."
                  />
                </label>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Current Stock</th>
                    <th>Min Alert</th>
                    <th>Cost / Retail</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const statusLabel =
                      p.stock <= 0 ? 'Out of Stock' : p.stock <= p.min_stock ? 'Low Stock' : 'Healthy';
                    const statusClass =
                      p.stock <= 0 ? 'out' : p.stock <= p.min_stock ? 'low' : 'ok';
                    return (
                      <tr key={p.id}>
                        <td>
                          <div className="admin-prod-cell">
                            <img
                              className="admin-prod-thumb"
                              src={p.images?.[0] || FALLBACK_IMG}
                              alt={p.name}
                            />
                            <div>
                              <strong>{p.name}</strong>
                              <small>{p.sku || p.brand || '-'}</small>
                            </div>
                          </div>
                        </td>
                        <td>{p.category || 'Uncategorized'}</td>
                        <td><strong>{p.stock}</strong></td>
                        <td>{p.min_stock}</td>
                        <td>
                          {money(p.purchase_price)}
                          <small>Sell: {money(p.discount_price || p.selling_price)}</small>
                        </td>
                        <td>
                          <span className={`stock-pill ${statusClass}`}>{statusLabel}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            onClick={() => {
                              setAdjError('');
                              setAdjusting(p);
                            }}
                          >
                            Adjust Stock
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Type</th>
                <th>Qty Change</th>
                <th>Reference</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{new Date(m.created_at).toLocaleString()}</td>
                  <td>
                    <strong>{m.product_name || 'Deleted Product'}</strong>
                    {m.product_sku && <small>{m.product_sku}</small>}
                  </td>
                  <td><span className="status">{m.type}</span></td>
                  <td>
                    <strong className={Number(m.quantity) >= 0 ? 'qty-plus' : 'qty-minus'}>
                      {Number(m.quantity) > 0 ? `+${m.quantity}` : m.quantity}
                    </strong>
                  </td>
                  <td>{m.reference || '-'}</td>
                  <td>{m.note || '-'}</td>
                </tr>
              ))}
              {movements.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-cell">
                    No stock movements logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminBackup({
  onRestored,
  onNotify
}: {
  onRestored: () => Promise<void>;
  onNotify?: AdminNotify;
}) {
  const [snapshots, setSnapshots] = useState<
    Array<{ name: string; fullPath?: string; size: number; created_at: string }>
  >([]);
  const [backupDir, setBackupDir] = useState('');
  const [defaultDir, setDefaultDir] = useState('');
  const [drives, setDrives] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadBackupState = useCallback(async () => {
    try {
      const [cfg, listData] = await Promise.all([
        api('/api/admin/backup/config'),
        api('/api/admin/backup/list')
      ]);
      setBackupDir(cfg.backup_dir || '');
      setDefaultDir(cfg.default_dir || '');
      setDrives(cfg.drives || []);
      setSnapshots(Array.isArray(listData) ? listData : listData.files || []);
    } catch (e: any) {
      setErr(
        e.message ||
          'Could not connect to the Backup API. Make sure the backend server is running and you are signed in.'
      );
    }
  }, []);

  useEffect(() => {
    loadBackupState();
  }, [loadBackupState]);

  const saveSsdFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const res = await api('/api/admin/backup/config', {
        method: 'PUT',
        body: JSON.stringify({ backup_dir: backupDir.trim() })
      });
      setBackupDir(res.backup_dir || '');
      setMsg(res.message || `SSD backup folder saved: ${res.backup_dir}`);
      onNotify?.('Done! Backup folder updated.');
      await loadBackupState();
    } catch (error: any) {
      setErr(error.message || 'Could not set SSD backup folder');
    } finally {
      setBusy(false);
    }
  };

  const downloadAuthenticated = async (
    endpoint: string,
    filename: string,
    label: string,
    retryAuth = true
  ) => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const token = safeStorageGet('admin_token');
      let res: Response;
      try {
        res = await fetch(endpoint, {
          cache: 'no-store',
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
      } catch {
        throw new Error('Could not reach the backup endpoint. Please check your connection and try again.');
      }
      if (res.status === 401 && retryAuth) {
        const refreshed = await refreshAdminSession();
        if (refreshed) {
          return downloadAuthenticated(endpoint, filename, label, false);
        }
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({ message: `Download failed (${res.status})` }));
        throw new Error(body.message || 'Download failed');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setMsg(
        `${label} downloaded successfully (${filename}, ${(blob.size / 1024).toFixed(
          1
        )} KB). Keep this file safe to restore your database anytime!`
      );
    } catch (error: any) {
      setErr(error.message || 'Backup download failed. Please check the server and try again.');
    } finally {
      setBusy(false);
    }
  };

  const saveServerSnapshot = async () => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const r = await api('/api/admin/backup/save-local', { method: 'POST' });
      const kb = r.sizeBytes ? ` (${(r.sizeBytes / 1024).toFixed(1)} KB)` : '';
      const summary = r.counts
        ? ` — ${r.counts.products ?? 0} products, ${r.counts.categories ?? 0} categories, ${
            r.counts.completed_projects ?? 0
          } projects, ${r.counts.orders ?? 0} orders, ${r.counts.sales ?? 0} POS sales backed up.`
        : '';
      setMsg(`Backup saved to SSD successfully! Location: ${r.fullPath || r.filename}${kb}${summary}`);
      onNotify?.('Done! Backup saved.');
      await loadBackupState();
    } catch (e: any) {
      setErr(e.message || 'Could not save backup to SSD');
    } finally {
      setBusy(false);
    }
  };

  const restoreFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !confirm(
        `Restore database from "${file.name}"? This will rebuild any missing tables and replace current database records with the backup.`
      )
    ) {
      e.target.value = '';
      return;
    }
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const r = await api('/api/admin/backup/restore', {
        method: 'POST',
        body: JSON.stringify({ backup: parsed })
      });
      await onRestored();
      await loadBackupState();
      setMsg(
        `${r.message} Products restored: ${r.restoredCounts?.products ?? 0}, Categories: ${
          r.restoredCounts?.categories ?? 0
        }, Projects: ${r.restoredCounts?.completed_projects ?? 0}.`
      );
      onNotify?.('Done! Database restored from backup.');
    } catch (error: any) {
      setErr(error.message || 'Failed to restore database from file');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const restoreServerSnapshot = async (filename: string) => {
    if (
      !confirm(
        `Restore entire database from "${filename}"? Current records will be replaced.`
      )
    ) {
      return;
    }
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const r = await api('/api/admin/backup/restore', {
        method: 'POST',
        body: JSON.stringify({ filename })
      });
      await onRestored();
      await loadBackupState();
      setMsg(
        `${r.message} Products restored: ${r.restoredCounts?.products ?? 0}, Categories: ${
          r.restoredCounts?.categories ?? 0
        }, Projects: ${r.restoredCounts?.completed_projects ?? 0}.`
      );
      onNotify?.('Done! Database restored from backup.');
    } catch (error: any) {
      setErr(error.message || 'Restore failed');
    } finally {
      setBusy(false);
    }
  };

  const deleteSnapshot = async (filename: string) => {
    if (!confirm(`Delete backup "${filename}" from SSD?`)) return;
    setMsg('');
    setErr('');
    try {
      const res = await api(`/api/admin/backup/local/${encodeURIComponent(filename)}`, {
        method: 'DELETE'
      });
      setMsg(res.message || `Deleted ${filename}`);
      onNotify?.('Done! Backup deleted.');
      await loadBackupState();
    } catch (error: any) {
      setErr(error.message || 'Could not delete snapshot');
    }
  };

  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Database Backup &amp; SSD Storage</h1>
          <p>
            Choose your SSD folder path to store backups locally, download JSON/SQL copies, or
            restore your database anytime — even if the database was completely destroyed.
          </p>
        </div>
      </div>

      {msg && (
        <div className="form-success">
          <CheckCircle2 size={18} /> <span>{msg}</span>
        </div>
      )}
      {err && <div className="form-error">{err}</div>}

      {/* SSD Folder Address Configuration */}
      <form className="panel admin-form" onSubmit={saveSsdFolder} style={{ marginBottom: 18 }}>
        <h3>SSD / Local Drive Backup Address</h3>
        <p className="qr-hint" style={{ marginTop: 0, marginBottom: 10 }}>
          Set the folder address on your SSD where database backups (<code>.json</code> and{' '}
          <code>.sql</code>) will be saved automatically when you click <strong>Save Backup to SSD</strong>.
        </p>
        <div className="ssd-path-row">
          <input
            type="text"
            value={backupDir}
            onChange={(e) => setBackupDir(e.target.value)}
            placeholder="e.g. D:\SalmanBackups or C:\SalmanBackups"
            required
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Save SSD Address
          </button>
          {defaultDir && backupDir !== defaultDir && (
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={() => setBackupDir(defaultDir)}
            >
              Use Default Folder
            </button>
          )}
        </div>
        {drives.length > 0 && (
          <div className="drive-chips">
            <span>Quick SSD / Drive folders:</span>
            {drives.map((d) => {
              const preset = `${d}SalmanBackups`;
              return (
                <button
                  type="button"
                  key={d}
                  className="pos-pill"
                  onClick={() => setBackupDir(preset)}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        )}
      </form>

      <div className="backup-grid">
        <section className="panel backup-card">
          <h3>1. Create &amp; Save Backup</h3>
          <p>
            Saves all 22 tables (products, categories, projects, installations, orders, POS sales,
            customers, inventory, settings) to your SSD folder or downloads them to your browser.
          </p>
          <div className="backup-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={saveServerSnapshot}
            >
              <Database size={16} /> {busy ? 'Saving...' : 'Save Backup to SSD'}
            </button>
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={() =>
                downloadAuthenticated(
                  '/api/admin/backup/download',
                  `salman-backup-${stamp}.json`,
                  'Full JSON backup'
                )
              }
            >
              <Download size={16} /> Download Backup (.json)
            </button>
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={() =>
                downloadAuthenticated(
                  '/api/admin/backup/sql',
                  `salman-backup-${stamp}.sql`,
                  'PostgreSQL dump (.sql)'
                )
              }
            >
              <Download size={16} /> Download PostgreSQL (.sql)
            </button>
          </div>
        </section>

        <section className="panel backup-card">
          <h3>2. Restore Destroyed / Lost Database</h3>
          <p>
            If your PostgreSQL database is ever dropped or destroyed, logging in automatically rebuilds
            the empty schema, and uploading your <code>.json</code> backup file restores 100% of
            your data immediately.
          </p>
          <label className="btn btn-primary upload-trigger" style={{ alignSelf: 'flex-start' }}>
            <Upload size={16} /> {busy ? 'Restoring...' : 'Upload & Restore Backup (.json)'}
            <input
              type="file"
              accept=".json,application/json"
              hidden
              disabled={busy}
              onChange={restoreFromFile}
            />
          </label>
        </section>
      </div>

      <div className="panel table-wrap" style={{ marginTop: 18 }}>
        <h3>
          Saved Backups in SSD Folder ({snapshots.length}){backupDir ? ` · ${backupDir}` : ''}
        </h3>
        <table>
          <thead>
            <tr>
              <th>Backup File</th>
              <th>Created</th>
              <th>Size</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {snapshots.map((s) => (
              <tr key={s.name}>
                <td>
                  <strong>{s.name}</strong>
                  {s.fullPath && <small>{s.fullPath}</small>}
                </td>
                <td>{new Date(s.created_at).toLocaleString()}</td>
                <td>{(s.size / 1024).toFixed(1)} KB</td>
                <td className="row-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy}
                    onClick={() => restoreServerSnapshot(s.name)}
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() =>
                      downloadAuthenticated(
                        `/api/admin/backup/local/${encodeURIComponent(s.name)}`,
                        s.name,
                        'Backup snapshot'
                      )
                    }
                  >
                    Download
                  </button>
                  <button
                    type="button"
                    className="text-btn danger"
                    onClick={() => deleteSnapshot(s.name)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {snapshots.length === 0 && (
              <tr>
                <td colSpan={4} className="empty-cell">
                  No backups in this SSD folder yet. Click <strong>Save Backup to SSD</strong> above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminSuppliers({
  products,
  refreshCatalog,
  onNotify
}: {
  products: Product[];
  refreshCatalog: () => Promise<void>;
  onNotify?: AdminNotify;
}) {
  const [subTab, setSubTab] = useState<'suppliers' | 'purchases'>('suppliers');
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Purchase stock-in form
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poInvoice, setPoInvoice] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState(5);
  const [poCost, setPoCost] = useState(0);
  const [poPaid, setPoPaid] = useState(0);
  const [poSaving, setPoSaving] = useState(false);

  const load = useCallback(async () => {
    const [s, p] = await Promise.all([api('/api/admin/suppliers'), api('/api/admin/purchases')]);
    setSuppliers(s || []);
    setPurchases(p || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveSupplier = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get('name') || '').trim(),
      phone: String(f.get('phone') || '').trim(),
      email: String(f.get('email') || '').trim(),
      address: String(f.get('address') || '').trim(),
      balance: Number(f.get('balance') || 0)
    };
    try {
      const wasEditing = Boolean(editing?.id);
      if (editing?.id) {
        await api(`/api/admin/suppliers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        });
        setMsg(`Supplier "${body.name}" updated.`);
      } else {
        await api('/api/admin/suppliers', {
          method: 'POST',
          body: JSON.stringify(body)
        });
        setMsg(`Supplier "${body.name}" added.`);
      }
      setEditing(null);
      await load();
      onNotify?.(wasEditing ? 'Done! Supplier updated.' : 'Done! Supplier added.');
    } catch (error: any) {
      setErr(error.message || 'Could not save supplier');
    }
  };

  const deleteSupplier = async (s: any) => {
    if (!confirm(`Delete supplier "${s.name}"?`)) return;
    await api(`/api/admin/suppliers/${s.id}`, { method: 'DELETE' });
    await load();
    onNotify?.('Done! Supplier deleted.');
  };

  const handleSelectPurchaseProduct = (idStr: string) => {
    setPoProductId(idStr);
    const prod = products.find((p) => String(p.id) === idStr);
    if (prod) {
      setPoCost(prod.purchase_price || 0);
      setPoPaid((prod.purchase_price || 0) * poQty);
    }
  };

  const recordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poProductId || poQty < 1) return;
    setPoSaving(true);
    setErr('');
    setMsg('');
    const total = Number(poQty) * Number(poCost);
    try {
      const res = await api('/api/admin/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplier_id: poSupplierId ? Number(poSupplierId) : null,
          invoice_number: poInvoice.trim(),
          status: 'Received',
          subtotal: total,
          total,
          paid: Number(poPaid),
          items: [{ product_id: Number(poProductId), quantity: Number(poQty), cost: Number(poCost) }]
        })
      });
      setMsg(res.message || 'Supplier purchase saved and product stock increased!');
      onNotify?.('Done! Purchase recorded and stock updated.');
      setPoInvoice('');
      setPoQty(5);
      await load();
      await refreshCatalog();
    } catch (error: any) {
      setErr(error.message || 'Purchase failed');
    } finally {
      setPoSaving(false);
    }
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Suppliers &amp; Stock Purchases</h1>
          <p>Manage suppliers and record restock purchases (automatically increases product stock)</p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className={`btn ${subTab === 'suppliers' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('suppliers')}
          >
            <Truck size={15} /> Suppliers ({suppliers.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'purchases' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setSubTab('purchases')}
          >
            <Package size={15} /> Restock Purchases ({purchases.length})
          </button>
          {subTab === 'suppliers' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setErr('');
                setEditing({});
              }}
            >
              <Plus size={15} /> Add Supplier
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="form-success">
          <CheckCircle2 size={16} /> <span>{msg}</span>
        </div>
      )}
      {err && <div className="form-error">{err}</div>}

      {subTab === 'suppliers' ? (
        <>
          {editing && (
            <form className="panel admin-form" onSubmit={saveSupplier}>
              <div className="admin-form-head">
                <h3>{editing.id ? `Edit Supplier: ${editing.name}` : 'Add New Supplier'}</h3>
                <button type="button" className="icon-mini" onClick={() => setEditing(null)}>
                  <X size={16} />
                </button>
              </div>
              <div className="form-grid">
                <label>
                  Supplier / Company Name
                  <input name="name" defaultValue={editing.name || ''} required />
                </label>
                <label>
                  Phone Number
                  <input name="phone" defaultValue={editing.phone || ''} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" defaultValue={editing.email || ''} />
                </label>
                <label>
                  Payable Balance (Rs)
                  <input name="balance" type="number" step="any" defaultValue={editing.balance ?? 0} />
                </label>
                <label className="full-field">
                  Address
                  <input name="address" defaultValue={editing.address || ''} />
                </label>
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-soft" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button className="btn btn-primary">Save Supplier</button>
              </div>
            </form>
          )}

          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Address</th>
                  <th>Balance Due</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.phone || '-'}</td>
                    <td>{s.email || '-'}</td>
                    <td>{s.address || '-'}</td>
                    <td><strong>{money(s.balance)}</strong></td>
                    <td className="row-actions">
                      <button type="button" className="text-btn" onClick={() => setEditing(s)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-btn danger"
                        onClick={() => deleteSupplier(s)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {suppliers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="empty-cell">
                      No suppliers added yet. Click <strong>Add Supplier</strong> above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <form className="panel admin-form" onSubmit={recordPurchase}>
            <h3>Receive Stock from Supplier</h3>
            <div className="form-grid">
              <label>
                Supplier
                <select value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)}>
                  <option value="">General / Direct Supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Invoice / Bill #
                <input
                  value={poInvoice}
                  onChange={(e) => setPoInvoice(e.target.value)}
                  placeholder="e.g. INV-2026-01"
                />
              </label>
              <label>
                Product to Restock
                <select
                  value={poProductId}
                  onChange={(e) => handleSelectPurchaseProduct(e.target.value)}
                  required
                >
                  <option value="">Select Product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stock: {p.stock})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Quantity Received
                <input
                  type="number"
                  min="1"
                  value={poQty}
                  onChange={(e) => {
                    const q = Number(e.target.value || 1);
                    setPoQty(q);
                    setPoPaid(q * poCost);
                  }}
                  required
                />
              </label>
              <label>
                Unit Purchase Cost (Rs)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={poCost}
                  onChange={(e) => {
                    const c = Number(e.target.value || 0);
                    setPoCost(c);
                    setPoPaid(poQty * c);
                  }}
                  required
                />
              </label>
              <label>
                Amount Paid (Rs)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={poPaid}
                  onChange={(e) => setPoPaid(Number(e.target.value || 0))}
                />
              </label>
            </div>
            <button className="btn btn-primary" style={{ marginTop: 14 }} disabled={poSaving}>
              {poSaving ? 'Saving...' : `Record Purchase (+${poQty} Stock · Total ${money(poQty * poCost)})`}
            </button>
          </form>

          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Supplier</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.invoice_number || `PO-${p.id}`}</strong></td>
                    <td>{p.supplier_name || 'Direct Supplier'}</td>
                    <td>{p.item_count}</td>
                    <td><strong>{money(p.total)}</strong></td>
                    <td>{money(p.paid)}</td>
                    <td><span className="status">{p.status}</span></td>
                    <td>{new Date(p.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
                {purchases.length === 0 && (
                  <tr>
                    <td colSpan={7} className="empty-cell">
                      No supplier purchases recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function AdminAccount({
  currentUser,
  onUserUpdated,
  onBack,
  onNotify
}: {
  currentUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onBack?: () => void;
  onNotify?: AdminNotify;
}) {
  const isAdmin = currentUser.role === 'Super Admin';
  const [name, setName] = useState(currentUser.name || '');
  const [email, setEmail] = useState(currentUser.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRoleId, setURoleId] = useState(7);
  const [uActive, setUActive] = useState(1);
  const [userMsg, setUserMsg] = useState('');
  const [userError, setUserError] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  useEffect(() => {
    setName(currentUser.name || '');
    setEmail(currentUser.email || '');
  }, [currentUser]);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    try {
      const list = await api('/api/admin/users');
      setUsers(list);
    } catch {
      // ignore if unauthorized
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const saveMyProfile = async (e: any) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileError('');

    if (newPassword || confirmPassword || currentPassword) {
      if (!currentPassword) {
        setProfileError('Please enter your current password to set a new password.');
        return;
      }
      if (newPassword.length < 6) {
        setProfileError('New password must be at least 6 characters.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setProfileError('New password and confirmation do not match.');
        return;
      }
    }

    setSavingProfile(true);
    try {
      const res = await api('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          current_password: currentPassword,
          new_password: newPassword
        })
      });
      if (res.token) safeStorageSet('admin_token', res.token);
      if (res.user) {
        safeStorageSet('admin_user', JSON.stringify(res.user));
        onUserUpdated(res.user);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setProfileMsg('Your profile info has been changed. Returning...');
      onNotify?.('Your profile info has been changed.', { returnToMain: true });
      if (isAdmin) await loadUsers();
    } catch (err: any) {
      setProfileError(err?.message || 'Unable to update your account.');
    } finally {
      setSavingProfile(false);
    }
  };

  const resetUserForm = () => {
    setEditingUser(null);
    setUName('');
    setUEmail('');
    setUPassword('');
    setURoleId(7);
    setUActive(1);
    setUserMsg('');
    setUserError('');
  };

  const startEditUser = (u: AuthUser) => {
    setEditingUser(u);
    setUName(u.name || '');
    setUEmail(u.email || '');
    setUPassword('');
    setURoleId(Number(u.role_id || (u.role === 'Super Admin' ? 1 : 7)));
    setUActive(u.active ? 1 : 0);
    setUserMsg('');
    setUserError('');
  };

  const saveTeamUser = async (e: any) => {
    e.preventDefault();
    setUserMsg('');
    setUserError('');
    if (!editingUser && uPassword.length < 6) {
      setUserError('Password must be at least 6 characters for a new account.');
      return;
    }
    if (editingUser && uPassword && uPassword.length < 6) {
      setUserError('New password must be at least 6 characters.');
      return;
    }
    setSavingUser(true);
    try {
      if (editingUser) {
        await api(`/api/admin/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: uName.trim(),
            email: uEmail.trim(),
            password: uPassword || undefined,
            role_id: uRoleId,
            active: uActive
          })
        });
        setUserMsg(`Updated account for ${uName.trim()}.`);
        onNotify?.(`Done! Account updated for ${uName.trim()}.`);
      } else {
        await api('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            name: uName.trim(),
            email: uEmail.trim(),
            password: uPassword,
            role_id: uRoleId
          })
        });
        setUserMsg(`Created ${uRoleId === 1 ? 'Admin' : 'Editor'} account for ${uName.trim()}.`);
        onNotify?.(`Done! Account created for ${uName.trim()}.`);
      }
      resetUserForm();
      await loadUsers();
      const me = await api('/api/auth/me');
      safeStorageSet('admin_user', JSON.stringify(me));
      onUserUpdated(me);
    } catch (err: any) {
      setUserError(err?.message || 'Failed to save user account.');
    } finally {
      setSavingUser(false);
    }
  };

  const removeTeamUser = async (u: AuthUser) => {
    if (!window.confirm(`Delete account "${u.name}" (${u.email})?`)) return;
    setUserMsg('');
    setUserError('');
    try {
      await api(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      setUserMsg(`Deleted account ${u.email}.`);
      onNotify?.('Done! Account deleted.');
      await loadUsers();
    } catch (err: any) {
      setUserError(err?.message || 'Failed to delete user.');
    }
  };

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>My Account & Credentials</h1>
          <p>
            Signed in as <strong>{currentUser.name}</strong> ({currentUser.role || 'Staff'}). Update
            your username, email address, or password below.
          </p>
        </div>
        {onBack && (
          <div className="admin-head-actions">
            <button type="button" className="btn btn-soft" onClick={onBack}>
              Back
            </button>
          </div>
        )}
      </div>

      {!isAdmin && (
        <div className="panel" style={{ marginBottom: 18, borderLeft: '4px solid #16a34a' }}>
          <strong>Editor Access Scope:</strong> You have limited access to <strong>Products</strong>,{' '}
          <strong>Projects</strong>, <strong>Installations</strong>, and your own{' '}
          <strong>Account</strong> settings. Financial overview, POS billing, expenses, suppliers,
          store settings, and backups are restricted to Admin only.
        </div>
      )}

      <form className="panel form-grid" onSubmit={saveMyProfile}>
        <div style={{ gridColumn: '1 / -1' }}>
          <h3 style={{ margin: '0 0 4px' }}>Profile & Login Settings</h3>
          <p style={{ margin: 0, color: '#64748b', fontSize: 13 }}>
            Both Admin and Editor can update their own username, email, and password here.
          </p>
        </div>
        {profileError && (
          <div className="form-error" style={{ gridColumn: '1 / -1' }}>
            {profileError}
          </div>
        )}
        {profileMsg && (
          <div
            style={{
              gridColumn: '1 / -1',
              padding: '10px 14px',
              borderRadius: 10,
              background: '#ecfdf5',
              color: '#065f46',
              border: '1px solid #a7f3d0',
              fontWeight: 600
            }}
          >
            {profileMsg}
          </div>
        )}
        <label>
          Username / Display Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Super Admin or Editor"
            required
          />
        </label>
        <label>
          Login Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@salmanelectronics.pk"
            required
          />
        </label>
        <label>
          Current Password (only needed to change password)
          <PasswordInput
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Leave blank to keep existing password"
          />
        </label>
        <label>
          New Password (min 6 characters)
          <PasswordInput
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter new password"
          />
        </label>
        <label>
          Confirm New Password
          <PasswordInput
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat new password"
          />
        </label>
        <div className="row" style={{ alignItems: 'end' }}>
          <button className="btn btn-primary" disabled={savingProfile}>
            {savingProfile ? 'Saving...' : 'Save Account Changes'}
          </button>
        </div>
      </form>

      {isAdmin && (
        <>
          <form className="panel form-grid" onSubmit={saveTeamUser} style={{ marginTop: 22 }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <h3 style={{ margin: '0 0 4px' }}>
                {editingUser ? `Edit User: ${editingUser.name}` : 'Create Editor or Admin Account'}
              </h3>
              <p style={{ margin: 0, color: '#64748b', fontSize: 13 }}>
                Manage Admin and Editor login credentials. Editors can manage Products, Projects,
                and Installations, and change their own username, email, and password.
              </p>
            </div>
            {userError && (
              <div className="form-error" style={{ gridColumn: '1 / -1' }}>
                {userError}
              </div>
            )}
            {userMsg && (
              <div
                style={{
                  gridColumn: '1 / -1',
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#ecfdf5',
                  color: '#065f46',
                  border: '1px solid #a7f3d0',
                  fontWeight: 600
                }}
              >
                {userMsg}
              </div>
            )}
            <label>
              Username
              <input
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                placeholder="e.g., Shop Editor"
                required
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                placeholder="editor@salmanelectronics.pk"
                required
              />
            </label>
            <label>
              Role
              <select value={uRoleId} onChange={(e) => setURoleId(Number(e.target.value))}>
                <option value={7}>Editor (Limited: Products, Projects, Installations)</option>
                <option value={1}>Super Admin (Full Access)</option>
              </select>
            </label>
            <label>
              {editingUser ? 'New Password (optional)' : 'Password (min 6 characters)'}
              <PasswordInput
                autoComplete="new-password"
                value={uPassword}
                onChange={(e) => setUPassword(e.target.value)}
                placeholder={editingUser ? 'Leave blank to keep current password' : 'Enter password'}
                required={!editingUser}
              />
            </label>
            {editingUser && (
              <label>
                Account Status
                <select value={uActive} onChange={(e) => setUActive(Number(e.target.value))}>
                  <option value={1}>Active</option>
                  <option value={0}>Disabled</option>
                </select>
              </label>
            )}
            <div className="row" style={{ alignItems: 'end', gap: 8 }}>
              <button className="btn btn-primary" disabled={savingUser}>
                {savingUser ? 'Saving...' : editingUser ? 'Update Account' : 'Create Account'}
              </button>
              {editingUser && (
                <button type="button" className="btn btn-soft" onClick={resetUserForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="table-wrap panel" style={{ marginTop: 18 }}>
            <h3 style={{ margin: '0 0 12px' }}>Admin & Editor Accounts</h3>
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.name}</strong>
                      {u.id === currentUser.id && (
                        <span className="badge" style={{ marginLeft: 8 }}>
                          You
                        </span>
                      )}
                    </td>
                    <td>{u.email}</td>
                    <td>{u.role || (u.role_id === 1 ? 'Super Admin' : 'Editor')}</td>
                    <td>{u.active ? 'Active' : 'Disabled'}</td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() => startEditUser(u)}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        {u.id !== currentUser.id && (
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            style={{ color: '#b91c1c' }}
                            onClick={() => removeTeamUser(u)}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loadingUsers && !users.length && (
                  <tr>
                    <td colSpan={5} className="empty-cell">
                      No accounts found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function AdminPlaceholder({ title }: { title: string }) {
  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>{title}</h1>
          <p>Database-connected management module</p>
        </div>
      </div>
      <div className="panel placeholder">
        <Package />
        <h3>{title} workspace</h3>
        <p>This module is connected to the application data layer and ready for dedicated workflow controls.</p>
      </div>
    </div>
  );
}

const SITE_ORIGIN = 'https://salmansolarandelectronics.com';

const upsertMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

const upsertCanonical = (href: string) => {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!href) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('href', href);
  } else {
    const link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    link.setAttribute('href', href);
    document.head.appendChild(link);
  }
};

const upsertJsonLd = (schemaObj: Record<string, any> | null) => {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector('script[data-seo-schema="true"]') as HTMLScriptElement | null;
  if (!schemaObj) {
    existing?.remove();
    return;
  }
  const jsonText = JSON.stringify(schemaObj);
  if (existing) {
    existing.textContent = jsonText;
  } else {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-seo-schema', 'true');
    script.textContent = jsonText;
    document.head.appendChild(script);
  }
};

const toAbsoluteSeoUrl = (url?: string, fallback = `${SITE_ORIGIN}/images/hero-banner.jpg`) => {
  const s = String(url || '').trim();
  if (!s) return fallback;
  if (s.startsWith('http://') || s.startsWith('https://')) return s;
  if (s.startsWith('/')) return `${SITE_ORIGIN}${s}`;
  return fallback;
};

const formatSchemaPhone = (phone?: string) => {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (!digits) return '+923052617230';
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('03') && digits.length === 11) return `+92${digits.slice(1)}`;
  if (digits.startsWith('92')) return `+${digits}`;
  return '+923052617230';
};

const truncateSeoDesc = (text: string, maxLen = 158) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trimEnd()}…`;
};

function SeoHeadManager({
  products,
  categories,
  settings
}: {
  products: Product[];
  categories: Category[];
  settings: SiteSettings;
}) {
  const loc = useLocation();
  const [slugProduct, setSlugProduct] = useState<Product | null>(null);

  const path = loc.pathname || '/';
  const productSlug = path.startsWith('/products/')
    ? decodeURIComponent(path.slice('/products/'.length)).split('/')[0]
    : '';

  useEffect(() => {
    let active = true;
    if (!productSlug) {
      setSlugProduct(null);
      return;
    }
    const localMatch = products.find((p) => p.slug === productSlug) || null;
    if (localMatch) {
      setSlugProduct(localMatch);
      return;
    }
    fetch(`/api/products/${encodeURIComponent(productSlug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active) setSlugProduct(data);
      })
      .catch(() => {
        if (active) setSlugProduct(null);
      });
    return () => {
      active = false;
    };
  }, [productSlug, products]);

  useEffect(() => {
    const heroImg = `${SITE_ORIGIN}/images/hero-banner.jpg`;
    const logoUrl = toAbsoluteSeoUrl(settings.logo_url, `${SITE_ORIGIN}/images/profile-logo.png`);
    const email = String(settings.email || '').trim() || 'salmansolarandelectronics@gmail.com';
    const phone = formatSchemaPhone(settings.phone);

    const apply = (cfg: {
      title: string;
      description: string;
      canonical: string;
      robots: string;
      ogType?: string;
      ogImage?: string;
      schema?: Record<string, any> | null;
    }) => {
      document.title = cfg.title;
      upsertMetaTag('name', 'description', cfg.description);
      upsertMetaTag('name', 'robots', cfg.robots);
      upsertCanonical(cfg.canonical);
      upsertMetaTag('property', 'og:type', cfg.ogType || 'website');
      upsertMetaTag('property', 'og:site_name', 'Salman Solar & Electronics');
      upsertMetaTag('property', 'og:locale', 'en_PK');
      upsertMetaTag('property', 'og:title', cfg.title);
      upsertMetaTag('property', 'og:description', cfg.description);
      if (cfg.canonical) upsertMetaTag('property', 'og:url', cfg.canonical);
      upsertMetaTag('property', 'og:image', cfg.ogImage || heroImg);
      upsertMetaTag('name', 'twitter:card', 'summary_large_image');
      upsertMetaTag('name', 'twitter:title', cfg.title);
      upsertMetaTag('name', 'twitter:description', cfg.description);
      upsertMetaTag('name', 'twitter:image', cfg.ogImage || heroImg);
      upsertJsonLd(cfg.schema ?? null);
    };

    if (
      path === '/admin.xyz' ||
      path.startsWith('/admin.xyz/') ||
      path === '/admin' ||
      path.startsWith('/admin/') ||
      path === '/cart' ||
      path === '/checkout'
    ) {
      apply({
        title: path.includes('admin')
          ? 'Admin Portal | Salman Solar & Electronics'
          : 'Shopping Cart & Checkout | Salman Solar & Electronics',
        description: 'Private store management and checkout page.',
        canonical: '',
        robots: 'noindex, nofollow',
        schema: null
      });
      return;
    }

    if (path === '/') {
      apply({
        title: 'Salman Solar & Electronics | Solar & Electronics Store in Bajaur',
        description:
          'Salman Solar & Electronics in Pashat, Salarzai, Bajaur offers solar panels, inverters and batteries, electronics and home appliances, online shopping and installation services.',
        canonical: `${SITE_ORIGIN}/`,
        robots: 'index, follow',
        ogType: 'website',
        ogImage: heroImg,
        schema: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebSite',
              name: 'Salman Solar & Electronics',
              alternateName: [
                'Salman Solar and Electronics',
                'Salman Solar Electronics',
                'Salman Solar',
                'Salman Solar Bajaur'
              ],
              url: `${SITE_ORIGIN}/`
            },
            {
              '@type': 'LocalBusiness',
              name: 'Salman Solar & Electronics',
              alternateName: [
                'Salman Solar and Electronics',
                'Salman Solar Electronics',
                'Salman Solar'
              ],
              url: `${SITE_ORIGIN}/`,
              telephone: phone,
              email,
              logo: logoUrl,
              image: heroImg,
              address: {
                '@type': 'PostalAddress',
                streetAddress: 'Pashat, Tehsil Salarzai',
                addressLocality: 'District Bajaur',
                addressCountry: 'Pakistan'
              }
            }
          ]
        }
      });
      return;
    }

    if (path === '/products') {
      const catSlug = new URLSearchParams(loc.search).get('category');
      const catObj = catSlug ? categories.find((c) => c.slug === catSlug || c.name === catSlug) : null;
      apply({
        title: catObj
          ? `${catObj.name} | Salman Solar & Electronics`
          : 'Solar Panels, Inverters, Batteries & Electronics | Salman Solar & Electronics',
        description: catObj
          ? truncateSeoDesc(
              catObj.description ||
                `Browse ${catObj.name} at Salman Solar & Electronics in Pashat, Salarzai, Bajaur with transparent pricing and warranty.`
            )
          : 'Browse solar panels, hybrid inverters, lithium and tubular batteries, electronics and home appliances at Salman Solar & Electronics in Pashat, Salarzai, Bajaur.',
        canonical: `${SITE_ORIGIN}/products`,
        robots: 'index, follow',
        ogType: 'website',
        ogImage: toAbsoluteSeoUrl(catObj?.image_url, heroImg),
        schema: null
      });
      return;
    }

    if (path.startsWith('/products/')) {
      const p = slugProduct;
      if (!p) {
        apply({
          title: 'Product Details | Salman Solar & Electronics',
          description:
            'Explore solar panels, inverters, batteries, and electronics from Salman Solar & Electronics in Pashat, Salarzai, Bajaur.',
          canonical: `${SITE_ORIGIN}/products/${encodeURIComponent(productSlug)}`,
          robots: 'index, follow',
          ogType: 'product',
          ogImage: heroImg,
          schema: null
        });
        return;
      }
      const imgs = (p.images || []).map((u) => toAbsoluteSeoUrl(u, heroImg)).filter(Boolean);
      const prodCanonical = `${SITE_ORIGIN}/products/${encodeURIComponent(p.slug)}`;
      const desc = truncateSeoDesc(
        p.short_description ||
          p.description ||
          `${p.name}${p.category ? ` in ${p.category}` : ''} available at Salman Solar & Electronics in Pashat, Salarzai, Bajaur.`
      );
      const activePrice = Number(p.discount_price || p.selling_price || 0);
      apply({
        title: `${p.name} | Salman Solar & Electronics`,
        description: desc,
        canonical: prodCanonical,
        robots: 'index, follow',
        ogType: 'product',
        ogImage: imgs[0] || heroImg,
        schema: {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          description: desc,
          image: imgs.length ? imgs : [heroImg],
          ...(p.sku ? { sku: p.sku } : {}),
          ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
          offers: {
            '@type': 'Offer',
            url: prodCanonical,
            priceCurrency: 'PKR',
            price: activePrice,
            availability:
              Number(p.stock || 0) > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock'
          }
        }
      });
      return;
    }

    const staticSeo: Record<string, { title: string; description: string }> = {
      '/services': {
        title: 'Solar Installation Services in Bajaur | Salman Solar & Electronics',
        description:
          'Book 8-panel, 12-panel, 16-panel, commercial and inverter solar installation services in Pashat, Salarzai, Bajaur with Salman Solar & Electronics.'
      },
      '/projects': {
        title: 'Completed Solar & Electronics Projects | Salman Solar & Electronics',
        description:
          'View completed solar panel, inverter and battery installation projects delivered by Salman Solar & Electronics across Bajaur.'
      },
      '/about': {
        title: 'About Salman Solar & Electronics | Pashat, Salarzai, Bajaur',
        description:
          'Official store info for Salman Solar & Electronics in Pashat, Tehsil Salarzai, District Bajaur — genuine solar systems, electronics and appliances.'
      },
      '/contact': {
        title: 'Contact Salman Solar & Electronics | Bajaur Store & WhatsApp',
        description:
          'Contact Salman Solar & Electronics at Pashat, Tehsil Salarzai, District Bajaur. Call +923052617230 or email salmansolarandelectronics@gmail.com.'
      }
    };

    const routeMeta = staticSeo[path];
    if (routeMeta) {
      apply({
        title: routeMeta.title,
        description: routeMeta.description,
        canonical: `${SITE_ORIGIN}${path}`,
        robots: 'index, follow',
        ogType: 'website',
        ogImage: heroImg,
        schema: null
      });
      return;
    }

    apply({
      title: 'Page Not Found | Salman Solar & Electronics',
      description: 'The requested page could not be found at Salman Solar & Electronics.',
      canonical: '',
      robots: 'noindex, nofollow',
      schema: null
    });
  }, [path, loc.search, slugProduct, productSlug, categories, settings]);

  return null;
}

export default function App() {
  const [cart, setCart] = useState<CartItem[]>(() => JSON.parse(localStorage.getItem('cart') || '[]'));
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<SiteSettings>({});

  const loadPublicData = useCallback(async () => {
    const [prods, cats, sett] = await Promise.all([
      fetch('/api/products', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
      fetch('/api/categories', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
      fetch('/api/settings', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}))
    ]);
    setProducts(Array.isArray(prods) ? prods : []);
    setCategories(Array.isArray(cats) ? cats : []);
    setSettings(sett && typeof sett === 'object' ? sett : {});
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  useEffect(() => localStorage.setItem('cart', JSON.stringify(cart)), [cart]);

  const add = (p: Product) =>
    setCart((v) => {
      const found = v.find((i) => i.id === p.id);
      return found
        ? v.map((i) => (i.id === p.id ? { ...i, quantity: i.quantity + 1 } : i))
        : [...v, { ...p, quantity: 1 }];
    });

  return (
    <>
      <SeoHeadManager products={products} categories={categories} settings={settings} />
      <Routes>
      <Route path="/admin.xyz/login" element={<AdminLogin settings={settings} />} />
      <Route path="/admin.xyz/*" element={<Admin settings={settings} onDataChange={loadPublicData} />} />
      <Route
        path="*"
        element={
          <>
            <Header
              cartCount={cart.reduce((n, i) => n + i.quantity, 0)}
              settings={settings}
              categories={categories}
            />
            <Routes>
              <Route
                path="/"
                element={
                  <Home
                    products={products}
                    categories={categories}
                    add={add}
                    settings={settings}
                  />
                }
              />
              <Route
                path="/products"
                element={
                  <Products
                    products={products}
                    categories={categories}
                    add={add}
                    settings={settings}
                  />
                }
              />
              <Route
                path="/products/:slug"
                element={<ProductDetail products={products} add={add} settings={settings} />}
              />
              <Route path="/cart" element={<Cart cart={cart} setCart={setCart} />} />
              <Route
                path="/checkout"
                element={<Checkout cart={cart} setCart={setCart} settings={settings} />}
              />
              <Route path="/about" element={<SimplePage kind="about" settings={settings} />} />
              <Route path="/services" element={<InstallationPage settings={settings} />} />
              <Route path="/projects" element={<ProjectsPage settings={settings} />} />
              <Route path="/contact" element={<SimplePage kind="contact" settings={settings} />} />
              <Route
                path="*"
                element={
                  <main className="container empty">
                    <h2>Page not found</h2>
                    <p>The page you requested does not exist.</p>
                    <Link className="btn btn-primary" to="/">
                      Back to Home
                    </Link>
                  </main>
                }
              />
            </Routes>
            <Footer settings={settings} />
            <WhatsApp settings={settings} />
          </>
        }
      />
    </Routes>
    </>
  );
}
