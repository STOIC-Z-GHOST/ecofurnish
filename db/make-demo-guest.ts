import "dotenv/config";
import { Pool } from "pg";

// Turns an existing account into a temporary read-only demo guest.
//
// 1. Sign up on the site with the demo email + a throwaway password
//    (use a password you don't mind posting publicly).
// 2. Run:  pnpm make-demo-guest demo@yourdomain.com 48
//          (second argument = hours the access should last, default 48)
//
// It marks the email as verified (the guest check requires it) and adds or
// refreshes the row in admin_guests. The role stays "user", so every admin
// server action still refuses the account. Access ends by itself at the
// expiry time. To end it sooner:  pnpm make-demo-guest demo@yourdomain.com revoke
async function run(emailArg: string, hoursArg: string) {
  const email = emailArg.trim().toLowerCase();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    if (hoursArg === "revoke") {
      const r = await pool.query(
        `UPDATE admin_guests SET revoked_at = now() WHERE email = $1 RETURNING email`,
        [email]
      );
      console.log(r.rowCount ? `Revoked ${email}.` : `No guest row for ${email}.`);
      return;
    }

    const hours = Number(hoursArg || 48);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 14) {
      throw new Error("Hours must be a number between 1 and 336.");
    }

    const u = await pool.query(
      `UPDATE "user" SET "emailVerified" = true WHERE email = $1 RETURNING id, name, role`,
      [email]
    );
    if (u.rowCount === 0) {
      throw new Error(`No user found with email "${email}". Sign up on the site first, then run this again.`);
    }
    if (u.rows[0].role === "admin") {
      throw new Error(`${email} is an admin. Use a separate, non-admin account for the demo.`);
    }

    const r = await pool.query(
      `INSERT INTO admin_guests (email, expires_at, granted_by, revoked_at)
       VALUES ($1, now() + ($2 || ' hours')::interval, 'owner', NULL)
       ON CONFLICT (email) DO UPDATE
         SET expires_at = EXCLUDED.expires_at, revoked_at = NULL, granted_by = 'owner'
       RETURNING expires_at`,
      [email, String(hours)]
    );
    console.log(`✓ ${email} is a read-only demo guest until ${r.rows[0].expires_at.toISOString()} (UTC).`);
  } finally {
    await pool.end();
  }
}

const [email, hours] = process.argv.slice(2);
if (!email) {
  console.error("Usage: pnpm make-demo-guest <email> [hours|revoke]");
  process.exit(1);
}
run(email, hours ?? "48").then(
  () => process.exit(0),
  (err) => {
    console.error("Failed:", err.message ?? err);
    process.exit(1);
  }
);
