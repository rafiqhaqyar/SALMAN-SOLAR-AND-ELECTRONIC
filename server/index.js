import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  pool,
  supabaseAuth,
  supabaseAdmin,
  query,
  withTransaction,
  assertDbConfigured,
  assertSupabaseAuthConfigured
} from './lib/supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const UPLOADS_DIR = path.join(ROOT_DIR, 'server', 'uploads');
const BACKUPS_DIR = path.join(ROOT_DIR, 'server', 'backups');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const app = express();
const port = Number(process.env.PORT || 5000);
const storageBucket = String(process.env.SUPABASE_STORAGE_BUCKET || 'salman_electronics').trim();

const ALLOWED_MEDIA_FOLDERS = new Set([
  'products',
  'categories',
  'projects',
  'installations',
  'branding',
  'banners',
  'media'
]);

const ALLOWED_STAFF_ROLES = new Set([
  'Super Admin',
  'Editor',
  'Manager',
  'Sales Staff',
  'Inventory Staff',
  'Accountant',
  'Installation Staff'
]);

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

const toFlag = (v, fallback = 0) => {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return Number(v) ? 1 : 0;
};

const formatProduct = (p) => ({
  ...p,
  id: Number(p.id),
  category_id: p.category_id !== null && p.category_id !== undefined ? Number(p.category_id) : null,
  category_parent_id:
    p.category_parent_id !== null && p.category_parent_id !== undefined
      ? Number(p.category_parent_id)
      : null,
  purchase_price: Number(p.purchase_price || 0),
  selling_price: Number(p.selling_price || 0),
  discount_price:
    p.discount_price !== null && p.discount_price !== undefined ? Number(p.discount_price) : null,
  stock: Number(p.stock || 0),
  min_stock: Number(p.min_stock || 0),
  offer_percent: Number(p.offer_percent || 0),
  offer_label: String(p.offer_label || ''),
  extra_info: String(p.extra_info || ''),
  featured: toFlag(p.featured, 0),
  best_selling: toFlag(p.best_selling, 0),
  published: toFlag(p.published, 1),
  images: parseMedia(p.images),
  videos: parseMedia(p.videos)
});

const formatCompletedProject = (p) => ({
  ...p,
  id: Number(p.id),
  category_id: p.category_id !== null && p.category_id !== undefined ? Number(p.category_id) : null,
  featured: toFlag(p.featured, 0),
  published: toFlag(p.published, 1),
  images: parseMedia(p.images),
  videos: parseMedia(p.videos)
});

const formatUser = (u) => ({
  id: Number(u.id),
  auth_user_id: u.auth_user_id || null,
  name: u.name,
  email: u.email,
  role_id: u.role_id !== null && u.role_id !== undefined ? Number(u.role_id) : null,
  active: toFlag(u.active, 1),
  created_at: u.created_at,
  role: u.role || ''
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
      ? `SELECT id FROM public."${table}" WHERE slug = $1 AND id <> $2 LIMIT 1`
      : `SELECT id FROM public."${table}" WHERE slug = $1 LIMIT 1`;
    const { rows } = await query(sql, params);
    if (!rows.length) return candidate;
    candidate = `${base}-${counter++}`;
  }
}

let schemaVerified = false;
async function ensureSchemaTables() {
  if (schemaVerified) return;
  assertDbConfigured();
  const { rows: existing } = await query("SELECT to_regclass('public.roles') AS tbl");
  if (existing[0]?.tbl) {
    schemaVerified = true;
    return;
  }

  const migrationsDir = MIGRATIONS_DIR;
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sqlText = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    if (sqlText.trim()) {
      await pool.query(sqlText);
    }
  }
  schemaVerified = true;
}

async function findAuthUserByEmail(email) {
  if (!supabaseAdmin) return null;
  let page = 1;
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const match = (data?.users || []).find(
      (u) => String(u.email || '').toLowerCase() === email.toLowerCase()
    );
    if (match) return match;
    if (!data?.users || data.users.length < 200) return null;
    page += 1;
  }
}

async function ensureSupabaseAuthAccount({ email, password, name, roleId, active = true }) {
  assertSupabaseAuthConfigured();
  let authUser = await findAuthUserByEmail(email);
  if (!authUser) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, role_id: roleId }
    });
    if (error) throw new Error(error.message);
    authUser = data.user;
  }
  if (!active && authUser?.id) {
    await supabaseAdmin.auth.admin.updateUserById(authUser.id, { ban_duration: '876000h' });
  }
  return authUser;
}

async function syncSeedUser({ name, email, password, roleId }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) return;

  let authUserId = null;
  if (supabaseAdmin) {
    const authUser = await ensureSupabaseAuthAccount({
      email: normalizedEmail,
      password,
      name,
      roleId,
      active: true
    });
    authUserId = authUser?.id || null;
  }

  const { rows: existing } = await query(
    'SELECT id, auth_user_id FROM public.users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [normalizedEmail]
  );
  if (!existing.length) {
    await query(
      `INSERT INTO public.users (auth_user_id, name, email, password, role_id, active)
       VALUES ($1, $2, $3, '', $4, TRUE)
       ON CONFLICT (email) DO NOTHING`,
      [authUserId, name, normalizedEmail, roleId]
    );
  } else if (authUserId && !existing[0].auth_user_id) {
    await query('UPDATE public.users SET auth_user_id = $1 WHERE id = $2', [
      authUserId,
      existing[0].id
    ]);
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
    await query('INSERT INTO public.roles (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [
      id,
      name
    ]);
  }

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@salmanelectronics.pk';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@12345';
  const { rows: adminRow } = await query(
    'SELECT id, auth_user_id FROM public.users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [adminEmail]
  );
  if (!adminRow.length || !adminRow[0].auth_user_id) {
    try {
      await syncSeedUser({
        name: 'Super Admin',
        email: adminEmail,
        password: adminPassword,
        roleId: 1
      });
    } catch (syncErr) {
      console.warn('Admin Supabase Auth sync skipped:', syncErr.message);
    }
  }

  const editorEmail = process.env.EDITOR_EMAIL || 'editor@salmanelectronics.pk';
  const editorPassword = process.env.EDITOR_PASSWORD || 'Editor@12345';
  const { rows: editorCountRows } = await query(
    'SELECT COUNT(*)::int AS count FROM public.users WHERE role_id = 7'
  );
  if (!editorCountRows[0]?.count) {
    try {
      await syncSeedUser({
        name: 'Editor User',
        email: editorEmail,
        password: editorPassword,
        roleId: 7
      });
    } catch (syncErr) {
      console.warn('Editor Supabase Auth sync skipped:', syncErr.message);
    }
  }

  // Ensure default seed data exists if categories table is empty
  const { rows: catCountRows } = await query('SELECT COUNT(*)::int AS count FROM public.categories');
  if (!catCountRows[0]?.count) {
    const seedPath = path.join(MIGRATIONS_DIR, '004_seed_defaults.sql');
    if (fs.existsSync(seedPath)) {
      await pool.query(fs.readFileSync(seedPath, 'utf8'));
    }
  }
}

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(compression());
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false
  })
);

const allowedOrigins = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true
  })
);
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(UPLOADS_DIR, { dotfiles: 'deny', fallthrough: false }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please wait 15 minutes and try again.' }
});

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(BACKUPS_DIR, { recursive: true });

const diskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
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
  storage: storageBucket && supabaseAdmin ? multer.memoryStorage() : diskStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (allowedMimeTypes.has(file.mimetype) && allowedExtensions.has(ext)) {
      return cb(null, true);
    }
    cb(
      new Error(
        'Unsupported file type. Upload JPG, PNG, WebP, GIF images or MP4, WebM, MOV short videos.'
      )
    );
  }
});

const AUTH_CACHE_TTL_MS = 45 * 1000;
const authCache = new Map();

function invalidateAuthCache({ token, userId } = {}) {
  if (token) authCache.delete(token);
  if (userId) {
    for (const [k, v] of authCache.entries()) {
      if (v?.user?.id === Number(userId)) authCache.delete(k);
    }
  }
}

async function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return res.status(401).json({ message: 'Authentication required' });

  const cached = authCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    req.user = cached.user;
    req.accessToken = token;
    return next();
  }
  if (cached) authCache.delete(token);

  try {
    assertSupabaseAuthConfigured();
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ message: 'Invalid or expired session' });
    }

    const authUser = data.user;
    let { rows } = await query(
      `SELECT u.id, u.auth_user_id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role
       FROM public.users u
       LEFT JOIN public.roles r ON r.id = u.role_id
       WHERE u.auth_user_id = $1 OR LOWER(u.email) = LOWER($2)
       LIMIT 1`,
      [authUser.id, authUser.email || '']
    );

    let profile = rows[0];
    if (!profile && authUser.email) {
      const email = authUser.email.trim().toLowerCase();
      const displayName =
        String(authUser.user_metadata?.name || '').trim() ||
        email.split('@')[0] ||
        'Super Admin';
      const metaRole = Number(authUser.user_metadata?.role_id || 1);
      const roleId = [1, 2, 3, 4, 5, 6, 7].includes(metaRole) ? metaRole : 1;
      await query(
        `INSERT INTO public.users (auth_user_id, name, email, password, role_id, active)
         VALUES ($1, $2, $3, '', $4, TRUE)
         ON CONFLICT (email) DO UPDATE SET auth_user_id = EXCLUDED.auth_user_id`,
        [authUser.id, displayName, email, roleId]
      );
      const refetched = await query(
        `SELECT u.id, u.auth_user_id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role
         FROM public.users u
         LEFT JOIN public.roles r ON r.id = u.role_id
         WHERE u.auth_user_id = $1
         LIMIT 1`,
        [authUser.id]
      );
      profile = refetched.rows[0];
    }

    if (!profile || !profile.active) {
      return res.status(401).json({ message: 'Account not found or inactive' });
    }

    if (!profile.auth_user_id) {
      await query('UPDATE public.users SET auth_user_id = $1 WHERE id = $2', [
        authUser.id,
        profile.id
      ]);
      profile.auth_user_id = authUser.id;
    }

    const formatted = formatUser(profile);
    if (authCache.size > 500) {
      const firstKey = authCache.keys().next().value;
      if (firstKey) authCache.delete(firstKey);
    }
    authCache.set(token, { user: formatted, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
    req.user = formatted;
    req.accessToken = token;
    next();
  } catch (err) {
    res.status(401).json({ message: err.message || 'Invalid or expired session' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'Super Admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
}

function requireStaff(req, res, next) {
  if (!req.user?.role || !ALLOWED_STAFF_ROLES.has(req.user.role)) {
    return res.status(403).json({ message: 'Authorized admin or staff access required' });
  }
  next();
}

function extractBucketObjectPath(url) {
  if (!url || !storageBucket) return null;
  const marker = `/storage/v1/object/public/${storageBucket}/`;
  const idx = String(url).indexOf(marker);
  if (idx === -1) return null;
  const rawPath = String(url).slice(idx + marker.length).split('?')[0];
  try {
    return decodeURIComponent(rawPath).replace(/^\/+/, '') || null;
  } catch {
    return rawPath.replace(/^\/+/, '') || null;
  }
}

async function isMediaUrlReferenced(url) {
  const likePattern = `%${url}%`;
  const [prodR, catR, projR, galR, setR] = await Promise.all([
    query(
      'SELECT 1 FROM public.products WHERE images::text ILIKE $1 OR videos::text ILIKE $1 LIMIT 1',
      [likePattern]
    ),
    query('SELECT 1 FROM public.categories WHERE image_url = $1 LIMIT 1', [url]),
    query(
      'SELECT 1 FROM public.completed_projects WHERE images::text ILIKE $1 OR videos::text ILIKE $1 LIMIT 1',
      [likePattern]
    ),
    query('SELECT 1 FROM public.installation_gallery WHERE image_url = $1 LIMIT 1', [url]),
    query('SELECT 1 FROM public.settings WHERE "value" = $1 LIMIT 1', [url])
  ]);
  return Boolean(
    prodR.rows.length ||
      catR.rows.length ||
      projR.rows.length ||
      galR.rows.length ||
      setR.rows.length
  );
}

async function cleanupUnusedBucketMedia(candidateUrls = []) {
  if (!storageBucket || !supabaseAdmin) return;
  const uniqueUrls = [...new Set(candidateUrls.filter(Boolean))];
  const pathsToRemove = [];
  for (const url of uniqueUrls) {
    const objectPath = extractBucketObjectPath(url);
    if (!objectPath) continue;
    try {
      const stillUsed = await isMediaUrlReferenced(url);
      if (!stillUsed) pathsToRemove.push(objectPath);
    } catch {
      // skip cleanup on check error
    }
  }
  if (pathsToRemove.length) {
    await supabaseAdmin.storage.from(storageBucket).remove(pathsToRemove).catch(() => {});
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    assertDbConfigured();
    await query('SELECT 1');
    res.json({
      ok: true,
      database: 'supabase-postgresql',
      auth: Boolean(supabaseAuth && supabaseAdmin)
    });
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
    assertDbConfigured();
    assertSupabaseAuthConfigured();

    await ensureSchemaTables();

    let { data: signInData, error: signInError } = await supabaseAuth.auth.signInWithPassword({
      email,
      password
    });

    // Seamless migration fallback if user was restored from a legacy MySQL JSON backup
    if (signInError || !signInData?.session) {
      const { rows: legacyRows } = await query(
        `SELECT u.*, r.name AS role
         FROM public.users u
         LEFT JOIN public.roles r ON r.id = u.role_id
         WHERE LOWER(u.email) = LOWER($1)
         LIMIT 1`,
        [email]
      );
      const legacyUser = legacyRows[0];
      if (
        legacyUser &&
        legacyUser.active &&
        legacyUser.password &&
        legacyUser.password.startsWith('$2') &&
        bcrypt.compareSync(password, legacyUser.password)
      ) {
        const authUser = await ensureSupabaseAuthAccount({
          email,
          password,
          name: legacyUser.name,
          roleId: legacyUser.role_id,
          active: true
        });
        if (authUser?.id) {
          await query('UPDATE public.users SET auth_user_id = $1 WHERE id = $2', [
            authUser.id,
            legacyUser.id
          ]);
        }
        const retry = await supabaseAuth.auth.signInWithPassword({ email, password });
        signInData = retry.data;
        signInError = retry.error;
      }
    }

    if (signInError || !signInData?.session || !signInData?.user) {
      const msg = String(signInError?.message || '').toLowerCase();
      if (signInError?.status === 404 || msg.includes('invalid path')) {
        return res.status(502).json({
          message: 'Supabase Auth URL misconfiguration. Verify SUPABASE_URL is the project origin.'
        });
      }
      if (msg.includes('email not confirmed')) {
        return res.status(401).json({
          message: 'Email is not confirmed in Supabase Authentication.'
        });
      }
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    let { rows } = await query(
      `SELECT u.*, r.name AS role
       FROM public.users u
       LEFT JOIN public.roles r ON r.id = u.role_id
       WHERE u.auth_user_id = $1 OR LOWER(u.email) = LOWER($2)
       LIMIT 1`,
      [signInData.user.id, email]
    );

    let user = rows[0];
    if (!user) {
      const displayName =
        String(signInData.user.user_metadata?.name || '').trim() ||
        email.split('@')[0] ||
        'Super Admin';
      const metaRole = Number(signInData.user.user_metadata?.role_id || 1);
      const roleId = [1, 2, 3, 4, 5, 6, 7].includes(metaRole) ? metaRole : 1;
      await query(
        `INSERT INTO public.users (auth_user_id, name, email, password, role_id, active)
         VALUES ($1, $2, $3, '', $4, TRUE)
         ON CONFLICT (email) DO UPDATE SET auth_user_id = EXCLUDED.auth_user_id`,
        [signInData.user.id, displayName, email, roleId]
      );
      const refetched = await query(
        `SELECT u.*, r.name AS role
         FROM public.users u
         LEFT JOIN public.roles r ON r.id = u.role_id
         WHERE u.auth_user_id = $1
         LIMIT 1`,
        [signInData.user.id]
      );
      user = refetched.rows[0];
    }

    if (!user || !user.active) {
      return res.status(403).json({ message: 'Account is inactive or not authorized' });
    }

    if (!user.auth_user_id) {
      await query('UPDATE public.users SET auth_user_id = $1 WHERE id = $2', [
        signInData.user.id,
        user.id
      ]);
      user.auth_user_id = signInData.user.id;
    }

    res.json({
      token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
      user: formatUser(user)
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Login failed' });
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  const refreshToken = String(req.body?.refresh_token || '').trim();
  if (!refreshToken) return res.status(400).json({ message: 'Refresh token is required' });
  try {
    assertSupabaseAuthConfigured();
    const { data, error } = await supabaseAuth.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data?.session?.access_token) {
      return res.status(401).json({ message: error?.message || 'Session expired. Please sign in again.' });
    }
    res.json({
      token: data.session.access_token,
      refresh_token: data.session.refresh_token
    });
  } catch (err) {
    res.status(401).json({ message: err.message || 'Session refresh failed' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '').trim();
  if (token) invalidateAuthCache({ token });
  if (token && supabaseAdmin) {
    try {
      await supabaseAdmin.auth.admin.signOut(token);
    } catch {
      // Best-effort server signout; client also clears local session
    }
  }
  res.json({ ok: true, message: 'Signed out' });
});

app.get('/api/auth/me', auth, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.auth_user_id, u.name, u.email, u.active, u.role_id, u.created_at, r.name AS role
       FROM public.users u
       LEFT JOIN public.roles r ON r.id = u.role_id
       WHERE u.id = $1
       LIMIT 1`,
      [req.user.id]
    );
    const user = rows[0];
    if (!user || !user.active) {
      return res.status(401).json({ message: 'Account not found or inactive' });
    }
    res.json(formatUser(user));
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
    assertSupabaseAuthConfigured();
    const { rows } = await query(
      `SELECT u.*, r.name AS role
       FROM public.users u
       LEFT JOIN public.roles r ON r.id = u.role_id
       WHERE u.id = $1
       LIMIT 1`,
      [req.user.id]
    );
    const user = rows[0];
    if (!user || !user.active) {
      return res.status(404).json({ message: 'User account not found' });
    }

    const { rows: dupRows } = await query(
      'SELECT id FROM public.users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1',
      [email, user.id]
    );
    if (dupRows.length) {
      return res.status(409).json({ message: 'This email is already in use by another account' });
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is incorrect' });
      }
      const { error: verifyErr } = await supabaseAuth.auth.signInWithPassword({
        email: user.email,
        password: currentPassword
      });
      if (verifyErr) {
        return res.status(400).json({ message: 'Current password is incorrect' });
      }
    }

    if (user.auth_user_id) {
      const updatePayload = {
        email,
        email_confirm: true,
        user_metadata: { name, role_id: user.role_id }
      };
      if (newPassword) updatePayload.password = newPassword;

      const { error: authUpdateErr } = await supabaseAdmin.auth.admin.updateUserById(
        user.auth_user_id,
        updatePayload
      );
      if (authUpdateErr) {
        return res.status(400).json({ message: authUpdateErr.message });
      }
    }

    await query('UPDATE public.users SET name = $1, email = $2 WHERE id = $3', [
      name,
      email,
      user.id
    ]);
    invalidateAuthCache({ userId: user.id });

    let nextToken = req.accessToken;
    if (newPassword) {
      const { data: reAuth } = await supabaseAuth.auth.signInWithPassword({
        email,
        password: newPassword
      });
      if (reAuth?.session?.access_token) nextToken = reAuth.session.access_token;
    }

    const updatedUser = formatUser({ ...user, name, email });
    res.json({ token: nextToken, user: updatedUser, message: 'Account updated successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to update profile' });
  }
});

app.get('/api/admin/users', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.auth_user_id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role
       FROM public.users u
       LEFT JOIN public.roles r ON r.id = u.role_id
       ORDER BY u.id ASC`
    );
    res.json(rows.map(formatUser));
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

  let createdAuthUserId = null;
  try {
    assertSupabaseAuthConfigured();
    const { rows: dup } = await query(
      'SELECT id FROM public.users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, role_id: roleId }
    });
    if (authErr || !authData?.user) {
      return res.status(400).json({ message: authErr?.message || 'Could not create auth user' });
    }
    createdAuthUserId = authData.user.id;

    const { rows: inserted } = await query(
      `INSERT INTO public.users (auth_user_id, name, email, password, role_id, active)
       VALUES ($1, $2, $3, '', $4, TRUE)
       RETURNING id`,
      [createdAuthUserId, name, email, roleId]
    );

    const { rows } = await query(
      `SELECT u.id, u.auth_user_id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role
       FROM public.users u
       LEFT JOIN public.roles r ON r.id = u.role_id
       WHERE u.id = $1`,
      [inserted[0].id]
    );
    res.status(201).json(formatUser(rows[0]));
  } catch (err) {
    if (createdAuthUserId && supabaseAdmin) {
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
    }
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/admin/users/:id', auth, requireAdmin, async (req, res) => {
  const targetId = Number(req.params.id);
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const newPassword = String(req.body?.password || '');
  const roleId = req.body?.role_id !== undefined ? Number(req.body.role_id) : undefined;
  const activeBool = req.body?.active !== undefined ? Boolean(req.body.active) : undefined;

  if (!targetId) return res.status(400).json({ message: 'Invalid user ID' });
  if (!name || !email) return res.status(400).json({ message: 'Username and email are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'Invalid email address' });
  }
  if (newPassword && newPassword.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }

  try {
    assertSupabaseAuthConfigured();
    const { rows: existingRows } = await query(
      'SELECT * FROM public.users WHERE id = $1 LIMIT 1',
      [targetId]
    );
    const existing = existingRows[0];
    if (!existing) return res.status(404).json({ message: 'User not found' });
    if (targetId === req.user.id && activeBool === false) {
      return res.status(400).json({ message: 'You cannot deactivate your own active admin account' });
    }

    const { rows: dup } = await query(
      'SELECT id FROM public.users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1',
      [email, targetId]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'Email already used by another account' });
    }

    const nextRoleId = roleId && [1, 7].includes(roleId) ? roleId : existing.role_id;
    const nextActive = activeBool !== undefined ? activeBool : Boolean(existing.active);

    if (existing.auth_user_id) {
      const updatePayload = {
        email,
        email_confirm: true,
        ban_duration: nextActive ? 'none' : '876000h',
        user_metadata: { name, role_id: nextRoleId }
      };
      if (newPassword) updatePayload.password = newPassword;

      const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(
        existing.auth_user_id,
        updatePayload
      );
      if (authErr) return res.status(400).json({ message: authErr.message });
    }

    await query(
      'UPDATE public.users SET name = $1, email = $2, role_id = $3, active = $4 WHERE id = $5',
      [name, email, nextRoleId, nextActive, targetId]
    );
    invalidateAuthCache({ userId: targetId });

    const { rows } = await query(
      `SELECT u.id, u.auth_user_id, u.name, u.email, u.role_id, u.active, u.created_at, r.name AS role
       FROM public.users u
       LEFT JOIN public.roles r ON r.id = u.role_id
       WHERE u.id = $1`,
      [targetId]
    );
    res.json(formatUser(rows[0]));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/users/:id', auth, requireAdmin, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!targetId) return res.status(400).json({ message: 'Invalid user ID' });
  if (targetId === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete your own logged-in account' });
  }
  try {
    const { rows } = await query(
      'SELECT id, auth_user_id FROM public.users WHERE id = $1 LIMIT 1',
      [targetId]
    );
    const target = rows[0];
    await query('DELETE FROM public.users WHERE id = $1', [targetId]);
    invalidateAuthCache({ userId: targetId });
    if (target?.auth_user_id && supabaseAdmin) {
      await supabaseAdmin.auth.admin.deleteUser(target.auth_user_id).catch(() => {});
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/settings', async (_req, res) => {
  try {
    const { rows } = await query('SELECT "key", "value" FROM public.settings');
    res.setHeader('Cache-Control', 'no-store');
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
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
  try {
    const { rows: prevLogoRows } = await query(
      `SELECT "value" FROM public.settings WHERE "key" = 'logo_url' LIMIT 1`
    );
    const prevLogo = prevLogoRows[0]?.value || '';
    let nextLogo = prevLogo;

    await withTransaction(async (client) => {
      for (const [key, rawValue] of Object.entries(req.body || {})) {
        if (!ALLOWED_SETTING_KEYS.has(key)) continue;
        let val = String(rawValue ?? '').trim();
        if (key === 'logo_url' || key === 'public_url') {
          val = val ? sanitizeUrl(val) : '';
        }
        if (key === 'logo_url') nextLogo = val;
        await client.query(
          `INSERT INTO public.settings ("key", "value")
           VALUES ($1, $2)
           ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"`,
          [key, val]
        );
      }
    });
    if (prevLogo && prevLogo !== nextLogo) {
      await cleanupUnusedBucketMedia([prevLogo]);
    }
    const { rows: updatedRows } = await query('SELECT "key", "value" FROM public.settings');
    res.json({
      ...Object.fromEntries(updatedRows.map((r) => [r.key, r.value])),
      message: 'Settings saved'
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Public & Admin Categories (supports parent categories, subcategories & category pictures)
async function queryCategoriesWithCounts(onlyPublished = false) {
  const { rows: cats } = await query(
    `SELECT c.*, pc.name AS parent_name,
            COUNT(${onlyPublished ? 'CASE WHEN p.published = TRUE THEN 1 END' : 'p.id'})::int AS direct_count
     FROM public.categories c
     LEFT JOIN public.categories pc ON pc.id = c.parent_id
     LEFT JOIN public.products p ON p.category_id = c.id
     GROUP BY c.id, pc.name
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  const directMap = new Map(cats.map((c) => [Number(c.id), Number(c.direct_count || 0)]));
  const childMap = new Map();
  for (const c of cats) {
    if (c.parent_id) {
      const pid = Number(c.parent_id);
      if (!childMap.has(pid)) childMap.set(pid, []);
      childMap.get(pid).push(Number(c.id));
    }
  }
  return cats.map((c) => {
    const cid = Number(c.id);
    const childIds = childMap.get(cid) || [];
    const childSum = childIds.reduce((s, childId) => s + (directMap.get(childId) || 0), 0);
    return {
      ...c,
      id: cid,
      parent_id: c.parent_id !== null && c.parent_id !== undefined ? Number(c.parent_id) : null,
      direct_count: Number(c.direct_count || 0),
      product_count: Number(c.direct_count || 0) + childSum,
      sort_order: Number(c.sort_order || 0)
    };
  });
}

app.get('/api/categories', async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=5, stale-while-revalidate=15');
    res.json(await queryCategoriesWithCounts(true));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/categories', auth, async (_req, res) => {
  try {
    res.json(await queryCategoriesWithCounts(false));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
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
    const { rows: dup } = await query(
      'SELECT id FROM public.categories WHERE LOWER(name) = LOWER($1) LIMIT 1',
      [name]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'A category with this name already exists' });
    }

    const slug = await ensureUniqueSlug('categories', req.body?.slug || name);
    const { rows } = await query(
      `INSERT INTO public.categories (parent_id, name, slug, description, icon, image_url, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [parentId, name, slug, description, icon, imageUrl, sortOrder]
    );
    res.status(201).json({ ...rows[0], id: Number(rows[0].id), product_count: 0, message: 'Category created' });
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
    const { rows: existing } = await query(
      'SELECT id, image_url FROM public.categories WHERE id = $1 LIMIT 1',
      [id]
    );
    if (!existing.length) return res.status(404).json({ message: 'Category not found' });
    const prevImageUrl = existing[0].image_url || '';

    const { rows: dup } = await query(
      'SELECT id FROM public.categories WHERE LOWER(name) = LOWER($1) AND id <> $2 LIMIT 1',
      [name, id]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'Another category already uses this name' });
    }

    const slug = await ensureUniqueSlug('categories', req.body?.slug || name, id);
    await query(
      `UPDATE public.categories
       SET parent_id = $1, name = $2, slug = $3, description = $4, icon = $5, image_url = $6, sort_order = $7
       WHERE id = $8`,
      [parentId, name, slug, description, icon, imageUrl, sortOrder, id]
    );
    if (prevImageUrl && prevImageUrl !== imageUrl) {
      await cleanupUnusedBucketMedia([prevImageUrl]);
    }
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
  try {
    const { rows: oldRows } = await query(
      'SELECT image_url FROM public.categories WHERE id = $1 LIMIT 1',
      [id]
    );
    const rowCount = await withTransaction(async (client) => {
      if (reassignTo && reassignTo !== id) {
        await client.query('UPDATE public.products SET category_id = $1 WHERE category_id = $2', [
          reassignTo,
          id
        ]);
      }
      const result = await client.query('DELETE FROM public.categories WHERE id = $1', [id]);
      return result.rowCount;
    });
    if (!rowCount) return res.status(404).json({ message: 'Category not found' });
    if (oldRows[0]?.image_url) {
      await cleanupUnusedBucketMedia([oldRows[0].image_url]);
    }
    res.json({ message: 'Category deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Public & Admin Products
app.get('/api/products', async (req, res) => {
  try {
    let sql = `SELECT p.*, c.name AS category, c.slug AS category_slug, c.parent_id AS category_parent_id
               FROM public.products p
               LEFT JOIN public.categories c ON c.id = p.category_id
               WHERE p.published = TRUE`;
    const params = [];

    if (req.query.category && req.query.category !== 'All') {
      params.push(req.query.category);
      const pIdx = params.length;
      sql += ` AND (c.slug = $${pIdx} OR c.name = $${pIdx} OR c.parent_id IN (SELECT id FROM public.categories WHERE slug = $${pIdx} OR name = $${pIdx}))`;
    }
    if (req.query.search) {
      params.push(`%${req.query.search}%`);
      const sIdx = params.length;
      sql += ` AND (p.name ILIKE $${sIdx} OR p.brand ILIKE $${sIdx} OR p.sku ILIKE $${sIdx} OR c.name ILIKE $${sIdx})`;
    }
    if (req.query.featured === 'true') {
      sql += ' AND p.featured = TRUE';
    }
    sql += ' ORDER BY p.created_at DESC, p.id DESC';

    const { rows } = await query(sql, params);
    res.setHeader('Cache-Control', 'public, max-age=5, stale-while-revalidate=15');
    res.json(rows.map(formatProduct));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/products/:slug', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.*, c.name AS category, c.slug AS category_slug
       FROM public.products p
       LEFT JOIN public.categories c ON c.id = p.category_id
       WHERE p.slug = $1
       LIMIT 1`,
      [req.params.slug]
    );
    if (!rows.length) return res.status(404).json({ message: 'Product not found' });
    res.json(formatProduct(rows[0]));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/products', auth, async (req, res) => {
  try {
    let sql = `SELECT p.*, c.name AS category, c.slug AS category_slug, c.parent_id AS category_parent_id
               FROM public.products p
               LEFT JOIN public.categories c ON c.id = p.category_id`;
    const params = [];
    if (req.query.category_id) {
      if (req.query.category_id === 'uncategorized') {
        sql += ' WHERE p.category_id IS NULL';
      } else {
        params.push(Number(req.query.category_id));
        sql += ' WHERE p.category_id = $1';
      }
    }
    sql += ' ORDER BY p.id DESC';
    const { rows } = await query(sql, params);
    res.setHeader('Cache-Control', 'public, max-age=5, stale-while-revalidate=15');
    res.json(rows.map(formatProduct));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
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
    const sellingPrice = Number(b.selling_price || 0);
    const offerPercent = Math.max(0, Math.min(99, Math.round(Number(b.offer_percent || 0))));
    const offerLabel = String(b.offer_label || '').trim() || (offerPercent > 0 ? `${offerPercent}% OFF` : '');
    let discountPrice = b.discount_price ? Number(b.discount_price) : null;
    if (!discountPrice && offerPercent > 0 && sellingPrice > 0) {
      discountPrice = Math.round(sellingPrice * (1 - offerPercent / 100));
    }

    const { rows } = await query(
      `INSERT INTO public.products (
        name, slug, category_id, brand, model, sku, short_description, description, specifications, extra_info,
        purchase_price, selling_price, discount_price, offer_percent, offer_label,
        stock, min_stock, warranty, images, videos,
        featured, best_selling, published
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, $20::jsonb, $21, $22, $23)
      RETURNING id`,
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
        String(b.extra_info || '').trim(),
        Number(b.purchase_price || 0),
        sellingPrice,
        discountPrice,
        offerPercent,
        offerLabel,
        Number(b.stock || 0),
        Number(b.min_stock || 5),
        b.warranty || '',
        images,
        videos,
        Boolean(b.featured),
        Boolean(b.best_selling),
        !(b.published === false || b.published === 0)
      ]
    );
    res.status(201).json({ id: Number(rows[0].id), slug, message: 'Product created' });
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
    const { rows: oldRows } = await query(
      'SELECT images, videos FROM public.products WHERE id = $1 LIMIT 1',
      [id]
    );
    const oldMedia = oldRows[0]
      ? [...parseMedia(oldRows[0].images), ...parseMedia(oldRows[0].videos)]
      : [];

    const slug = await ensureUniqueSlug('products', b.slug || name, id);
    const sku = b.sku && String(b.sku).trim() ? String(b.sku).trim() : null;
    const categoryId = b.category_id ? Number(b.category_id) : null;
    const nextImages = parseMedia(b.images);
    const nextVideos = parseMedia(b.videos);
    const images = JSON.stringify(nextImages);
    const videos = JSON.stringify(nextVideos);
    const sellingPrice = Number(b.selling_price || 0);
    const offerPercent = Math.max(0, Math.min(99, Math.round(Number(b.offer_percent || 0))));
    const offerLabel = String(b.offer_label || '').trim() || (offerPercent > 0 ? `${offerPercent}% OFF` : '');
    let discountPrice = b.discount_price ? Number(b.discount_price) : null;
    if (!discountPrice && offerPercent > 0 && sellingPrice > 0) {
      discountPrice = Math.round(sellingPrice * (1 - offerPercent / 100));
    }

    await query(
      `UPDATE public.products SET
        name = $1, slug = $2, category_id = $3, brand = $4, model = $5, sku = $6,
        short_description = $7, description = $8, specifications = $9, extra_info = $10,
        purchase_price = $11, selling_price = $12, discount_price = $13,
        offer_percent = $14, offer_label = $15,
        stock = $16, min_stock = $17, warranty = $18, images = $19::jsonb, videos = $20::jsonb,
        featured = $21, best_selling = $22, published = $23
       WHERE id = $24`,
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
        String(b.extra_info || '').trim(),
        Number(b.purchase_price || 0),
        sellingPrice,
        discountPrice,
        offerPercent,
        offerLabel,
        Number(b.stock || 0),
        Number(b.min_stock || 5),
        b.warranty || '',
        images,
        videos,
        Boolean(b.featured),
        Boolean(b.best_selling),
        !(b.published === false || b.published === 0),
        id
      ]
    );
    const nextSet = new Set([...nextImages, ...nextVideos]);
    const removed = oldMedia.filter((u) => !nextSet.has(u));
    if (removed.length) await cleanupUnusedBucketMedia(removed);
    res.json({ message: 'Product updated' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/products/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const { rows: oldRows } = await query(
      'SELECT images, videos FROM public.products WHERE id = $1 LIMIT 1',
      [id]
    );
    await query('DELETE FROM public.products WHERE id = $1', [id]);
    if (oldRows[0]) {
      await cleanupUnusedBucketMedia([
        ...parseMedia(oldRows[0].images),
        ...parseMedia(oldRows[0].videos)
      ]);
    }
    res.json({ message: 'Product deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/uploads', auth, requireStaff, (req, res) => {
  upload.array('files', 10)(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Upload failed' });
    }
    try {
      const rawFolder = String(req.query?.folder || 'media').trim().toLowerCase();
      const folder = ALLOWED_MEDIA_FOLDERS.has(rawFolder) ? rawFolder : 'media';
      const uploaded = [];

      for (const f of req.files || []) {
        if (storageBucket && supabaseAdmin) {
          if (!f.buffer) {
            throw new Error('Missing file buffer for Supabase Storage upload');
          }
          const ext = path.extname(f.originalname || '').toLowerCase();
          const safeBase = path
            .basename(f.originalname || 'file', ext)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 32);
          const objectPath = `${folder}/${Date.now()}-${Math.round(Math.random() * 1e6)}-${safeBase || 'media'}${ext}`;
          const { error: uploadErr } = await supabaseAdmin.storage
            .from(storageBucket)
            .upload(objectPath, f.buffer, { contentType: f.mimetype, upsert: false });
          if (uploadErr) throw new Error(uploadErr.message);
          const { data: pub } = supabaseAdmin.storage.from(storageBucket).getPublicUrl(objectPath);
          uploaded.push({
            url: pub.publicUrl,
            path: objectPath,
            bucket: storageBucket,
            name: f.originalname,
            type: f.mimetype.startsWith('video/') ? 'video' : 'image',
            mimetype: f.mimetype,
            size: f.size
          });
        } else {
          uploaded.push({
            url: `/uploads/${f.filename}`,
            name: f.originalname,
            type: f.mimetype.startsWith('video/') ? 'video' : 'image',
            mimetype: f.mimetype,
            size: f.size
          });
        }
      }
      res.json({ files: uploaded });
    } catch (uploadErr) {
      res.status(400).json({ message: uploadErr.message || 'Upload failed' });
    }
  });
});

app.delete('/api/uploads', auth, requireStaff, async (req, res) => {
  try {
    if (!storageBucket || !supabaseAdmin) {
      return res.status(400).json({ message: 'Supabase Storage is not configured' });
    }
    const rawUrl = String(req.body?.url || req.query?.url || '').trim();
    const rawPath = String(req.body?.path || req.query?.path || '').trim().replace(/^\/+/, '');
    const objectPath = rawUrl ? extractBucketObjectPath(rawUrl) : rawPath;
    if (!objectPath) {
      return res.status(400).json({ message: 'Valid storage URL or object path is required' });
    }
    if (rawUrl && (await isMediaUrlReferenced(rawUrl))) {
      return res.status(409).json({ message: 'Media is still referenced by an existing record' });
    }
    const { error: delErr } = await supabaseAdmin.storage.from(storageBucket).remove([objectPath]);
    if (delErr) return res.status(400).json({ message: delErr.message });
    res.json({ deleted: true, path: objectPath, bucket: storageBucket });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Orders
app.post('/api/orders', async (req, res) => {
  const b = req.body || {};
  try {
    const result = await withTransaction(async (client) => {
      let customerId = b.customer_id ? Number(b.customer_id) : null;
      if (!customerId && b.customer_name) {
        const existing = b.phone
          ? (await client.query('SELECT id FROM public.customers WHERE phone = $1 LIMIT 1', [b.phone])).rows
          : [];
        if (existing.length) {
          customerId = Number(existing[0].id);
        } else {
          const custRes = await client.query(
            'INSERT INTO public.customers (name, phone, whatsapp, address, email) VALUES ($1, $2, $3, $4, $5) RETURNING id',
            [b.customer_name, b.phone || '', b.phone || '', b.address || '', b.email || '']
          );
          customerId = Number(custRes.rows[0].id);
        }
      }

      const subtotal = (b.items || []).reduce((sum, i) => sum + Number(i.price) * Number(i.quantity), 0);
      const discount = Number(b.discount || 0);
      const delivery = Number(b.delivery || 0);
      const total = Math.max(0, subtotal - discount + delivery);
      const orderNumber = `ORD-${Date.now().toString().slice(-8)}`;

      const orderRes = await client.query(
        `INSERT INTO public.orders (
          order_number, customer_id, source, status, subtotal, discount, delivery, total,
          payment_method, payment_status, customer_name, phone, address, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING id`,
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
      const orderId = Number(orderRes.rows[0].id);

      for (const item of b.items || []) {
        const { rows: prodRows } = await client.query(
          'SELECT id, stock, purchase_price, selling_price FROM public.products WHERE id = $1 FOR UPDATE',
          [Number(item.product_id)]
        );
        const product = prodRows[0];
        if (!product || Number(product.stock) < Number(item.quantity)) {
          throw new Error(`Insufficient stock for ${item.name || 'product'}`);
        }
        await client.query('UPDATE public.products SET stock = stock - $1 WHERE id = $2', [
          Number(item.quantity),
          product.id
        ]);
        await client.query(
          'INSERT INTO public.inventory_movements (product_id, type, quantity, reference, note) VALUES ($1, $2, $3, $4, $5)',
          [product.id, 'SALE', -Number(item.quantity), orderNumber, 'Website order']
        );
        await client.query(
          'INSERT INTO public.order_items (order_id, product_id, quantity, price, purchase_cost) VALUES ($1, $2, $3, $4, $5)',
          [orderId, product.id, Number(item.quantity), Number(item.price), Number(product.purchase_price || 0)]
        );
      }

      return { id: orderId, orderNumber, total };
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(409).json({ message: err.message });
  }
});

app.get('/api/admin/orders', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT o.*, c.name AS customer_name_db,
              COALESCE((SELECT SUM(p.amount) FROM public.payments p WHERE p.order_id = o.id AND p.status = 'Paid'), 0) AS paid_amount
       FROM public.orders o
       LEFT JOIN public.customers c ON c.id = o.customer_id
       ORDER BY o.id DESC`
    );
    res.json(
      rows.map((o) => {
        const total = Number(o.total || 0);
        const paid =
          o.payment_status === 'Paid' && Number(o.paid_amount || 0) === 0
            ? total
            : Number(o.paid_amount || 0);
        return {
          ...o,
          id: Number(o.id),
          customer_id: o.customer_id ? Number(o.customer_id) : null,
          total,
          subtotal: Number(o.subtotal || 0),
          discount: Number(o.discount || 0),
          delivery: Number(o.delivery || 0),
          paid_amount: paid,
          remaining_balance: Math.max(0, Number((total - paid).toFixed(2)))
        };
      })
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/admin/orders/:id/status', auth, requireAdmin, async (req, res) => {
  try {
    await query('UPDATE public.orders SET status = $1 WHERE id = $2', [
      req.body.status,
      Number(req.params.id)
    ]);
    res.json({ message: 'Status updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Payments Management
app.get('/api/admin/payments', auth, requireAdmin, async (req, res) => {
  try {
    const conditions = [];
    const params = [];

    if (req.query.sale_id) {
      params.push(Number(req.query.sale_id));
      conditions.push(`p.sale_id = $${params.length}`);
    }
    if (req.query.method && req.query.method !== 'All') {
      params.push(String(req.query.method));
      conditions.push(`p.method = $${params.length}`);
    }
    if (req.query.from) {
      params.push(String(req.query.from));
      conditions.push(`COALESCE(p.payment_date, p.created_at)::date >= $${params.length}::date`);
    }
    if (req.query.to) {
      params.push(String(req.query.to));
      conditions.push(`COALESCE(p.payment_date, p.created_at)::date <= $${params.length}::date`);
    }
    if (req.query.search) {
      params.push(`%${String(req.query.search).trim()}%`);
      const idx = params.length;
      conditions.push(
        `(COALESCE(s.sale_number, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx} OR COALESCE(c.phone, '') ILIKE $${idx} OR COALESCE(p.reference, '') ILIKE $${idx} OR p.method ILIKE $${idx})`
      );
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT p.*,
              o.order_number,
              s.sale_number,
              s.total AS sale_total,
              s.paid_amount AS sale_paid_amount,
              s.payment_status AS sale_payment_status,
              GREATEST(0, COALESCE(s.total, 0) - COALESCE(s.paid_amount, 0)) AS remaining_balance,
              c.name AS customer_name,
              c.phone AS customer_phone
       FROM public.payments p
       LEFT JOIN public.orders o ON o.id = p.order_id
       LEFT JOIN public.sales s ON s.id = p.sale_id
       LEFT JOIN public.customers c ON c.id = p.customer_id
       ${whereSql}
       ORDER BY COALESCE(p.payment_date, p.created_at) DESC, p.id DESC`,
      params
    );

    res.json(
      rows.map((r) => ({
        ...r,
        id: Number(r.id),
        sale_id: r.sale_id ? Number(r.sale_id) : null,
        order_id: r.order_id ? Number(r.order_id) : null,
        customer_id: r.customer_id ? Number(r.customer_id) : null,
        amount: Number(r.amount || 0),
        sale_total: r.sale_total !== null && r.sale_total !== undefined ? Number(r.sale_total) : null,
        sale_paid_amount:
          r.sale_paid_amount !== null && r.sale_paid_amount !== undefined
            ? Number(r.sale_paid_amount)
            : null,
        remaining_balance:
          r.remaining_balance !== null && r.remaining_balance !== undefined
            ? Number(r.remaining_balance)
            : 0
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/payments', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const amount = Number(b.amount || 0);
  const method = String(b.method || 'Cash').trim();
  const saleId = b.sale_id ? Number(b.sale_id) : null;
  const orderId = b.order_id ? Number(b.order_id) : null;
  const paymentDate = b.payment_date ? new Date(b.payment_date) : new Date();
  const validDate = Number.isNaN(paymentDate.getTime()) ? new Date() : paymentDate;

  if (!amount || amount <= 0) {
    return res.status(400).json({ message: 'Payment amount must be greater than 0' });
  }
  if (!method) {
    return res.status(400).json({ message: 'Payment method is required' });
  }

  try {
    const result = await withTransaction(async (client) => {
      let customerId = b.customer_id ? Number(b.customer_id) : null;
      let saleSummary = null;

      if (saleId) {
        const { rows: saleRows } = await client.query(
          'SELECT id, sale_number, customer_id, total, paid_amount FROM public.sales WHERE id = $1 FOR UPDATE',
          [saleId]
        );
        const sale = saleRows[0];
        if (!sale) throw new Error('Sales invoice not found');

        const saleTotal = Number(sale.total || 0);
        const alreadyPaid = Number(sale.paid_amount || 0);
        const remaining = Math.max(0, Number((saleTotal - alreadyPaid).toFixed(2)));
        if (remaining <= 0) {
          throw new Error(`Invoice ${sale.sale_number} is already fully paid`);
        }
        if (amount > remaining + 0.01) {
          throw new Error(
            `Payment amount (${amount}) exceeds remaining balance (${remaining}) on ${sale.sale_number}`
          );
        }

        if (!customerId && sale.customer_id) {
          customerId = Number(sale.customer_id);
        }

        const { rows: payRows } = await client.query(
          `INSERT INTO public.payments (order_id, sale_id, customer_id, amount, method, status, reference, payment_date, notes)
           VALUES ($1, $2, $3, $4, $5, 'Paid', $6, $7, $8)
           RETURNING *`,
          [
            orderId,
            saleId,
            customerId,
            amount,
            method,
            String(b.reference || '').trim(),
            validDate.toISOString(),
            String(b.notes || '').trim()
          ]
        );

        const nextPaid = Math.min(saleTotal, Number((alreadyPaid + amount).toFixed(2)));
        const nextStatus = nextPaid >= saleTotal - 0.01 ? 'Paid' : nextPaid > 0 ? 'Partial' : 'Unpaid';
        await client.query(
          'UPDATE public.sales SET paid_amount = $1, payment_status = $2 WHERE id = $3',
          [nextPaid, nextStatus, saleId]
        );

        saleSummary = {
          sale_id: saleId,
          sale_number: sale.sale_number,
          sale_total: saleTotal,
          sale_paid_amount: nextPaid,
          remaining_balance: Math.max(0, Number((saleTotal - nextPaid).toFixed(2))),
          sale_payment_status: nextStatus
        };

        return {
          ...payRows[0],
          id: Number(payRows[0].id),
          amount: Number(payRows[0].amount),
          ...saleSummary
        };
      }

      if (orderId) {
        const { rows: ordRows } = await client.query(
          'SELECT id, order_number, customer_id, total FROM public.orders WHERE id = $1 FOR UPDATE',
          [orderId]
        );
        const ord = ordRows[0];
        if (!ord) throw new Error('Website order not found');
        if (!customerId && ord.customer_id) customerId = Number(ord.customer_id);

        const { rows: prevPaidRows } = await client.query(
          "SELECT COALESCE(SUM(amount), 0) AS paid FROM public.payments WHERE order_id = $1 AND status = 'Paid'",
          [orderId]
        );
        const ordTotal = Number(ord.total || 0);
        const alreadyPaid = Number(prevPaidRows[0]?.paid || 0);
        const remaining = Math.max(0, Number((ordTotal - alreadyPaid).toFixed(2)));
        if (remaining > 0 && amount > remaining + 0.01) {
          throw new Error(
            `Payment amount (${amount}) exceeds remaining balance (${remaining}) on ${ord.order_number}`
          );
        }

        const { rows: payRows } = await client.query(
          `INSERT INTO public.payments (order_id, sale_id, customer_id, amount, method, status, reference, payment_date, notes)
           VALUES ($1, NULL, $2, $3, $4, 'Paid', $5, $6, $7)
           RETURNING *`,
          [
            orderId,
            customerId,
            amount,
            method,
            String(b.reference || ord.order_number).trim(),
            validDate.toISOString(),
            String(b.notes || '').trim()
          ]
        );
        const nextPaid = Math.min(ordTotal, Number((alreadyPaid + amount).toFixed(2)));
        const nextStatus = nextPaid >= ordTotal - 0.01 ? 'Paid' : 'Partial';
        await client.query('UPDATE public.orders SET payment_status = $1 WHERE id = $2', [
          nextStatus,
          orderId
        ]);
        return {
          ...payRows[0],
          id: Number(payRows[0].id),
          amount: Number(payRows[0].amount),
          order_number: ord.order_number,
          sale_total: ordTotal,
          sale_paid_amount: nextPaid,
          remaining_balance: Math.max(0, Number((ordTotal - nextPaid).toFixed(2))),
          sale_payment_status: nextStatus
        };
      }

      const { rows } = await client.query(
        `INSERT INTO public.payments (order_id, sale_id, customer_id, amount, method, status, reference, payment_date, notes)
         VALUES (NULL, NULL, $1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          customerId,
          amount,
          method,
          String(b.status || 'Paid'),
          String(b.reference || '').trim(),
          validDate.toISOString(),
          String(b.notes || '').trim()
        ]
      );
      return { ...rows[0], id: Number(rows[0].id), amount: Number(rows[0].amount) };
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Dashboard & Monthly Profit Analytics
app.get('/api/admin/dashboard', auth, requireAdmin, async (req, res) => {
  try {
    const period = req.query.period || 'monthly';
    const daysMap = { daily: 1, weekly: 7, monthly: 30, yearly: 365 };
    const days = daysMap[period] || 30;

    const [
      totalProductsR,
      totalCustomersR,
      totalOrdersR,
      pendingOrdersR,
      totalInstallationsR,
      stockR,
      lowStockR
    ] = await Promise.all([
      query('SELECT COUNT(*)::int AS c FROM public.products'),
      query('SELECT COUNT(*)::int AS c FROM public.customers'),
      query('SELECT COUNT(*)::int AS c FROM public.orders'),
      query(
        "SELECT COUNT(*)::int AS c FROM public.orders WHERE status NOT IN ('Completed','Cancelled','Returned')"
      ),
      query(
        "SELECT COUNT(*)::int AS c FROM public.installation_projects WHERE status NOT IN ('Completed','Cancelled')"
      ),
      query('SELECT COALESCE(SUM(stock), 0)::bigint AS c FROM public.products'),
      query('SELECT COUNT(*)::int AS c FROM public.products WHERE stock <= min_stock')
    ]);

    const totalProducts = totalProductsR.rows[0].c;
    const totalCustomers = totalCustomersR.rows[0].c;
    const totalOrders = totalOrdersR.rows[0].c;
    const pendingOrders = pendingOrdersR.rows[0].c;
    const totalInstallations = totalInstallationsR.rows[0].c;
    const stock = stockR.rows[0].c;
    const lowStock = lowStockR.rows[0].c;

    // Period revenue & profit (Completed website orders + POS counter sales)
    const [ordersRevR, totalSalesR, ordersProfitR, posProfitR, expensesR] = await Promise.all([
      query(
        `SELECT COALESCE(SUM(total), 0) AS c
         FROM public.orders
         WHERE status = 'Completed' AND created_at >= NOW() - ($1 * INTERVAL '1 day')`,
        [days]
      ),
      query(
        `SELECT COALESCE(SUM(total), 0) AS c
         FROM public.sales
         WHERE created_at >= NOW() - ($1 * INTERVAL '1 day')`,
        [days]
      ),
      query(
        `SELECT COALESCE(SUM((oi.price - oi.purchase_cost) * oi.quantity), 0) AS c
         FROM public.order_items oi
         INNER JOIN public.orders o ON o.id = oi.order_id
         WHERE o.status = 'Completed' AND o.created_at >= NOW() - ($1 * INTERVAL '1 day')`,
        [days]
      ),
      query(
        `SELECT COALESCE(SUM((si.price - si.purchase_cost) * si.quantity), 0) AS c
         FROM public.sale_items si
         INNER JOIN public.sales s ON s.id = si.sale_id
         WHERE s.created_at >= NOW() - ($1 * INTERVAL '1 day')`,
        [days]
      ),
      query(
        `SELECT COALESCE(SUM(amount), 0) AS c
         FROM public.expenses
         WHERE (CASE WHEN date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN date::date ELSE NULL END)
               >= CURRENT_DATE - ($1 * INTERVAL '1 day')`,
        [days]
      )
    ]);

    const ordersRevenue = ordersRevR.rows[0].c;
    const totalSales = totalSalesR.rows[0].c;
    const ordersProfit = ordersProfitR.rows[0].c;
    const posProfit = posProfitR.rows[0].c;
    const expenses = expensesR.rows[0].c;

    // Current calendar month totals (YYYY-MM)
    const currentMonth = new Date().toISOString().slice(0, 7);
    const [monthOrdersR, monthPosR, monthOrdersProfR, monthPosProfR, monthExpR] = await Promise.all([
      query(
        `SELECT COALESCE(SUM(total), 0) AS c, COUNT(*)::int AS n
         FROM public.orders
         WHERE status = 'Completed' AND TO_CHAR(created_at, 'YYYY-MM') = $1`,
        [currentMonth]
      ),
      query(
        `SELECT COALESCE(SUM(total), 0) AS c, COUNT(*)::int AS n
         FROM public.sales
         WHERE TO_CHAR(created_at, 'YYYY-MM') = $1`,
        [currentMonth]
      ),
      query(
        `SELECT COALESCE(SUM((oi.price - oi.purchase_cost) * oi.quantity), 0) AS c
         FROM public.order_items oi
         INNER JOIN public.orders o ON o.id = oi.order_id
         WHERE o.status = 'Completed' AND TO_CHAR(o.created_at, 'YYYY-MM') = $1`,
        [currentMonth]
      ),
      query(
        `SELECT COALESCE(SUM((si.price - si.purchase_cost) * si.quantity), 0) AS c
         FROM public.sale_items si
         INNER JOIN public.sales s ON s.id = si.sale_id
         WHERE TO_CHAR(s.created_at, 'YYYY-MM') = $1`,
        [currentMonth]
      ),
      query(`SELECT COALESCE(SUM(amount), 0) AS c FROM public.expenses WHERE LEFT(date, 7) = $1`, [
        currentMonth
      ])
    ]);

    const { rows: recentOrders } = await query('SELECT * FROM public.orders ORDER BY id DESC LIMIT 6');

    // Build Monthly Sales & Profit Chart (last 12 months)
    const [mOrdersR, mOrderProfitsR, mSalesR, mSaleProfitsR, mExpensesR] = await Promise.all([
      query(
        `SELECT TO_CHAR(o.created_at, 'YYYY-MM') AS m,
                COALESCE(SUM(o.total), 0) AS rev
         FROM public.orders o
         WHERE o.status NOT IN ('Cancelled','Returned')
           AND o.created_at >= (CURRENT_DATE - INTERVAL '12 months')
         GROUP BY m`
      ),
      query(
        `SELECT TO_CHAR(o.created_at, 'YYYY-MM') AS m,
                COALESCE(SUM((oi.price - oi.purchase_cost) * oi.quantity), 0) AS prof
         FROM public.order_items oi
         INNER JOIN public.orders o ON o.id = oi.order_id
         WHERE o.status NOT IN ('Cancelled','Returned')
           AND o.created_at >= (CURRENT_DATE - INTERVAL '12 months')
         GROUP BY m`
      ),
      query(
        `SELECT TO_CHAR(s.created_at, 'YYYY-MM') AS m,
                COALESCE(SUM(s.total), 0) AS rev
         FROM public.sales s
         WHERE s.created_at >= (CURRENT_DATE - INTERVAL '12 months')
         GROUP BY m`
      ),
      query(
        `SELECT TO_CHAR(s.created_at, 'YYYY-MM') AS m,
                COALESCE(SUM((si.price - si.purchase_cost) * si.quantity), 0) AS prof
         FROM public.sale_items si
         INNER JOIN public.sales s ON s.id = si.sale_id
         WHERE s.created_at >= (CURRENT_DATE - INTERVAL '12 months')
         GROUP BY m`
      ),
      query(
        `SELECT LEFT(date, 7) AS m, COALESCE(SUM(amount), 0) AS exp
         FROM public.expenses
         WHERE date <> ''
         GROUP BY m`
      )
    ]);

    const bucket = new Map();
    const ensureBucket = (m) => {
      if (!bucket.has(m)) {
        bucket.set(m, { label: m, sales: 0, grossProfit: 0, expenses: 0, profit: 0 });
      }
      return bucket.get(m);
    };
    for (const r of mOrdersR.rows) ensureBucket(r.m).sales += Number(r.rev || 0);
    for (const r of mSalesR.rows) ensureBucket(r.m).sales += Number(r.rev || 0);
    for (const r of mOrderProfitsR.rows) ensureBucket(r.m).grossProfit += Number(r.prof || 0);
    for (const r of mSaleProfitsR.rows) ensureBucket(r.m).grossProfit += Number(r.prof || 0);
    for (const r of mExpensesR.rows) ensureBucket(r.m).expenses += Number(r.exp || 0);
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

    const monthOrdersRev = monthOrdersR.rows[0].c;
    const monthOrdersCount = monthOrdersR.rows[0].n;
    const monthPosRev = monthPosR.rows[0].c;
    const monthPosCount = monthPosR.rows[0].n;
    const monthOrdersProfit = monthOrdersProfR.rows[0].c;
    const monthPosProfit = monthPosProfR.rows[0].c;
    const monthExpenses = monthExpR.rows[0].c;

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
      recentOrders: recentOrders.map((o) => ({ ...o, id: Number(o.id), total: Number(o.total || 0) })),
      chart: monthlyChart
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/dashboard/stock-value', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.id, p.name, p.sku, p.stock, p.purchase_price, p.selling_price,
              COALESCE(c.name, 'Uncategorized') AS category
       FROM public.products p
       LEFT JOIN public.categories c ON c.id = p.category_id
       ORDER BY category ASC, p.name ASC`
    );
    let totalPurchaseValue = 0;
    let totalRetailValue = 0;
    let totalUnits = 0;
    const byCategoryMap = new Map();
    const items = rows.map((r) => {
      const stockVal = Number(r.stock || 0);
      const purchasePrice = Number(r.purchase_price || 0);
      const sellingPrice = Number(r.selling_price || 0);
      const purchaseTotal = stockVal * purchasePrice;
      const retailTotal = stockVal * sellingPrice;
      totalUnits += stockVal;
      totalPurchaseValue += purchaseTotal;
      totalRetailValue += retailTotal;

      const cat = r.category || 'Uncategorized';
      if (!byCategoryMap.has(cat)) {
        byCategoryMap.set(cat, { category: cat, productCount: 0, units: 0, purchaseValue: 0 });
      }
      const bucket = byCategoryMap.get(cat);
      bucket.productCount += 1;
      bucket.units += stockVal;
      bucket.purchaseValue += purchaseTotal;

      return {
        id: Number(r.id),
        name: r.name,
        sku: r.sku,
        category: cat,
        stock: stockVal,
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
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/reports/monthly', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM public.monthly_reports ORDER BY month_key DESC');
    res.json(
      rows.map((r) => ({
        ...r,
        id: Number(r.id),
        total_revenue: Number(r.total_revenue || 0),
        gross_profit: Number(r.gross_profit || 0),
        expenses: Number(r.expenses || 0),
        net_profit: Number(r.net_profit || 0)
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/reports/monthly', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const monthKey = String(b.month_key || new Date().toISOString().slice(0, 7)).trim();
  try {
    await query(
      `INSERT INTO public.monthly_reports
        (month_key, total_revenue, gross_profit, expenses, net_profit, orders_count, pos_sales_count, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (month_key) DO UPDATE SET
        total_revenue = EXCLUDED.total_revenue,
        gross_profit = EXCLUDED.gross_profit,
        expenses = EXCLUDED.expenses,
        net_profit = EXCLUDED.net_profit,
        orders_count = EXCLUDED.orders_count,
        pos_sales_count = EXCLUDED.pos_sales_count,
        notes = EXCLUDED.notes`,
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
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/reports/monthly/:id', auth, requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM public.monthly_reports WHERE id = $1', [Number(req.params.id)]);
    res.json({ message: 'Report deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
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

  try {
    const cleared = await withTransaction(async (client) => {
      const done = [];
      if (clearOrders) {
        await client.query('DELETE FROM public.order_items');
        await client.query('DELETE FROM public.payments WHERE order_id IS NOT NULL');
        await client.query('DELETE FROM public.orders');
        done.push('Website Orders');
      }
      if (clearSales) {
        await client.query('DELETE FROM public.sale_items');
        await client.query('DELETE FROM public.payments WHERE sale_id IS NOT NULL');
        await client.query('DELETE FROM public.sales');
        done.push('POS Sales');
      }
      if (clearExpenses) {
        await client.query('DELETE FROM public.expenses');
        done.push('Expenses');
      }
      if (clearReports) {
        await client.query('DELETE FROM public.monthly_reports');
        done.push('Monthly Reports');
      }
      if (clearInstallations) {
        await client.query('DELETE FROM public.installation_projects');
        done.push('Installation Requests');
      }
      return done;
    });

    const { rows } = await query('SELECT COALESCE(SUM(stock), 0)::bigint AS stock_left FROM public.products');
    const stockLeft = Number(rows[0]?.stock_left || 0);
    res.json({
      cleared,
      stockPreserved: stockLeft,
      message: `Cleaned: ${cleared.join(', ')}. Available Stock (${stockLeft} units) & Stock Purchase Amount remain 100% intact.`
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Could not clean overview records' });
  }
});

// Customers
app.get('/api/admin/customers', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM public.customers ORDER BY id DESC');
    res.json(
      rows.map((c) => ({ ...c, id: Number(c.id), balance: Number(c.balance || 0) }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/customers', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) {
    return res.status(400).json({ message: 'Customer name is required' });
  }
  try {
    const { rows } = await query(
      `INSERT INTO public.customers (name, phone, whatsapp, email, address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [String(b.name).trim(), b.phone || '', b.whatsapp || b.phone || '', b.email || '', b.address || '']
    );
    res.status(201).json({ id: Number(rows[0].id) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/admin/customers/:id', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) {
    return res.status(400).json({ message: 'Customer name is required' });
  }
  try {
    await query(
      `UPDATE public.customers
       SET name = $1, phone = $2, whatsapp = $3, email = $4, address = $5, balance = $6
       WHERE id = $7`,
      [
        String(b.name).trim(),
        b.phone || '',
        b.whatsapp || b.phone || '',
        b.email || '',
        b.address || '',
        Number(b.balance || 0),
        Number(req.params.id)
      ]
    );
    res.json({ message: 'Customer updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/customers/:id', auth, requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM public.customers WHERE id = $1', [Number(req.params.id)]);
    res.json({ message: 'Customer deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Installations
app.get('/api/admin/installations', auth, async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM public.installation_projects ORDER BY id DESC');
    res.json(
      rows.map((r) => ({
        ...r,
        id: Number(r.id),
        progress: Number(r.progress || 0),
        labor_cost: Number(r.labor_cost || 0),
        expense: Number(r.expense || 0)
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/installations', async (req, res) => {
  const b = req.body || {};
  try {
    const { rows } = await query(
      `INSERT INTO public.installation_projects (customer_name, phone, address, capacity, details)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [b.name || '', b.phone || '', b.address || '', b.capacity || '', b.details || '']
    );
    res.status(201).json({ id: Number(rows[0].id), message: 'Installation request submitted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/admin/installations/:id', auth, async (req, res) => {
  const b = req.body || {};
  try {
    await query(
      `UPDATE public.installation_projects SET
        status = $1, team = $2, scheduled_date = $3, progress = $4, labor_cost = $5, expense = $6, details = $7
       WHERE id = $8`,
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
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/installations/:id', auth, async (req, res) => {
  try {
    await query('DELETE FROM public.installation_projects WHERE id = $1', [Number(req.params.id)]);
    res.json({ message: 'Installation request deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Installation Gallery (Category-wise Solar & Inverter Installations)
app.get('/api/installation-gallery', async (req, res) => {
  try {
    let sql = 'SELECT * FROM public.installation_gallery';
    const params = [];
    if (req.query.category && req.query.category !== 'All') {
      sql += ' WHERE category = $1';
      params.push(req.query.category);
    }
    sql += ' ORDER BY sort_order ASC, id ASC';
    const { rows } = await query(sql, params);
    res.json(rows.map((r) => ({ ...r, id: Number(r.id), sort_order: Number(r.sort_order || 0) })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/installation-gallery', auth, async (req, res) => {
  const b = req.body || {};
  const category = String(b.category || '').trim();
  const title = String(b.title || '').trim();
  const imageUrl = sanitizeUrl(b.image_url);
  if (!category || !title || !imageUrl) {
    return res.status(400).json({ message: 'Category, title and a valid image URL are required' });
  }
  try {
    const { rows } = await query(
      `INSERT INTO public.installation_gallery (category, title, capacity, location, description, image_url, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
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
    res.status(201).json({ id: Number(rows[0].id), message: 'Installation item added' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/admin/installation-gallery/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const category = String(b.category || '').trim();
  const title = String(b.title || '').trim();
  const imageUrl = sanitizeUrl(b.image_url);
  if (!category || !title || !imageUrl) {
    return res.status(400).json({ message: 'Category, title and a valid image URL are required' });
  }
  try {
    const { rows: oldRows } = await query(
      'SELECT image_url FROM public.installation_gallery WHERE id = $1 LIMIT 1',
      [id]
    );
    const prevUrl = oldRows[0]?.image_url || '';
    await query(
      `UPDATE public.installation_gallery SET
        category = $1, title = $2, capacity = $3, location = $4, description = $5, image_url = $6, sort_order = $7
       WHERE id = $8`,
      [
        category,
        title,
        b.capacity || '',
        b.location || '',
        b.description || '',
        imageUrl,
        Number(b.sort_order || 0),
        id
      ]
    );
    if (prevUrl && prevUrl !== imageUrl) {
      await cleanupUnusedBucketMedia([prevUrl]);
    }
    res.json({ message: 'Installation item updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/installation-gallery/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const { rows: oldRows } = await query(
      'SELECT image_url FROM public.installation_gallery WHERE id = $1 LIMIT 1',
      [id]
    );
    await query('DELETE FROM public.installation_gallery WHERE id = $1', [id]);
    if (oldRows[0]?.image_url) {
      await cleanupUnusedBucketMedia([oldRows[0].image_url]);
    }
    res.json({ message: 'Installation item deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Completed Projects & Project Categories
app.get('/api/project-categories', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT c.*, COUNT(CASE WHEN p.published = TRUE THEN 1 END)::int AS project_count
       FROM public.project_categories c
       LEFT JOIN public.completed_projects p ON p.category_id = c.id
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    res.json(
      rows.map((c) => ({
        ...c,
        id: Number(c.id),
        project_count: Number(c.project_count || 0),
        sort_order: Number(c.sort_order || 0)
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/project-categories', auth, async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT c.*, COUNT(p.id)::int AS project_count
       FROM public.project_categories c
       LEFT JOIN public.completed_projects p ON p.category_id = c.id
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    res.json(
      rows.map((c) => ({
        ...c,
        id: Number(c.id),
        project_count: Number(c.project_count || 0),
        sort_order: Number(c.sort_order || 0)
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/project-categories', auth, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Project category name is required' });
  const description = String(req.body?.description || '').trim();
  const sortOrder = Number(req.body?.sort_order || 0);

  try {
    const { rows: dup } = await query(
      'SELECT id FROM public.project_categories WHERE LOWER(name) = LOWER($1) LIMIT 1',
      [name]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'A project category with this name already exists' });
    }

    const slug = await ensureUniqueSlug('project_categories', req.body?.slug || name);
    const { rows } = await query(
      `INSERT INTO public.project_categories (name, slug, description, sort_order)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, slug, description, sortOrder]
    );
    res.status(201).json({
      ...rows[0],
      id: Number(rows[0].id),
      project_count: 0,
      message: 'Project category created'
    });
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
    const { rows: dup } = await query(
      'SELECT id FROM public.project_categories WHERE LOWER(name) = LOWER($1) AND id <> $2 LIMIT 1',
      [name, id]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'Another project category already uses this name' });
    }

    const slug = await ensureUniqueSlug('project_categories', req.body?.slug || name, id);
    await query(
      'UPDATE public.project_categories SET name = $1, slug = $2, description = $3, sort_order = $4 WHERE id = $5',
      [name, slug, description, sortOrder, id]
    );
    res.json({ message: 'Project category updated' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/project-categories/:id', auth, async (req, res) => {
  try {
    await query('DELETE FROM public.project_categories WHERE id = $1', [Number(req.params.id)]);
    res.json({ message: 'Project category deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/projects', async (req, res) => {
  try {
    let sql = `SELECT p.*, c.name AS category, c.slug AS category_slug
               FROM public.completed_projects p
               LEFT JOIN public.project_categories c ON c.id = p.category_id
               WHERE p.published = TRUE`;
    const params = [];
    if (req.query.category && req.query.category !== 'All') {
      params.push(req.query.category);
      sql += ' AND (c.slug = $1 OR c.name = $1)';
    }
    sql += ' ORDER BY p.id DESC';
    const { rows } = await query(sql, params);
    res.json(rows.map(formatCompletedProject));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/projects', auth, async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.*, c.name AS category, c.slug AS category_slug
       FROM public.completed_projects p
       LEFT JOIN public.project_categories c ON c.id = p.category_id
       ORDER BY p.id DESC`
    );
    res.json(rows.map(formatCompletedProject));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/projects', auth, async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ message: 'Project title is required' });
  try {
    const { rows } = await query(
      `INSERT INTO public.completed_projects
       (category_id, title, location, capacity, completion_date, description, images, videos, featured, published)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10)
       RETURNING id`,
      [
        b.category_id ? Number(b.category_id) : null,
        title,
        b.location || '',
        b.capacity || '',
        b.completion_date || '',
        b.description || '',
        JSON.stringify(parseMedia(b.images)),
        JSON.stringify(parseMedia(b.videos)),
        Boolean(b.featured),
        !(b.published === false || b.published === 0)
      ]
    );
    res.status(201).json({ id: Number(rows[0].id), message: 'Completed project added' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/admin/projects/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ message: 'Project title is required' });
  try {
    const { rows: oldRows } = await query(
      'SELECT images, videos FROM public.completed_projects WHERE id = $1 LIMIT 1',
      [id]
    );
    const oldMedia = oldRows[0]
      ? [...parseMedia(oldRows[0].images), ...parseMedia(oldRows[0].videos)]
      : [];
    const nextImages = parseMedia(b.images);
    const nextVideos = parseMedia(b.videos);

    await query(
      `UPDATE public.completed_projects SET
        category_id = $1, title = $2, location = $3, capacity = $4, completion_date = $5,
        description = $6, images = $7::jsonb, videos = $8::jsonb, featured = $9, published = $10
       WHERE id = $11`,
      [
        b.category_id ? Number(b.category_id) : null,
        title,
        b.location || '',
        b.capacity || '',
        b.completion_date || '',
        b.description || '',
        JSON.stringify(nextImages),
        JSON.stringify(nextVideos),
        Boolean(b.featured),
        !(b.published === false || b.published === 0),
        id
      ]
    );
    const nextSet = new Set([...nextImages, ...nextVideos]);
    const removed = oldMedia.filter((u) => !nextSet.has(u));
    if (removed.length) await cleanupUnusedBucketMedia(removed);
    res.json({ message: 'Completed project updated' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/projects/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const { rows: oldRows } = await query(
      'SELECT images, videos FROM public.completed_projects WHERE id = $1 LIMIT 1',
      [id]
    );
    await query('DELETE FROM public.completed_projects WHERE id = $1', [id]);
    if (oldRows[0]) {
      await cleanupUnusedBucketMedia([
        ...parseMedia(oldRows[0].images),
        ...parseMedia(oldRows[0].videos)
      ]);
    }
    res.json({ message: 'Completed project deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Shared transactional helper for POS counter sales and Sales Management invoices
async function createSaleInvoice(b, { source, prefix, movementType, forceFullPayment = false }) {
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) {
    throw new Error('Add at least one product to complete the sale');
  }

  return withTransaction(async (client) => {
    let customerId = b.customer_id ? Number(b.customer_id) : null;
    let customerName = String(b.customer_name || '').trim();
    let customerPhone = String(b.phone || '').trim();
    let customerAddress = String(b.address || '').trim();

    if (customerId) {
      const { rows: custRows } = await client.query(
        'SELECT id, name, phone, address FROM public.customers WHERE id = $1 LIMIT 1',
        [customerId]
      );
      if (custRows[0]) {
        customerName = customerName || custRows[0].name || '';
        customerPhone = customerPhone || custRows[0].phone || '';
        customerAddress = customerAddress || custRows[0].address || '';
      } else {
        customerId = null;
      }
    } else if (customerName || customerPhone) {
      if (customerPhone) {
        const { rows: existing } = await client.query(
          'SELECT id, name, phone, address FROM public.customers WHERE phone = $1 LIMIT 1',
          [customerPhone]
        );
        if (existing.length) {
          customerId = Number(existing[0].id);
          customerName = customerName || existing[0].name || '';
          customerAddress = customerAddress || existing[0].address || '';
        }
      }
      if (!customerId) {
        const { rows: custRes } = await client.query(
          'INSERT INTO public.customers (name, phone, whatsapp, address) VALUES ($1, $2, $3, $4) RETURNING id',
          [customerName || 'Walk-in Customer', customerPhone, customerPhone, customerAddress]
        );
        customerId = Number(custRes[0].id);
      }
    }

    const receiptItems = [];
    let subtotal = 0;

    for (const item of items) {
      const qty = Number(item.quantity || 0);
      if (qty < 1) throw new Error('Quantity must be at least 1');
      const { rows: prodRows } = await client.query(
        'SELECT id, name, sku, stock, purchase_price, selling_price, discount_price FROM public.products WHERE id = $1 FOR UPDATE',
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
        product_id: Number(product.id),
        name: product.name,
        sku: product.sku,
        quantity: qty,
        price: unitPrice,
        purchase_cost: Number(product.purchase_price || 0)
      });
    }

    const discount = Math.max(0, Number(b.discount || 0));
    const total = Math.max(0, Number((subtotal - discount).toFixed(2)));
    const rawPaid = forceFullPayment ? total : Math.max(0, Number(b.paid_amount ?? 0));
    if (rawPaid > total + 0.01) {
      throw new Error(`Paid amount (${rawPaid}) cannot exceed grand total (${total})`);
    }
    const paidAmount = Math.min(total, Number(rawPaid.toFixed(2)));
    const remainingBalance = Math.max(0, Number((total - paidAmount).toFixed(2)));
    const paymentStatus =
      paidAmount >= total - 0.01 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';
    const saleNumber = `${prefix}-${Date.now().toString().slice(-8)}`;
    const paymentMethod = String(b.payment_method || 'Cash').trim() || 'Cash';
    const notes = String(b.notes || '').trim();

    const { rows: saleRes } = await client.query(
      `INSERT INTO public.sales (
        sale_number, customer_id, source, subtotal, discount, total,
        paid_amount, payment_status, payment_method, notes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, created_at`,
      [
        saleNumber,
        customerId,
        source,
        subtotal,
        discount,
        total,
        paidAmount,
        paymentStatus,
        paymentMethod,
        notes
      ]
    );
    const saleId = Number(saleRes[0].id);

    for (const rItem of receiptItems) {
      await client.query(
        'INSERT INTO public.sale_items (sale_id, product_id, quantity, price, purchase_cost) VALUES ($1, $2, $3, $4, $5)',
        [saleId, rItem.product_id, rItem.quantity, rItem.price, rItem.purchase_cost]
      );
      await client.query('UPDATE public.products SET stock = stock - $1 WHERE id = $2', [
        rItem.quantity,
        rItem.product_id
      ]);
      await client.query(
        'INSERT INTO public.inventory_movements (product_id, type, quantity, reference, note) VALUES ($1, $2, $3, $4, $5)',
        [
          rItem.product_id,
          movementType,
          -rItem.quantity,
          saleNumber,
          customerName ? `${source} (${customerName})` : `${source} sale`
        ]
      );
    }

    const payments = [];
    if (paidAmount > 0) {
      const { rows: payRows } = await client.query(
        `INSERT INTO public.payments (sale_id, customer_id, amount, method, status, reference, payment_date, notes)
         VALUES ($1, $2, $3, $4, 'Paid', $5, NOW(), $6)
         RETURNING *`,
        [
          saleId,
          customerId,
          paidAmount,
          paymentMethod,
          String(b.reference || saleNumber).trim(),
          notes || `Initial payment for ${saleNumber}`
        ]
      );
      payments.push({ ...payRows[0], id: Number(payRows[0].id), amount: Number(payRows[0].amount) });
    }

    return {
      id: saleId,
      sale_number: saleNumber,
      customer_id: customerId,
      customer_name: customerName || 'Walk-in Customer',
      phone: customerPhone,
      customer_phone: customerPhone,
      customer_address: customerAddress,
      source,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      subtotal,
      discount,
      total,
      paid_amount: paidAmount,
      remaining_balance: remainingBalance,
      notes,
      items: receiptItems,
      payments,
      created_at: saleRes[0].created_at || new Date().toISOString()
    };
  });
}

// Sales Management & POS (Point of Sale)
app.get('/api/admin/sales', auth, requireAdmin, async (req, res) => {
  try {
    const conditions = [];
    const params = [];

    if (req.query.search) {
      params.push(`%${String(req.query.search).trim()}%`);
      const idx = params.length;
      conditions.push(
        `(s.sale_number ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx} OR COALESCE(c.phone, '') ILIKE $${idx} OR s.payment_method ILIKE $${idx})`
      );
    }
    if (req.query.from) {
      params.push(String(req.query.from));
      conditions.push(`s.created_at::date >= $${params.length}::date`);
    }
    if (req.query.to) {
      params.push(String(req.query.to));
      conditions.push(`s.created_at::date <= $${params.length}::date`);
    }
    if (req.query.payment_status && req.query.payment_status !== 'All') {
      params.push(String(req.query.payment_status));
      conditions.push(`s.payment_status = $${params.length}`);
    }
    if (req.query.source && req.query.source !== 'All') {
      params.push(String(req.query.source));
      conditions.push(`s.source = $${params.length}`);
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT s.*, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address,
              COUNT(si.id)::int AS item_count
       FROM public.sales s
       LEFT JOIN public.customers c ON c.id = s.customer_id
       LEFT JOIN public.sale_items si ON si.sale_id = s.id
       ${whereSql}
       GROUP BY s.id, c.name, c.phone, c.address
       ORDER BY s.id DESC
       LIMIT 200`,
      params
    );
    res.json(
      rows.map((s) => {
        const total = Number(s.total || 0);
        const paidAmount = Number(s.paid_amount ?? total);
        return {
          ...s,
          id: Number(s.id),
          customer_id: s.customer_id ? Number(s.customer_id) : null,
          subtotal: Number(s.subtotal || 0),
          discount: Number(s.discount || 0),
          total,
          paid_amount: paidAmount,
          remaining_balance: Math.max(0, Number((total - paidAmount).toFixed(2))),
          payment_status: s.payment_status || (paidAmount >= total ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid'),
          item_count: Number(s.item_count || 0)
        };
      })
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/sales/:id', auth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const { rows: saleRows } = await query(
      `SELECT s.*, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address
       FROM public.sales s
       LEFT JOIN public.customers c ON c.id = s.customer_id
       WHERE s.id = $1
       LIMIT 1`,
      [id]
    );
    if (!saleRows.length) return res.status(404).json({ message: 'Sale not found' });
    const [{ rows: items }, { rows: payments }] = await Promise.all([
      query(
        `SELECT si.*, p.name, p.sku
         FROM public.sale_items si
         LEFT JOIN public.products p ON p.id = si.product_id
         WHERE si.sale_id = $1
         ORDER BY si.id ASC`,
        [id]
      ),
      query(
        `SELECT * FROM public.payments
         WHERE sale_id = $1
         ORDER BY COALESCE(payment_date, created_at) DESC, id DESC`,
        [id]
      )
    ]);
    const s = saleRows[0];
    const total = Number(s.total || 0);
    const paidAmount = Number(s.paid_amount ?? total);
    res.json({
      ...s,
      id: Number(s.id),
      customer_id: s.customer_id ? Number(s.customer_id) : null,
      subtotal: Number(s.subtotal || 0),
      discount: Number(s.discount || 0),
      total,
      paid_amount: paidAmount,
      remaining_balance: Math.max(0, Number((total - paidAmount).toFixed(2))),
      payment_status: s.payment_status || (paidAmount >= total ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid'),
      items: items.map((i) => ({
        ...i,
        id: Number(i.id),
        price: Number(i.price || 0),
        quantity: Number(i.quantity || 0)
      })),
      payments: payments.map((p) => ({
        ...p,
        id: Number(p.id),
        amount: Number(p.amount || 0)
      }))
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/sales', auth, requireAdmin, async (req, res) => {
  try {
    const invoice = await createSaleInvoice(req.body || {}, {
      source: 'Invoice',
      prefix: 'INV',
      movementType: 'SALE_INVOICE',
      forceFullPayment: false
    });
    res.status(201).json(invoice);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.post('/api/admin/pos/sale', auth, requireAdmin, async (req, res) => {
  try {
    const saleReceipt = await createSaleInvoice(req.body || {}, {
      source: 'POS',
      prefix: 'POS',
      movementType: 'POS_SALE',
      forceFullPayment: true
    });
    res.status(201).json(saleReceipt);
  } catch (err) {
    res.status(409).json({ message: err.message });
  }
});

// Inventory & Stock Movements
app.get('/api/admin/inventory', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows: prodRows } = await query(
      `SELECT p.id, p.name, p.sku, p.brand, p.category_id, c.name AS category,
              p.purchase_price, p.selling_price, p.discount_price, p.stock, p.min_stock, p.images
       FROM public.products p
       LEFT JOIN public.categories c ON c.id = p.category_id
       ORDER BY (p.stock <= p.min_stock) DESC, p.name ASC`
    );
    const products = prodRows.map(formatProduct);

    const { rows: movements } = await query(
      `SELECT m.*, p.name AS product_name, p.sku AS product_sku
       FROM public.inventory_movements m
       LEFT JOIN public.products p ON p.id = m.product_id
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
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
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

  try {
    const newStock = await withTransaction(async (client) => {
      const { rows } = await client.query(
        'SELECT id, name, stock FROM public.products WHERE id = $1 FOR UPDATE',
        [productId]
      );
      const product = rows[0];
      if (!product) throw new Error('Product not found');
      const nextStock = Number(product.stock) + delta;
      if (nextStock < 0) {
        throw new Error(`Cannot reduce below 0 (current stock: ${product.stock})`);
      }
      await client.query('UPDATE public.products SET stock = $1 WHERE id = $2', [nextStock, productId]);
      await client.query(
        'INSERT INTO public.inventory_movements (product_id, type, quantity, reference, note) VALUES ($1, $2, $3, $4, $5)',
        [productId, type, delta, `ADJ-${Date.now().toString().slice(-6)}`, note || type]
      );
      return nextStock;
    });
    res.json({ message: 'Stock updated', stock: newStock });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Expenses
app.get('/api/admin/expenses', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM public.expenses ORDER BY id DESC');
    res.json(rows.map((e) => ({ ...e, id: Number(e.id), amount: Number(e.amount || 0) })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/expenses', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  try {
    const { rows } = await query(
      'INSERT INTO public.expenses (title, category, amount, date, notes) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [
        b.title,
        b.category || '',
        Number(b.amount || 0),
        b.date || new Date().toISOString().slice(0, 10),
        b.notes || ''
      ]
    );
    res.status(201).json({ id: Number(rows[0].id) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/expenses/:id', auth, requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM public.expenses WHERE id = $1', [Number(req.params.id)]);
    res.json({ message: 'Expense deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Purchases & Suppliers
app.post('/api/admin/purchases', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) {
    return res.status(400).json({ message: 'Add at least one product to the purchase' });
  }
  try {
    const purchaseId = await withTransaction(async (client) => {
      const subtotal = items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.cost || 0), 0);
      const total = Number(b.total ?? subtotal);
      const paid = Number(b.paid ?? total);
      const { rows } = await client.query(
        'INSERT INTO public.purchases (supplier_id, invoice_number, status, subtotal, total, paid) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
        [
          b.supplier_id ? Number(b.supplier_id) : null,
          b.invoice_number || `PO-${Date.now().toString().slice(-6)}`,
          b.status || 'Received',
          subtotal,
          total,
          paid
        ]
      );
      const pid = Number(rows[0].id);
      if ((b.status || 'Received') === 'Received') {
        for (const i of items) {
          const qty = Number(i.quantity || 0);
          const cost = Number(i.cost || 0);
          await client.query(
            'INSERT INTO public.purchase_items (purchase_id, product_id, quantity, cost) VALUES ($1, $2, $3, $4)',
            [pid, Number(i.product_id), qty, cost]
          );
          await client.query(
            'UPDATE public.products SET stock = stock + $1, purchase_price = $2 WHERE id = $3',
            [qty, cost, Number(i.product_id)]
          );
          await client.query(
            'INSERT INTO public.inventory_movements (product_id, type, quantity, reference, note) VALUES ($1, $2, $3, $4, $5)',
            [
              Number(i.product_id),
              'PURCHASE',
              qty,
              b.invoice_number || `PO-${pid}`,
              'Supplier purchase received'
            ]
          );
        }
        if (b.supplier_id && total - paid !== 0) {
          await client.query('UPDATE public.suppliers SET balance = balance + $1 WHERE id = $2', [
            total - paid,
            Number(b.supplier_id)
          ]);
        }
      }
      return pid;
    });
    res.status(201).json({ id: purchaseId, message: 'Purchase recorded and stock increased!' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.get('/api/admin/purchases', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.*, s.name AS supplier_name, COUNT(pi.id)::int AS item_count
       FROM public.purchases p
       LEFT JOIN public.suppliers s ON s.id = p.supplier_id
       LEFT JOIN public.purchase_items pi ON pi.purchase_id = p.id
       GROUP BY p.id, s.name
       ORDER BY p.id DESC`
    );
    res.json(
      rows.map((p) => ({
        ...p,
        id: Number(p.id),
        subtotal: Number(p.subtotal || 0),
        total: Number(p.total || 0),
        paid: Number(p.paid || 0),
        item_count: Number(p.item_count || 0)
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/suppliers', auth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM public.suppliers ORDER BY name');
    res.json(rows.map((s) => ({ ...s, id: Number(s.id), balance: Number(s.balance || 0) })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/suppliers', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) {
    return res.status(400).json({ message: 'Supplier name is required' });
  }
  try {
    const { rows } = await query(
      'INSERT INTO public.suppliers (name, phone, email, address, balance) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [String(b.name).trim(), b.phone || '', b.email || '', b.address || '', Number(b.balance || 0)]
    );
    res.status(201).json({ id: Number(rows[0].id), message: 'Supplier added' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/admin/suppliers/:id', auth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) {
    return res.status(400).json({ message: 'Supplier name is required' });
  }
  try {
    await query(
      'UPDATE public.suppliers SET name = $1, phone = $2, email = $3, address = $4, balance = $5 WHERE id = $6',
      [
        String(b.name).trim(),
        b.phone || '',
        b.email || '',
        b.address || '',
        Number(b.balance || 0),
        Number(req.params.id)
      ]
    );
    res.json({ message: 'Supplier updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/admin/suppliers/:id', auth, requireAdmin, async (req, res) => {
  try {
    await query('DELETE FROM public.suppliers WHERE id = $1', [Number(req.params.id)]);
    res.json({ message: 'Supplier deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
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
  'sales',
  'sale_items',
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
  'monthly_reports',
  'settings',
  'activity_logs'
];

const escapePgLiteral = (val) => {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (val instanceof Date) return `'${val.toISOString().replace(/'/g, "''")}'`;
  if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
  return `'${String(val).replace(/'/g, "''")}'`;
};

async function buildDatabaseBackup() {
  const results = await Promise.all(
    BACKUP_TABLES.map(async (table) => {
      const { rows } = await query(`SELECT * FROM public."${table}"`);
      return [table, rows];
    })
  );
  const tables = {};
  const counts = {};
  for (const [table, rows] of results) {
    tables[table] = rows;
    counts[table] = rows.length;
  }
  return {
    app: 'salman-solar-electronics',
    version: 2,
    database: 'supabase-postgresql',
    created_at: new Date().toISOString(),
    counts,
    tables
  };
}

async function buildSqlBackup() {
  const snapshot = await buildDatabaseBackup();
  const lines = [
    `-- Salman Solar & Electronics PostgreSQL (Supabase) Backup`,
    `-- Created: ${snapshot.created_at}`,
    `BEGIN;`,
    ``
  ];
  for (const table of [...BACKUP_TABLES].reverse()) {
    lines.push(`TRUNCATE TABLE public."${table}" RESTART IDENTITY CASCADE;`);
  }
  lines.push('');

  for (const table of BACKUP_TABLES) {
    const rows = snapshot.tables[table] || [];
    if (!rows.length) continue;
    const cols = Object.keys(rows[0]);
    const colList = cols.map((c) => `"${c}"`).join(', ');
    for (const row of rows) {
      const vals = cols.map((c) => escapePgLiteral(row[c]));
      lines.push(`INSERT INTO public."${table}" (${colList}) VALUES (${vals.join(', ')});`);
    }
    if (cols.includes('id')) {
      lines.push(
        `SELECT setval(pg_get_serial_sequence('public."${table}"', 'id'), COALESCE((SELECT MAX(id) FROM public."${table}"), 1), (SELECT COUNT(*) > 0 FROM public."${table}"));`
      );
    }
    lines.push('');
  }
  lines.push('COMMIT;');
  return lines.join('\n');
}

async function restoreDatabaseFromSnapshot(snapshot) {
  if (
    !snapshot ||
    typeof snapshot !== 'object' ||
    !snapshot.tables ||
    typeof snapshot.tables !== 'object'
  ) {
    throw new Error('Invalid backup file format. Expected a Salman Solar JSON backup.');
  }

  await ensureSchemaTables();

  const restoredCounts = await withTransaction(async (client) => {
    const { rows: colMeta } = await client.query(
      `SELECT table_name, column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = 'public'`
    );

    const validColsByTable = {};
    for (const col of colMeta) {
      if (!validColsByTable[col.table_name]) validColsByTable[col.table_name] = new Map();
      validColsByTable[col.table_name].set(col.column_name, col.data_type);
    }

    for (const table of [...BACKUP_TABLES].reverse()) {
      if (validColsByTable[table]) {
        await client.query(`DELETE FROM public."${table}"`);
      }
    }

    const counts = {};
    for (const table of BACKUP_TABLES) {
      const rows = Array.isArray(snapshot.tables[table]) ? snapshot.tables[table] : [];
      const colTypes = validColsByTable[table];
      if (!colTypes || !rows.length) {
        counts[table] = 0;
        continue;
      }

      const cols = Object.keys(rows[0]).filter((c) => colTypes.has(c));
      if (!cols.length) {
        counts[table] = 0;
        continue;
      }

      const colSql = cols.map((c) => `"${c}"`).join(', ');
      const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
      const insertSql = `INSERT INTO public."${table}" (${colSql}) VALUES (${placeholders})`;

      for (const row of rows) {
        const values = cols.map((c) => {
          const val = row[c];
          if (val === undefined || val === null) return null;
          const dataType = colTypes.get(c);
          if (dataType === 'boolean') {
            return Boolean(Number(val) === 1 || val === true || val === 'true');
          }
          if (dataType === 'jsonb' || dataType === 'json') {
            if (typeof val === 'string') return val;
            return JSON.stringify(val);
          }
          return val;
        });
        await client.query(insertSql, values);
      }

      if (colTypes.has('id') && table !== 'roles') {
        await client.query(
          `SELECT setval(pg_get_serial_sequence('public."${table}"', 'id'), COALESCE((SELECT MAX(id) FROM public."${table}"), 1), (SELECT COUNT(*) > 0 FROM public."${table}"))`
        );
      }
      counts[table] = rows.length;
    }

    return counts;
  });

  await initDatabase();
  return restoredCounts;
}

const BACKUP_CONFIG_FILE = path.join(ROOT_DIR, 'server', 'backup-config.json');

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
    const { rows } = await query(
      `SELECT "value" FROM public.settings WHERE "key" = 'backup_dir' LIMIT 1`
    );
    configured = String(rows[0]?.value || '').trim();
  } catch {
    // ignore
  }
  if (!configured && fs.existsSync(BACKUP_CONFIG_FILE)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(BACKUP_CONFIG_FILE, 'utf8'));
      configured = String(cfg.backup_dir || '').trim();
    } catch {
      // ignore
    }
  }
  const target = configured ? path.resolve(configured) : BACKUPS_DIR;
  fs.mkdirSync(target, { recursive: true });
  return target;
}

app.get('/api/admin/backup/config', auth, requireAdmin, async (_req, res) => {
  try {
    const backup_dir = await getBackupDir();
    res.json({
      backup_dir,
      default_dir: BACKUPS_DIR,
      drives: getConfiguredDrives()
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Could not read backup folder config' });
  }
});

app.put('/api/admin/backup/config', auth, requireAdmin, async (req, res) => {
  try {
    const raw = String(req.body?.backup_dir || '').trim();
    const target = raw ? path.resolve(raw) : BACKUPS_DIR;
    fs.mkdirSync(target, { recursive: true });
    fs.accessSync(target, fs.constants.W_OK);

    await query(
      `INSERT INTO public.settings ("key", "value")
       VALUES ('backup_dir', $1)
       ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"`,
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

app.post(
  '/api/admin/backup/restore',
  auth,
  requireAdmin,
  express.json({ limit: '50mb' }),
  async (req, res) => {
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
  }
);

const SITE_ORIGIN = 'https://salmansolarandelectronics.com';

const escapeHtmlAttr = (val) =>
  String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const escapeXml = (val) =>
  String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const truncateMeta = (text, maxLen = 158) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
};

const toIsoPhone = (rawPhone) => {
  const digits = String(rawPhone || '').replace(/[^\d+]/g, '');
  if (!digits) return '+923052617230';
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('03') && digits.length === 11) return `+92${digits.slice(1)}`;
  if (digits.startsWith('92')) return `+${digits}`;
  return '+923052617230';
};

const toAbsoluteSiteUrl = (url, fallback) => {
  const s = String(url || '').trim();
  if (!s) return fallback;
  if (s.startsWith('http://') || s.startsWith('https://')) return s;
  if (s.startsWith('/')) return `${SITE_ORIGIN}${s}`;
  return fallback;
};

const buildHomepageSchemas = (settingsMap = {}) => {
  const logoUrl = toAbsoluteSiteUrl(settingsMap.logo_url, `${SITE_ORIGIN}/images/profile-logo.png`);
  const phone = toIsoPhone(settingsMap.phone);
  const email = String(settingsMap.email || '').trim() || 'salmansolarandelectronics@gmail.com';
  return {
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
        image: `${SITE_ORIGIN}/images/hero-banner.jpg`,
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Pashat, Tehsil Salarzai',
          addressLocality: 'District Bajaur',
          addressCountry: 'Pakistan'
        }
      }
    ]
  };
};

const injectSeoMetadata = (html, seo) => {
  const titleEsc = escapeHtmlAttr(seo.title);
  const descEsc = escapeHtmlAttr(seo.description);
  const robotsEsc = escapeHtmlAttr(seo.robots || 'index, follow');
  const ogTypeEsc = escapeHtmlAttr(seo.ogType || 'website');
  const ogImgEsc = escapeHtmlAttr(seo.ogImage || `${SITE_ORIGIN}/images/hero-banner.jpg`);
  const canonicalUrl = seo.canonical || '';
  const canonicalEsc = escapeHtmlAttr(canonicalUrl);
  const canonicalTag = canonicalUrl ? `<link rel="canonical" href="${canonicalEsc}" />` : '';
  const ogUrlTag = canonicalUrl ? `<meta property="og:url" content="${canonicalEsc}" />` : '';
  const jsonLdBlock = seo.jsonLd
    ? `<script type="application/ld+json" data-seo-schema="true">\n${JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c')}\n    </script>`
    : '';

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      `<meta name="description" content="${descEsc}" />`
    )
    .replace(/<meta\s+name="robots"[\s\S]*?\/>/i, `<meta name="robots" content="${robotsEsc}" />`)
    .replace(/<link\s+rel="canonical"[\s\S]*?\/>/i, canonicalTag)
    .replace(/<meta\s+property="og:type"[\s\S]*?\/>/i, `<meta property="og:type" content="${ogTypeEsc}" />`)
    .replace(/<meta\s+property="og:title"[\s\S]*?\/>/i, `<meta property="og:title" content="${titleEsc}" />`)
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${descEsc}" />`
    )
    .replace(/<meta\s+property="og:url"[\s\S]*?\/>/i, ogUrlTag)
    .replace(/<meta\s+property="og:image"[\s\S]*?\/>/i, `<meta property="og:image" content="${ogImgEsc}" />`)
    .replace(/<meta\s+name="twitter:title"[\s\S]*?\/>/i, `<meta name="twitter:title" content="${titleEsc}" />`)
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
      `<meta name="twitter:description" content="${descEsc}" />`
    )
    .replace(/<meta\s+name="twitter:image"[\s\S]*?\/>/i, `<meta name="twitter:image" content="${ogImgEsc}" />`)
    .replace(/<!-- SEO_JSONLD_START -->[\s\S]*?<!-- SEO_JSONLD_END -->/i, jsonLdBlock);
};

// Search Engine Crawler Endpoints (robots.txt & live dynamic sitemap.xml)
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Allow: /images/',
      'Disallow: /admin',
      'Disallow: /admin.xyz',
      'Disallow: /api/',
      'Disallow: /cart',
      'Disallow: /checkout',
      '',
      `Sitemap: ${SITE_ORIGIN}/sitemap.xml`
    ].join('\n')
  );
});

app.get('/sitemap.xml', async (_req, res) => {
  try {
    const { rows } = await query(
      'SELECT slug, created_at FROM public.products WHERE published = TRUE ORDER BY id DESC'
    ).catch(() => ({ rows: [] }));

    const staticPages = [
      { path: '/', changefreq: 'daily', priority: '1.0' },
      { path: '/products', changefreq: 'daily', priority: '0.9' },
      { path: '/services', changefreq: 'weekly', priority: '0.8' },
      { path: '/projects', changefreq: 'weekly', priority: '0.8' },
      { path: '/about', changefreq: 'monthly', priority: '0.7' },
      { path: '/contact', changefreq: 'monthly', priority: '0.7' }
    ];

    const urlEntries = staticPages.map(
      (page) =>
        `  <url>\n    <loc>${escapeXml(`${SITE_ORIGIN}${page.path}`)}</loc>\n    <changefreq>${page.changefreq}</changefreq>\n    <priority>${page.priority}</priority>\n  </url>`
    );

    for (const row of rows) {
      if (!row.slug) continue;
      const lastmod = row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : '';
      urlEntries.push(
        `  <url>\n    <loc>${escapeXml(`${SITE_ORIGIN}/products/${encodeURIComponent(row.slug)}`)}</loc>${
          lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''
        }\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`
      );
    }

    res.type('application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries.join('\n')}\n</urlset>\n`
    );
  } catch (err) {
    res.status(500).type('text/plain').send('Unable to generate sitemap');
  }
});

// Serve built React frontend in production (Hostinger Node.js hosting)
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path === '/index.html') {
      return res.redirect(301, '/');
    }
    if (
      req.path.length > 1 &&
      req.path.endsWith('/') &&
      !req.path.startsWith('/api/') &&
      !req.path.startsWith('/uploads/')
    ) {
      const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      return res.redirect(301, `${req.path.replace(/\/+$/, '') || '/'}${qs}`);
    }
    next();
  });
  app.use(
    '/assets',
    express.static(path.join(DIST_DIR, 'assets'), { maxAge: '1y', immutable: true })
  );
  app.use(express.static(DIST_DIR, { index: false }));

  app.get(/^(?!\/api(?:\/|$)|\/uploads(?:\/|$)).*/, async (req, res) => {
    try {
      const templateHtml = fs.readFileSync(indexHtmlPath, 'utf8');
      const reqPath = req.path || '/';

      if (
        reqPath === '/admin.xyz' ||
        reqPath.startsWith('/admin.xyz/') ||
        reqPath === '/admin' ||
        reqPath.startsWith('/admin/') ||
        reqPath === '/cart' ||
        reqPath === '/checkout'
      ) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        return res.status(200).send(
          injectSeoMetadata(templateHtml, {
            title: reqPath.includes('admin')
              ? 'Admin Portal | Salman Solar & Electronics'
              : 'Shopping Cart & Checkout | Salman Solar & Electronics',
            description: 'Private store management and checkout page.',
            robots: 'noindex, nofollow',
            canonical: ''
          })
        );
      }

      if (reqPath === '/') {
        const { rows: setRows } = await query('SELECT "key", "value" FROM public.settings').catch(() => ({
          rows: []
        }));
        const settingsMap = Object.fromEntries(setRows.map((r) => [r.key, r.value]));
        return res.status(200).send(
          injectSeoMetadata(templateHtml, {
            title: 'Salman Solar & Electronics | Solar & Electronics Store in Bajaur',
            description:
              'Salman Solar & Electronics in Pashat, Salarzai, Bajaur offers solar panels, inverters and batteries, electronics and home appliances, online shopping and installation services.',
            robots: 'index, follow',
            canonical: `${SITE_ORIGIN}/`,
            ogType: 'website',
            ogImage: `${SITE_ORIGIN}/images/hero-banner.jpg`,
            jsonLd: buildHomepageSchemas(settingsMap)
          })
        );
      }

      if (reqPath === '/products') {
        return res.status(200).send(
          injectSeoMetadata(templateHtml, {
            title: 'Solar Panels, Inverters, Batteries & Electronics | Salman Solar & Electronics',
            description:
              'Browse solar panels, hybrid inverters, lithium and tubular batteries, electronics and home appliances at Salman Solar & Electronics in Pashat, Salarzai, Bajaur.',
            robots: 'index, follow',
            canonical: `${SITE_ORIGIN}/products`,
            ogType: 'website',
            ogImage: `${SITE_ORIGIN}/images/hero-banner.jpg`
          })
        );
      }

      if (reqPath.startsWith('/products/')) {
        const slug = decodeURIComponent(reqPath.slice('/products/'.length)).split('/')[0];
        const { rows } = await query(
          `SELECT p.*, c.name AS category
           FROM public.products p
           LEFT JOIN public.categories c ON c.id = p.category_id
           WHERE p.slug = $1 AND p.published = TRUE
           LIMIT 1`,
          [slug]
        ).catch(() => ({ rows: [] }));

        const p = rows[0];
        if (!p) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
          return res.status(404).send(
            injectSeoMetadata(templateHtml, {
              title: 'Product Not Found | Salman Solar & Electronics',
              description: 'The requested product could not be found at Salman Solar & Electronics.',
              robots: 'noindex, nofollow',
              canonical: ''
            })
          );
        }

        const imgs = parseMedia(p.images);
        const prodImg = toAbsoluteSiteUrl(imgs[0], `${SITE_ORIGIN}/images/hero-banner.jpg`);
        const prodCanonical = `${SITE_ORIGIN}/products/${encodeURIComponent(p.slug)}`;
        const prodDesc = truncateMeta(
          p.short_description ||
            p.description ||
            `${p.name}${p.category ? ` in ${p.category}` : ''} available at Salman Solar & Electronics in Pashat, Salarzai, Bajaur.`
        );
        const activePrice = Number(p.discount_price || p.selling_price || 0);
        const productSchema = {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          description: prodDesc,
          image: imgs.length ? imgs.map((u) => toAbsoluteSiteUrl(u, prodImg)) : [prodImg],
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
        };

        return res.status(200).send(
          injectSeoMetadata(templateHtml, {
            title: `${p.name} | Salman Solar & Electronics`,
            description: prodDesc,
            robots: 'index, follow',
            canonical: prodCanonical,
            ogType: 'product',
            ogImage: prodImg,
            jsonLd: productSchema
          })
        );
      }

      const staticRouteSeo = {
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

      const matched = staticRouteSeo[reqPath];
      if (matched) {
        return res.status(200).send(
          injectSeoMetadata(templateHtml, {
            title: matched.title,
            description: matched.description,
            robots: 'index, follow',
            canonical: `${SITE_ORIGIN}${reqPath}`,
            ogType: 'website',
            ogImage: `${SITE_ORIGIN}/images/hero-banner.jpg`
          })
        );
      }

      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return res.status(404).send(
        injectSeoMetadata(templateHtml, {
          title: 'Page Not Found | Salman Solar & Electronics',
          description: 'The requested page could not be found at Salman Solar & Electronics.',
          robots: 'noindex, nofollow',
          canonical: ''
        })
      );
    } catch {
      return res.sendFile(indexHtmlPath);
    }
  });
}

// Safe global error handler (never leak internal stack traces)
app.use((err, _req, res, _next) => {
  console.error('API Error:', err.message);
  res.status(err.status || 500).json({ message: err.message || 'Unexpected server error' });
});

initDatabase()
  .then(() => {
    app.listen(port, () =>
      console.log(`Salman Solar API running at http://localhost:${port} (Supabase PostgreSQL)`)
    );
  })
  .catch((err) => {
    console.error('Failed to connect to Supabase PostgreSQL or initialize database:', err);
    process.exit(1);
  });
