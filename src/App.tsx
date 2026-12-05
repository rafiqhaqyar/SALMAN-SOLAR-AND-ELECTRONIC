import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import QRCode from 'qrcode';
import {
  ArrowRight,
  BarChart3,
  BatteryCharging,
  Box,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Cpu,
  CreditCard,
  Database,
  Download,
  Fan,
  Film,
  FolderPlus,
  Grid2X2,
  Headphones,
  HeartHandshake,
  ImagePlus,
  Layers,
  Lightbulb,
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
  ShieldCheck,
  ShoppingCart,
  Sun,
  Trash2,
  Truck,
  Tv,
  Upload,
  Users,
  Video,
  Wrench,
  X,
  Zap
} from 'lucide-react';

type Category = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  sort_order?: number;
  product_count?: number;
};

type Product = {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  category: string;
  category_slug: string;
  brand: string;
  model: string;
  sku: string;
  short_description: string;
  description: string;
  specifications: string;
  purchase_price: number;
  selling_price: number;
  discount_price: number | null;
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

const api = async (url: string, options?: RequestInit) => {
  const token = localStorage.getItem('admin_token');
  const isFormData = options?.body instanceof FormData;
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers
    }
  });
  if (!res.ok) {
    throw new Error((await res.json().catch(() => ({ message: 'Request failed' }))).message);
  }
  return res.json();
};

const uploadMediaFiles = async (files: FileList | File[]) => {
  const formData = new FormData();
  Array.from(files).forEach((file) => formData.append('files', file));
  const data = await api('/api/uploads', { method: 'POST', body: formData });
  return (data.files || []) as Array<{ url: string; name: string; type: 'image' | 'video' }>;
};

const money = (n: number) => `Rs ${Math.round(n || 0).toLocaleString('en-PK')}`;

const cleanWhatsapp = (num?: string) => (num || '+923001234567').replace(/[^0-9]/g, '');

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

  return (
    <>
      <span className={`brand-mark ${settings.logo_url ? 'has-logo' : ''}`}>
        {settings.logo_url ? (
          <img src={settings.logo_url} alt={name} className="brand-logo-img" />
        ) : (
          <Sun size={25} />
        )}
      </span>
      <span>
        <strong>{shortTitle}</strong>
        <small>{subtitle}</small>
      </span>
    </>
  );
}

function Header({ cartCount, settings }: { cartCount: number; settings: SiteSettings }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <span>
            <Phone size={14} /> {settings.phone || '+92 300 1234567'}
          </span>
          <span>Mon-Sat: 9:00 AM - 8:00 PM</span>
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
            <Link to="/products">
              Products <ChevronDown size={13} />
            </Link>
            <Link to="/services">Installation</Link>
            <Link to="/projects">Projects</Link>
            <Link to="/contact">Contact</Link>
          </div>
          <div className="nav-actions">
            <Link to="/cart" className="icon-btn cart-icon">
              <ShoppingCart />
              <b>{cartCount}</b>
            </Link>
            <Link className="admin-link" to="/admin/login">
              Admin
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
          <p>{settings.phone || '+92 300 1234567'}</p>
          <p>{settings.email || 'sales@salmanelectronics.pk'}</p>
          <p>{settings.address || 'Main Market, Pakistan'}</p>
        </div>
        <div>
          <h4>Working Hours</h4>
          <p>Monday-Saturday</p>
          <p>9:00 AM - 8:00 PM</p>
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
      href={`https://wa.me/${cleanWhatsapp(settings.whatsapp)}?text=${text}`}
      target="_blank"
      rel="noreferrer"
      aria-label="WhatsApp"
    >
      <Phone />
    </a>
  );
}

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
  return (
    <article className="product-card">
      <Link className="product-media" to={`/products/${p.slug}`}>
        <img src={p.images?.[0] || FALLBACK_IMG} alt={p.name} loading="lazy" />
        <span className="stock-tag">{p.stock > 0 ? 'In Stock' : 'Out of Stock'}</span>
        {hasVideo && (
          <span className="video-tag">
            <Play size={11} /> Video
          </span>
        )}
      </Link>
      <div className="product-body">
        <small>{p.category || p.brand || 'General'}</small>
        <Link className="product-title" to={`/products/${p.slug}`}>
          {p.name}
        </Link>
        <div className="price">
          <strong>{money(price)}</strong>
          {p.discount_price && <del>{money(p.selling_price)}</del>}
        </div>
        <div className="product-actions">
          <button className="btn btn-primary" disabled={p.stock < 1} onClick={() => add(p)}>
            <ShoppingCart size={16} /> Add to Cart
          </button>
          <a
            className="btn btn-soft"
            href={`https://wa.me/${cleanWhatsapp(settings.whatsapp)}?text=${encodeURIComponent(
              `Hello, I am interested in ${p.name}. Please provide more information and the latest price.`
            )}`}
            target="_blank"
            rel="noreferrer"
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
  return (
    <>
      <section className="hero">
        <div className="hero-overlay" />
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">
              <Zap size={15} /> Clean Energy. Reliable Power.
            </span>
            <h1>Powering homes and businesses with smarter energy.</h1>
            <p>
              Premium solar panels, hybrid inverters, lithium batteries and complete installation services.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary btn-lg" to="/products">
                Shop Products <ArrowRight size={18} />
              </Link>
              <Link className="btn btn-white btn-lg" to="/services">
                Request Installation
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
            {categories.map((c) => (
              <Link
                className="category"
                key={c.id}
                to={`/products?category=${encodeURIComponent(c.slug)}`}
              >
                <div className="category-icon">
                  <CategoryIcon name={c.icon} size={22} />
                </div>
                <strong>{c.name}</strong>
                <span>
                  {c.description || `${c.product_count ?? 0} products`} <ArrowRight size={14} />
                </span>
              </Link>
            ))}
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
          <Link className="btn btn-white btn-lg" to="/contact">
            Talk to an expert <ArrowRight size={18} />
          </Link>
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

  const filtered = useMemo(
    () =>
      products.filter((p) => {
        const matchesCat =
          selectedCategory === 'All' ||
          p.category_slug === selectedCategory ||
          p.category === selectedCategory;
        const matchesSearch =
          !search ||
          `${p.name} ${p.brand} ${p.sku} ${p.category}`
            .toLowerCase()
            .includes(search.toLowerCase());
        return matchesCat && matchesSearch;
      }),
    [products, selectedCategory, search]
  );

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
              {categories.map((c) => {
                const isActive = selectedCategory === c.slug || selectedCategory === c.name;
                const count = products.filter((p) => p.category_id === c.id).length;
                return (
                  <button
                    type="button"
                    key={c.id}
                    className={`cat-side-btn ${isActive ? 'active' : ''}`}
                    onClick={() => chooseCategory(c.slug)}
                  >
                    <span className="cat-side-label">
                      <CategoryIcon name={c.icon} size={16} />
                      <span>{c.name}</span>
                    </span>
                    <span className="cat-count">{count}</span>
                  </button>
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
            {p.discount_price && <del>{money(p.selling_price)}</del>}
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
              href={`https://wa.me/${cleanWhatsapp(settings.whatsapp)}?text=${encodeURIComponent(
                `Hello, I am interested in ${p.name}. Please provide more information and the latest price.`
              )}`}
            >
              <Phone size={18} /> WhatsApp Inquiry
            </a>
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
  const [submitted, setSubmitted] = useState('');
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
    setSubmitting(true);
    setSubmitted('');
    const f = new FormData(e.currentTarget);
    try {
      await api('/api/installations', {
        method: 'POST',
        body: JSON.stringify({
          name: f.get('name'),
          phone: f.get('phone'),
          address: f.get('address'),
          capacity,
          details: f.get('details')
        })
      });
      e.currentTarget.reset();
      setSubmitted(
        'Your installation request has been received! Our solar engineering team will contact you shortly.'
      );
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
                        href={`https://wa.me/${cleanWhatsapp(settings.whatsapp)}?text=${encodeURIComponent(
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
              <div className="form-success">
                <CheckCircle2 size={18} /> {submitted}
              </div>
            )}
            <div className="form-grid">
              <label>
                Your Name
                <input name="name" required placeholder="Full name" />
              </label>
              <label>
                Phone / WhatsApp
                <input name="phone" required placeholder="+92 300 ..." />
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
                          href={`https://wa.me/${cleanWhatsapp(settings.whatsapp)}?text=${encodeURIComponent(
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const deliveryFee = Number(settings.delivery || 500);
  const subtotal = cart.reduce((s, i) => s + (i.discount_price || i.selling_price) * i.quantity, 0);
  const submit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      const result = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: f.get('name'),
          phone: f.get('phone'),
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
            <div><span>Shop Phone</span><strong>{settings.phone || '+92 300 1234567'}</strong></div>
            <div><span>Shop Email</span><strong>{settings.email || 'sales@salmanelectronics.pk'}</strong></div>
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
                <input name="phone" required />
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

function SimplePage({ kind }: { kind: string }) {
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
  const submit = async (e: any) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customer_name: f.get('name'),
        phone: f.get('phone'),
        address: f.get('address'),
        notes: f.get('details'),
        items: []
      })
    });
    e.currentTarget.reset();
    alert('Message submitted.');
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
              <div className="form-grid">
                <label>
                  Name
                  <input name="name" required />
                </label>
                <label>
                  Phone
                  <input name="phone" required />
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

function AdminLogin({ settings }: { settings: SiteSettings }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      const r = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: f.get('email'), password: f.get('password') })
      });
      localStorage.setItem('admin_token', r.token);
      window.location.assign('/admin');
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
        <h1>Admin Login</h1>
        <p>Sign in to manage the business.</p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <label>
          Email
          <input name="email" type="email" defaultValue="admin@salmanelectronics.pk" required />
        </label>
        <label>
          Password
          <input name="password" type="password" defaultValue="" required />
        </label>
        <button className="btn btn-primary btn-lg full" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
        <Link to="/">← Back to website</Link>
      </form>
    </main>
  );
}

function Admin({
  settings,
  onDataChange
}: {
  settings: SiteSettings;
  onDataChange: () => void;
}) {
  const nav = useNavigate();
  const [tab, setTab] = useState('Products');
  const [data, setData] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [period, setPeriod] = useState('monthly');
  const [menu, setMenu] = useState(false);

  const loadAdminCatalog = useCallback(async () => {
    const [d, p, c] = await Promise.all([
      api(`/api/admin/dashboard?period=${period}`),
      api('/api/admin/products'),
      api('/api/admin/categories')
    ]);
    setData(d);
    setProducts(p);
    setCategories(c);
  }, [period]);

  useEffect(() => {
    if (!localStorage.getItem('admin_token')) {
      nav('/admin/login');
      return;
    }
    loadAdminCatalog().catch(() => nav('/admin/login'));
  }, [nav, loadAdminCatalog]);

  const refreshAll = async () => {
    await loadAdminCatalog();
    onDataChange();
  };

  const logout = () => {
    localStorage.removeItem('admin_token');
    nav('/admin/login');
  };

  const navItems = [
    ['Overview', BarChart3],
    ['Products', Package],
    ['Projects', Briefcase],
    ['Installations', Zap],
    ['POS', CreditCard],
    ['Inventory', Box],
    ['Orders', ReceiptText],
    ['Customers', Users],
    ['Suppliers', Truck],
    ['Expenses', BarChart3],
    ['QR Code', QrCode],
    ['Settings', Settings],
    ['Backup', Database]
  ];

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar no-print ${menu ? 'open' : ''}`}>
        <div className="brand admin-brand">
          <BrandLogo settings={settings} subtitleOverride="Management" />
        </div>
        <nav>
          {navItems.map(([name, Icon]: any) => (
            <button
              className={tab === name ? 'active' : ''}
              onClick={() => {
                setTab(name);
                setMenu(false);
              }}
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
        <header className="admin-top no-print">
          <button className="menu-btn" onClick={() => setMenu(!menu)}>
            <Menu />
          </button>
          <div>
            <small>Super Admin</small>
            <strong>{tab}</strong>
          </div>
          <div className="admin-top-actions">
            <button className="btn btn-soft btn-sm" onClick={() => setTab('Settings')}>
              <Settings size={15} /> Settings
            </button>
            <button className="btn btn-soft btn-sm" onClick={() => setTab('QR Code')}>
              <QrCode size={15} /> Print QR
            </button>
            <Link className="btn btn-soft btn-sm" to="/">
              View Website
            </Link>
          </div>
        </header>
        {tab === 'Overview' && data && (
          <Overview data={data} period={period} setPeriod={setPeriod} />
        )}
        {tab === 'Products' && (
          <AdminProducts products={products} categories={categories} refresh={refreshAll} />
        )}
        {tab === 'Projects' && <AdminProjects />}
        {tab === 'Installations' && <AdminInstallations />}
        {tab === 'QR Code' && <AdminQR settings={settings} />}
        {tab === 'POS' && (
          <AdminPOS
            products={products}
            categories={categories}
            settings={settings}
            refresh={refreshAll}
          />
        )}
        {tab === 'Inventory' && (
          <AdminInventory categories={categories} refreshCatalog={refreshAll} />
        )}
        {tab === 'Orders' && <AdminOrders />}
        {tab === 'Customers' && <AdminCustomers />}
        {tab === 'Expenses' && <AdminExpenses />}
        {tab === 'Settings' && (
          <AdminSettings
            onSaved={onDataChange}
            onOpenQR={() => setTab('QR Code')}
            onOpenBackup={() => setTab('Backup')}
          />
        )}
        {tab === 'Backup' && <AdminBackup onRestored={refreshAll} />}
        {tab === 'Suppliers' && <AdminPlaceholder title={tab} />}
      </main>
    </div>
  );
}

function StatCards({ data }: { data: any }) {
  const stats = [
    ['Total Products', data.totalProducts, Package],
    ['Customers', data.totalCustomers, Users],
    ['Orders', data.totalOrders, ReceiptText],
    ['Revenue', money(data.revenue), BarChart3],
    ['Pending Orders', data.pendingOrders, Truck],
    ['Available Stock', data.stock, Box],
    ['Low Stock', data.lowStock, ShieldCheck],
    ['Expenses', money(data.expenses), CreditCard]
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
  setPeriod
}: {
  data: any;
  period: string;
  setPeriod: (p: string) => void;
}) {
  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Business Overview</h1>
          <p>Live operational performance</p>
        </div>
        <select value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
      </div>
      <StatCards data={data} />
      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <h3>Sales trend</h3>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.chart || []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Area type="monotone" dataKey="value" stroke="#167447" fill="#d9eee2" />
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
    </div>
  );
}

function AdminProducts({
  products,
  categories,
  refresh
}: {
  products: Product[];
  categories: Category[];
  refresh: () => Promise<void>;
}) {
  const [selectedCat, setSelectedCat] = useState<'all' | 'uncategorized' | number>('all');
  const [search, setSearch] = useState('');

  const [catForm, setCatForm] = useState<Partial<Category> | null>(null);
  const [catError, setCatError] = useState('');
  const [catSaving, setCatSaving] = useState(false);

  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [prodError, setProdError] = useState('');
  const [prodSaving, setProdSaving] = useState(false);

  const selectedCategoryObj = useMemo(
    () => (typeof selectedCat === 'number' ? categories.find((c) => c.id === selectedCat) || null : null),
    [categories, selectedCat]
  );

  const uncategorizedCount = useMemo(() => products.filter((p) => !p.category_id).length, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const catMatch =
        selectedCat === 'all'
          ? true
          : selectedCat === 'uncategorized'
          ? !p.category_id
          : p.category_id === selectedCat;
      const q = search.trim().toLowerCase();
      const searchMatch =
        !q ||
        `${p.name} ${p.brand} ${p.sku} ${p.model} ${p.category || ''}`.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [products, selectedCat, search]);

  const openNewProduct = () => {
    setProdError('');
    setImages([]);
    setVideos([]);
    setImageUrlInput('');
    setVideoUrlInput('');
    setEditing({
      category_id: typeof selectedCat === 'number' ? selectedCat : categories[0]?.id ?? null,
      published: 1,
      featured: 0,
      best_selling: 0,
      stock: 0,
      min_stock: 5
    });
  };

  const openEditProduct = (p: Product) => {
    setProdError('');
    setImages(p.images || []);
    setVideos(p.videos || []);
    setImageUrlInput('');
    setVideoUrlInput('');
    setEditing(p);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingImage(true);
    setProdError('');
    try {
      const uploaded = await uploadMediaFiles(files);
      setImages((prev) => [...prev, ...uploaded.map((f) => f.url)]);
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
      const uploaded = await uploadMediaFiles(files);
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
      selling_price: Number(f.get('selling_price')),
      purchase_price: Number(f.get('purchase_price') || 0),
      discount_price: f.get('discount_price') ? Number(f.get('discount_price')) : null,
      stock: Number(f.get('stock') || 0),
      min_stock: Number(f.get('min_stock') || 5),
      category_id: f.get('category_id') ? Number(f.get('category_id')) : null,
      short_description: f.get('short_description'),
      description: f.get('description'),
      specifications: f.get('specifications'),
      images,
      videos,
      published: f.get('published') === 'on',
      featured: f.get('featured') === 'on',
      best_selling: f.get('best_selling') === 'on'
    };

    try {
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
  };

  const saveCategory = async (e: any) => {
    e.preventDefault();
    setCatSaving(true);
    setCatError('');
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get('name') || '').trim(),
      description: String(f.get('description') || '').trim(),
      icon: String(f.get('icon') || 'package'),
      sort_order: Number(f.get('sort_order') || 0)
    };
    try {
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
              onClick={() => {
                setCatError('');
                setCatForm({ icon: 'package', sort_order: categories.length + 1 });
              }}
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
                  placeholder="e.g. Hybrid Inverters"
                  required
                />
              </label>
              <label>
                Short Subtitle
                <input
                  name="description"
                  defaultValue={catForm.description || ''}
                  placeholder="e.g. High-efficiency inverters"
                />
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
                <span>All Categories</span>
              </div>
              <span className="cat-count">{products.length}</span>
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
                  <CategoryIcon name={cat.icon} size={16} />
                  <span>{cat.name}</span>
                  <span className="cat-count">{cat.product_count ?? 0}</span>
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
                  onClick={() => {
                    setCatError('');
                    setCatForm(selectedCategoryObj);
                  }}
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
                    {categories.map((c) => (
                      <option value={c.id} key={c.id}>
                        {c.name}
                      </option>
                    ))}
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
                    step="any"
                    defaultValue={editing.purchase_price ?? 0}
                  />
                </label>
                <label>
                  Selling Price (Rs)
                  <input
                    name="selling_price"
                    type="number"
                    step="any"
                    defaultValue={editing.selling_price ?? 0}
                    required
                  />
                </label>
                <label>
                  Discount Price (Rs, optional)
                  <input
                    name="discount_price"
                    type="number"
                    step="any"
                    defaultValue={editing.discount_price ?? ''}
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

                <div className="full-field media-box">
                  <div className="media-box-head">
                    <div>
                      <strong>
                        <ImagePlus size={16} /> Product Pictures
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
                    <button type="button" className="btn btn-soft btn-sm" onClick={addImageUrl}>
                      Add URL
                    </button>
                  </div>
                  {images.length > 0 && (
                    <div className="media-preview-grid">
                      {images.map((url, idx) => (
                        <div className="media-preview-item" key={`${url}-${idx}`}>
                          <img src={url} alt={`Product ${idx + 1}`} />
                          {idx === 0 && <span className="media-badge">Main</span>}
                          <div className="media-item-actions">
                            {idx !== 0 && (
                              <button
                                type="button"
                                className="media-mini-btn"
                                onClick={() =>
                                  setImages((prev) => [url, ...prev.filter((_, i) => i !== idx)])
                                }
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
                    <td>{money(p.discount_price || p.selling_price)}</td>
                    <td>{p.stock}</td>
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
      const uploaded = await uploadMediaFiles(files);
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
      const uploaded = await uploadMediaFiles(files);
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

function AdminProjects() {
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

          <div className="panel table-wrap">
            <div className="table-toolbar">
              <label className="search-box">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search completed projects..."
                />
              </label>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Category</th>
                  <th>Capacity &amp; Location</th>
                  <th>Media</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="admin-prod-cell">
                        <img
                          className="admin-prod-thumb"
                          src={p.images?.[0] || FALLBACK_IMG}
                          alt={p.title}
                        />
                        <div>
                          <strong>{p.title}</strong>
                          <small>{p.completion_date || 'Completed'}</small>
                        </div>
                      </div>
                    </td>
                    <td>{p.category || 'Uncategorized'}</td>
                    <td>
                      {p.capacity || '-'}
                      {p.location && <small>{p.location}</small>}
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
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="empty-cell">
                      No completed projects in this category yet. Click{' '}
                      <strong>Add Completed Project</strong> to add one.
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

function AdminInstallations() {
  const [subTab, setSubTab] = useState<'gallery' | 'requests'>('gallery');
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
      const uploaded = await uploadMediaFiles(files);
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
    } catch (err: any) {
      setError(err.message || 'Failed to save installation item');
    }
  };

  const deleteItem = async (item: InstallationItem) => {
    if (!confirm(`Delete "${item.title}"?`)) return;
    await api(`/api/admin/installation-gallery/${item.id}`, { method: 'DELETE' });
    await load();
  };

  const updateRequest = async (id: number, status: string) => {
    const reqObj = requests.find((r) => r.id === id);
    await api(`/api/admin/installations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...reqObj, status })
    });
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const deleteRequest = async (id: number) => {
    if (!confirm('Delete this installation request?')) return;
    await api(`/api/admin/installations/${id}`, { method: 'DELETE' });
    setRequests((prev) => prev.filter((r) => r.id !== id));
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
            <span className={`brand-mark ${settings.logo_url ? 'has-logo' : ''}`}>
              {settings.logo_url ? (
                <img
                  src={settings.logo_url}
                  alt={settings.company_name || 'Logo'}
                  className="brand-logo-img"
                />
              ) : (
                <Sun size={28} />
              )}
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
            <span>{settings.phone || '+92 300 1234567'}</span>
            <span>·</span>
            <span>{settings.address || 'Main Market, Pakistan'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminOrders() {
  const [orders, setOrders] = useState<any[]>([]);
  useEffect(() => {
    api('/api/admin/orders').then(setOrders);
  }, []);
  const update = async (id: number, status: string) => {
    await api(`/api/admin/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
    setOrders((v) => v.map((o) => (o.id === id ? { ...o, status } : o)));
  };
  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Orders</h1>
          <p>Online and physical sales</p>
        </div>
      </div>
      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Source</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>{o.order_number}</td>
                <td>
                  {o.customer_name || o.customer_name_db || 'Guest'}
                  <small>{o.phone}</small>
                </td>
                <td>{o.source}</td>
                <td>{money(o.total)}</td>
                <td>
                  <select
                    className="status-select"
                    value={o.status}
                    onChange={(e) => update(o.id, e.target.value)}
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

function AdminExpenses() {
  const [expenses, setExpenses] = useState<any[]>([]);
  const load = () => api('/api/admin/expenses').then(setExpenses);
  useEffect(() => {
    load();
  }, []);
  const add = async (e: any) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await api('/api/admin/expenses', {
      method: 'POST',
      body: JSON.stringify({
        title: f.get('title'),
        category: f.get('category'),
        amount: f.get('amount'),
        date: f.get('date')
      })
    });
    e.currentTarget.reset();
    load();
  };
  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Expenses</h1>
          <p>Record operating costs</p>
        </div>
      </div>
      <form className="panel expense-form" onSubmit={add}>
        <input name="title" placeholder="Expense title" required />
        <input name="category" placeholder="Category" />
        <input name="amount" type="number" placeholder="Amount" required />
        <input name="date" type="date" />
        <button className="btn btn-primary">Add Expense</button>
      </form>
      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((x) => (
              <tr key={x.id}>
                <td>{x.title}</td>
                <td>{x.category}</td>
                <td>{money(x.amount)}</td>
                <td>{x.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminSettings({
  onSaved,
  onOpenQR,
  onOpenBackup
}: {
  onSaved: () => void;
  onOpenQR: () => void;
  onOpenBackup: () => void;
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
    });
  }, []);

  const updateField = (key: keyof SiteSettings, val: string) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingLogo(true);
    setErrMsg('');
    try {
      const uploaded = await uploadMediaFiles(files);
      if (uploaded[0]?.url) updateField('logo_url', uploaded[0].url);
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
      await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form)
      });
      onSaved();
      setSavedMsg(
        'Profile, company information, and website logo have been updated across the website and POS bills!'
      );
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
              <span className={`brand-mark ${form.logo_url ? 'has-logo' : ''}`}>
                {form.logo_url ? (
                  <img src={form.logo_url} alt="Website logo" className="brand-logo-img" />
                ) : (
                  <Sun size={24} />
                )}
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
  const [discount, setDiscount] = useState(0);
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
  const total = Math.max(0, subtotal - Number(discount || 0));

  const completeSale = async () => {
    if (!bill.length) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await api('/api/admin/pos/sale', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: customerName,
          phone: customerPhone,
          payment_method: paymentMethod,
          discount: Number(discount || 0),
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
      setDiscount(0);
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
              {settings.logo_url && (
                <img src={settings.logo_url} alt={settings.company_name || 'Logo'} className="pos-receipt-logo" />
              )}
              <strong>{settings.company_name || 'Salman Solar & Electronics'}</strong>
              {settings.tagline && <small>{settings.tagline}</small>}
              <small>
                Shop Phone: {settings.phone || '+92 300 1234567'} · Email:{' '}
                {settings.email || 'sales@salmanelectronics.pk'}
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
              Thank you for your business! For support call {settings.phone || '+92 300 1234567'} or
              email {settings.email || 'sales@salmanelectronics.pk'}.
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
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (optional)"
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
                    type="number"
                    min="0"
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value || 0))}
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
  refreshCatalog
}: {
  categories: Category[];
  refreshCatalog: () => Promise<void>;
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

function AdminBackup({ onRestored }: { onRestored: () => Promise<void> }) {
  const [snapshots, setSnapshots] = useState<Array<{ name: string; size: number; created_at: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadSnapshots = useCallback(() => {
    api('/api/admin/backup/list').then(setSnapshots).catch(() => {});
  }, []);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  const downloadAuthenticated = async (endpoint: string, filename: string) => {
    setErr('');
    const token = localStorage.getItem('admin_token');
    const res = await fetch(endpoint, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({ message: 'Download failed' }));
      setErr(body.message);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveServerSnapshot = async () => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const r = await api('/api/admin/backup/save-local', { method: 'POST' });
      setMsg(`Server backup snapshot saved: ${r.filename}`);
      loadSnapshots();
    } catch (e: any) {
      setErr(e.message || 'Could not save snapshot');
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
      setMsg(
        `${r.message} Products restored: ${r.restoredCounts?.products ?? 0}, Categories: ${
          r.restoredCounts?.categories ?? 0
        }, Projects: ${r.restoredCounts?.completed_projects ?? 0}.`
      );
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
        `Restore entire database from server snapshot "${filename}"? Current records will be replaced.`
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
      setMsg(
        `${r.message} Products restored: ${r.restoredCounts?.products ?? 0}, Categories: ${
          r.restoredCounts?.categories ?? 0
        }.`
      );
    } catch (error: any) {
      setErr(error.message || 'Restore failed');
    } finally {
      setBusy(false);
    }
  };

  const deleteSnapshot = async (filename: string) => {
    if (!confirm(`Delete backup snapshot "${filename}"?`)) return;
    await api(`/api/admin/backup/local/${encodeURIComponent(filename)}`, { method: 'DELETE' });
    loadSnapshots();
  };

  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <div className="admin-content">
      <div className="admin-heading">
        <div>
          <h1>Database Backup &amp; Disaster Recovery</h1>
          <p>
            Back up your entire MySQL database and restore it anytime — even if the database was
            completely wiped or destroyed.
          </p>
        </div>
      </div>

      {msg && (
        <div className="form-success">
          <CheckCircle2 size={18} /> <span>{msg}</span>
        </div>
      )}
      {err && <div className="form-error">{err}</div>}

      <div className="backup-grid">
        <section className="panel backup-card">
          <h3>1. Create &amp; Download Backup</h3>
          <p>
            Save a full copy of all products, categories, projects, installations, orders, POS sales,
            customers, and settings.
          </p>
          <div className="backup-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                downloadAuthenticated('/api/admin/backup/download', `salman-backup-${stamp}.json`)
              }
            >
              <Download size={16} /> Download Full Backup (.json)
            </button>
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={() =>
                downloadAuthenticated('/api/admin/backup/sql', `salman-backup-${stamp}.sql`)
              }
            >
              <Download size={16} /> Download MySQL Dump (.sql)
            </button>
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={saveServerSnapshot}
            >
              <Database size={16} /> Save Snapshot on Server
            </button>
          </div>
        </section>

        <section className="panel backup-card">
          <h3>2. Restore Destroyed / Lost Database</h3>
          <p>
            If your MySQL database is ever dropped or corrupted, the system automatically recreates
            the empty schema on login, and you can upload your <code>.json</code> backup file here
            to restore 100% of your data immediately.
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
        <h3>Saved Server Snapshots ({snapshots.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Snapshot File</th>
              <th>Created</th>
              <th>Size</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {snapshots.map((s) => (
              <tr key={s.name}>
                <td><strong>{s.name}</strong></td>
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
                        s.name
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
                  No server snapshots saved yet. Click <strong>Save Snapshot on Server</strong> above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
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

export default function App() {
  const [cart, setCart] = useState<CartItem[]>(() => JSON.parse(localStorage.getItem('cart') || '[]'));
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<SiteSettings>({});

  const loadPublicData = useCallback(() => {
    fetch('/api/products')
      .then((r) => r.json())
      .then(setProducts)
      .catch(() => setProducts([]));
    fetch('/api/categories')
      .then((r) => r.json())
      .then(setCategories)
      .catch(() => setCategories([]));
    fetch('/api/settings')
      .then((r) => r.json())
      .then(setSettings)
      .catch(() => setSettings({}));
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
    <Routes>
      <Route path="/admin/login" element={<AdminLogin settings={settings} />} />
      <Route path="/admin/*" element={<Admin settings={settings} onDataChange={loadPublicData} />} />
      <Route
        path="*"
        element={
          <>
            <Header cartCount={cart.reduce((n, i) => n + i.quantity, 0)} settings={settings} />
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
              <Route path="/about" element={<SimplePage kind="about" />} />
              <Route path="/services" element={<InstallationPage settings={settings} />} />
              <Route path="/projects" element={<ProjectsPage settings={settings} />} />
              <Route path="/contact" element={<SimplePage kind="contact" />} />
            </Routes>
            <Footer settings={settings} />
            <WhatsApp settings={settings} />
          </>
        }
      />
    </Routes>
  );
}
