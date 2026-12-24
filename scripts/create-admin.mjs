// Creates or updates the admin account. Details come from the environment, so no
// password is kept in the code.
import pg from "pg";
import { hashPassword } from "./password.mjs";

const { DATABASE_URL, ADMIN_NAME, ADMIN_EMAIL, ADMIN_MOBILE, ADMIN_PASSWORD } = process.env;
if (!DATABASE_URL || !ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_MOBILE || !ADMIN_PASSWORD) {
  console.error("Set DATABASE_URL, ADMIN_NAME, ADMIN_EMAIL, ADMIN_MOBILE and ADMIN_PASSWORD.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();
await client.query(
  `INSERT INTO users (name, email, mobile, password_hash, role) VALUES ($1, lower($2), $3, $4, 'admin')
   ON CONFLICT (email) DO UPDATE SET name = $1, mobile = $3, password_hash = $4, role = 'admin'`,
  [ADMIN_NAME, ADMIN_EMAIL, ADMIN_MOBILE, await hashPassword(ADMIN_PASSWORD)],
);
await client.end();
console.log("Admin account is ready.");
