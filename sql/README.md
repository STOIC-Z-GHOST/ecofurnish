# Database SQL

Everything here is run by hand in the **Neon SQL editor**, on the same database your Vercel app uses.

| File | What it does | When |
|---|---|---|
| `neon-setup.sql` | Adds the extra tables, columns and indexes the app needs, on top of the base tables from `pnpm db:push` (sections 1 to 9). | Before deploying code that needs something new. Safe to run as often as you like. |
| `check-database.sql` | Lists anything the app expects but the database doesn't have. **Zero rows = all good.** It only reads, it never changes anything. | After `neon-setup.sql`, and whenever something looks broken. |
| `one-off/rename-wardrobe.sql` | Renames one product (changes data, not structure). | Once, only if you want that rename. |

## Normal routine

1. Paste `neon-setup.sql` into the Neon SQL editor and run it.
2. Paste `check-database.sql` and run it. No rows back means done.

Running `neon-setup.sql` on a database that already has everything is fine. Neon may show lines like `relation "..." already exists, skipping`. That is normal and means nothing was changed.

## Adding something new later

Add a new numbered section at the bottom of `neon-setup.sql` (use `CREATE ... IF NOT EXISTS` and `ADD COLUMN IF NOT EXISTS` so it stays safe to run twice), then add the new table or column to the list in `check-database.sql`.

## Where the old files went

| Old file | Now |
|---|---|
| `run-this-in-neon-first.sql` | section 1 |
| `batch-a-run-in-neon-first.sql` | section 2 |
| `batch-b-run-in-neon-first.sql` | section 3 |
| `batch-c-run-in-neon-first.sql` | section 4 |
| `batch-d-run-in-neon-first.sql` | section 5 |
| `batch-e-run-in-neon-first.sql` | section 6 |
| `batch-f-run-in-neon-first.sql` | section 7 |
| `batch-g-run-in-neon-first.sql` | section 8 |
| `batch-h-run-in-neon-first.sql` | section 9 |
| `check-database.sql` (project root) | `sql/check-database.sql` |
| `rename-wardrobe-run-in-neon.sql` | `sql/one-off/rename-wardrobe.sql` |
