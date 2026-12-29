# EcoFurnish

**Sustainable furniture, built from recycled materials: a full-stack e-commerce platform.**

EcoFurnish is an online store for furniture made from reclaimed plastic and wood, built in Addis Ababa. Every product shows how much plastic it kept out of a landfill, as a real number per item rather than a vague "eco-friendly" claim.

This repository is the full source: storefront, checkout, customer accounts, an admin dashboard, delivery management, and a few AI-assisted features.

---

## Features

**Storefront**
- Product catalog with search, category filters, product options (color and size) and multi-currency pricing
- Product cards with hover preview, wishlist, cart, and reviews and ratings
- Installable app (PWA) with an offline shell and a dark/light theme

**Accounts and checkout**
- Email and password sign-in (Better Auth) with email verification, optional Google, Microsoft, GitHub and Discord sign-in, profile, avatar presets, password change and currency preference
- Payment through Chapa (cards, Telebirr, CBE Birr and bank transfer), confirmed server-side before an order counts as paid
- Order history with a visual tracking timeline, and a personal "impact" total in kg of plastic diverted
- A referral program with rewards applied at checkout

**Delivery**
- A dispatcher area to assign paid orders to drivers
- Drivers work from a private link and confirm pickup and delivery with the buyer's PIN
- A map to place the delivery pin (OpenStreetMap by default, MapTiler or Mapbox if you add a key)

**Admin**
- Product and order management, CSV product import, featured products, editable site pages
- Admin settings for real stock vs demo stock, automatic restock, maintenance mode, an announcement banner and more
- Read-only guest access and a demo mode, so people can look around the admin without touching real data
- Newsletter broadcasts, an inbox for incoming email, and a daily business digest over Telegram

**AI-assisted**
- A storefront support chat grounded only in real store facts. It is told to refuse rather than invent an answer
- A personal Telegram bot for natural-language access to the same store data

---

## Tech stack

| | |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, shadcn/ui, Base UI |
| Database | Postgres on Neon, Drizzle ORM |
| Auth | Better Auth |
| Payments | Chapa |
| Email | Resend |
| Bot protection | Cloudflare Turnstile |
| File storage | Vercel Blob (optional, for CSV import photos) |
| Maps | MapLibre and Mapbox GL, with OpenStreetMap, MapTiler or Mapbox tiles |
| AI | Gemini, with Groq as a fallback |
| Hosting | Vercel |

---

## Requirements

| You need | Notes |
|---|---|
| **Node.js 22.13 or newer** | 22 LTS is recommended (`nvm use` reads `.nvmrc`). Next.js alone needs 20.9, but the pinned pnpm 11 needs 22.13. |
| **pnpm 11** | This project uses pnpm, not npm: the lockfile is `pnpm-lock.yaml` and its security overrides are pnpm-only. Install it with `corepack enable` or `npm install -g pnpm`. |
| A **Neon** account | Free. The app talks to Neon over HTTP, so a plain local Postgres will not work. |
| A **Chapa** account | Free test mode, no business verification needed to try it. |
| A **Resend** account | The free tier is enough. Needed for the emails customers receive. |
| A **Cloudflare Turnstile** widget | Free. Optional while developing locally, required in production. |

Everything else (Telegram, AI keys, social sign-in, map keys, photo hosting) is optional.

---

## Quick start

```bash
# 1. Get the code and install
git clone <your-repo-url> ecofurnish
cd ecofurnish
pnpm install                 # no pnpm yet? run:  npm install -g pnpm   first

# 2. Create your settings file, then open .env and fill in the placeholders
cp .env.example .env

# 3. Create the database tables (run ONCE, on an empty Neon database)
pnpm db:push                 # same as: npx drizzle-kit push
pnpm auth:migrate            # login tables; answer "yes" when asked

# 4. Add the starter products
pnpm db:seed

# 5. Run it
pnpm dev                     # opens on http://localhost:3000
```

Then sign up on the site and make yourself an admin:

```bash
pnpm make-admin you@example.com
```

**Fill in at least** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` before step 3, and `CHAPA_SECRET_KEY` (a test key) to try checkout. Every variable is explained inside [`.env.example`](.env.example).

The full walk-through, with where to get each key and a troubleshooting list, is in **[SETUP.md](SETUP.md)**.

> **Important:** `pnpm db:push` is a first-time command. Run it again on a database that already has the tables and it stops with `relation "..." already exists`. For later database changes use [`sql/neon-setup.sql`](sql/README.md).

---

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Start the development server |
| `pnpm build` / `pnpm start` | Production build, then serve it |
| `pnpm lint` | Run ESLint |
| `pnpm db:push` | Create all tables on an **empty** database (`npx drizzle-kit push`) |
| `pnpm auth:migrate` | Create or update the Better Auth tables |
| `pnpm db:seed` | Add the starter products |
| `pnpm make-admin <email>` | Give a signed-up user the admin role (add `dispatcher` after the email for a dispatcher instead) |
| `pnpm make-demo-guest <email> [hours]` | Turn an account into a temporary read-only demo guest |

---

## Going live

Deploying to Vercel, connecting a domain, and **switching Chapa from test mode to live mode** are covered step by step in **[DEPLOY.md](DEPLOY.md)**.

---

## Project map

```
app/            Pages and API routes (storefront, checkout, account, admin, dispatcher, driver, api/*)
components/     UI components
lib/            Business logic: auth, payments (Chapa), email, stock, delivery, settings
db/             Database schema, seed and helper scripts
sql/            Plain SQL for Neon: setup, checker, one-off changes (see sql/README.md)
config/         Site-wide settings
docs/           Longer notes (architecture, Telegram bot, brand guidelines)
public/         Images, icons and the PWA files
```

## More documentation

- [SETUP.md](SETUP.md): local setup, step by step
- [DEPLOY.md](DEPLOY.md): Vercel deployment, domain, Chapa live mode, upgrading
- [sql/README.md](sql/README.md): the database SQL files
- [TESTING.md](TESTING.md): a checklist for testing everything by hand
- [SETUP-CAPTCHA.md](SETUP-CAPTCHA.md), [SETUP-IMAGES.md](SETUP-IMAGES.md): Turnstile and product-image notes
- [docs/](docs): architecture, Telegram bot, brand guidelines

---

Designed and built by **NF** ([github.com/STOIC-Z-GHOST](https://github.com/STOIC-Z-GHOST)).
