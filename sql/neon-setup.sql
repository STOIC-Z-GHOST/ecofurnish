-- EcoFurnish: database setup for Neon
--
-- WHAT THIS IS
--   The extra tables, columns and indexes the app needs, in the order they
--   were added (sections 1 to 9). They sit on top of the base tables that
--   `pnpm db:push` creates.
--   It replaces the old run-this-in-neon-first.sql and batch-a to batch-h files.
--
-- HOW TO USE
--   Paste the whole file into the Neon SQL editor (the database your Vercel
--   app uses) and run it. Run it BEFORE deploying code that needs a new section.
--   Every statement is safe to run again, so running it twice, or after a
--   section was already run on its own, changes nothing and does no harm.
--   Afterwards run sql/check-database.sql: zero rows means all is in place.
--
-- ADDING SOMETHING NEW LATER
--   Add a new numbered section at the bottom (and keep it safe to run twice:
--   CREATE ... IF NOT EXISTS, ADD COLUMN IF NOT EXISTS). Then add what it
--   creates to sql/check-database.sql.
--
-- NEEDS FIRST: the tables made by `pnpm db:push` (orders, products,
--   order_items, delivery_claims, ...). If one is missing you get a plain
--   `relation "..." does not exist` error and nothing after it runs.


-- ============================================================
-- 1. Order stock holds   (was run-this-in-neon-first.sql)
--    When an order is waiting on stock, why, and since when.
-- ============================================================
CREATE TABLE IF NOT EXISTS order_stock_holds (
  order_id text PRIMARY KEY REFERENCES orders(id),
  state    text NOT NULL,
  note     text,
  since    timestamp NOT NULL DEFAULT now()
);


-- ============================================================
-- 2. Chapa payment receipts   (was Batch A)
--    The receipt details of each paid order.
-- ============================================================
CREATE TABLE IF NOT EXISTS order_payments (
  order_id        text PRIMARY KEY REFERENCES orders(id),
  chapa_reference text NOT NULL,
  method          text,
  currency        text,
  amount          text,
  charge          text,
  paid_at         timestamp,
  recorded_at     timestamp NOT NULL DEFAULT now()
);


-- ============================================================
-- 3. Editable pages and guest admin access   (was Batch B)
-- ============================================================
CREATE TABLE IF NOT EXISTS site_pages (
  slug       text PRIMARY KEY,
  title      text NOT NULL,
  body       text NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now(),
  updated_by text
);

CREATE TABLE IF NOT EXISTS site_page_revisions (
  id       text PRIMARY KEY,
  slug     text NOT NULL,
  title    text NOT NULL,
  body     text NOT NULL,
  saved_at timestamp NOT NULL DEFAULT now(),
  saved_by text
);
CREATE INDEX IF NOT EXISTS site_page_revisions_slug_idx ON site_page_revisions (slug, saved_at);

CREATE TABLE IF NOT EXISTS admin_guests (
  email      text PRIMARY KEY,
  expires_at timestamp NOT NULL,
  granted_by text,
  created_at timestamp NOT NULL DEFAULT now(),
  revoked_at timestamp
);


-- ============================================================
-- 4. Access managers   (was Batch C)
--    People allowed to invite read-only guests (section 3's admin_guests).
-- ============================================================
CREATE TABLE IF NOT EXISTS admin_delegates (
  email      text PRIMARY KEY,
  max_days   integer NOT NULL DEFAULT 7,
  max_active integer NOT NULL DEFAULT 5,
  created_by text,
  created_at timestamp NOT NULL DEFAULT now(),
  revoked_at timestamp
);


-- ============================================================
-- 5. Product options: colors and sizes   (was Batch D)
--    Each option has its own stock and small price difference.
-- ============================================================
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS has_variants boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS product_variants (
  id          text PRIMARY KEY,
  product_id  text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color       text NOT NULL DEFAULT '',
  size        text NOT NULL DEFAULT '',
  price_delta numeric(10,2) NOT NULL DEFAULT 0.00,
  stock       integer NOT NULL DEFAULT 0,
  image_url   text,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_variants_product_idx ON product_variants (product_id);

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS variant_id    text,
  ADD COLUMN IF NOT EXISTS variant_label text;


-- ============================================================
-- 6. Featured products   (was Batch E)
--    Which products appear in the homepage "Featured products" row.
-- ============================================================
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS featured boolean NOT NULL DEFAULT false;


-- ============================================================
-- 7. Admin settings switches   (was Batch F)
--    Until this exists, every switch simply keeps its built-in default.
-- ============================================================
CREATE TABLE IF NOT EXISTS site_settings (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now(),
  updated_by text
);


-- ============================================================
-- 8. Demo mode   (was Batch G)
--    Private sample copies of the site for guests and admins.
--    Until this exists, demo mode simply can't start.
-- ============================================================
CREATE TABLE IF NOT EXISTS demo_sandboxes (
  id         text PRIMARY KEY,
  state      text NOT NULL,
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);


-- ============================================================
-- 9. One waiting claim per delivery step   (was Batch H)
--    Until this exists the site works as before: a double tap by a driver
--    can still leave two waiting claims.
-- ============================================================

-- If a double tap ever left two waiting claims for the same step, keep the
-- oldest and mark the extras declined, so the index below can be created.
UPDATE delivery_claims c
SET status = 'declined',
    dispatcher_note = 'Duplicate of an earlier claim (set aside by batch H)',
    reviewed_at = now()
WHERE c.status = 'pending'
  AND EXISTS (
    SELECT 1 FROM delivery_claims o
    WHERE o.assignment_id = c.assignment_id
      AND o.claim_type = c.claim_type
      AND o.status = 'pending'
      AND (o.created_at, o.id) < (c.created_at, c.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS delivery_claims_one_pending_idx
  ON delivery_claims (assignment_id, claim_type)
  WHERE status = 'pending';
