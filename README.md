# Salman Solar & Electronics

Full-stack solar and electronics storefront with a management dashboard.

## Run locally

```bash
npm install
npm run dev
```

- Website: http://127.0.0.1:5173/
- API: http://localhost:5000
- Admin login: http://127.0.0.1:5173/admin/login

## Default admin

- Email: `admin@salmanelectronics.pk`
- Password: `Admin@12345`

Change these before deployment using `.env`.

## Environment

Copy `.env.example` to `.env` and set:

- `PORT`
- `JWT_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `CURRENCY`

## Database

The local database is SQLite at `server/salman.db`. The schema also establishes the relationships needed for a MySQL migration. Database credentials and secret keys must remain server-side.

## Main modules

Storefront, product catalog, product details, cart, guest checkout, installation requests, contact, admin dashboard, product management, orders, customers, expenses, settings, inventory movements, purchases and supplier structures are included. Add provider-specific credentials only for live payment, SMS, WhatsApp API or production file storage integrations.
