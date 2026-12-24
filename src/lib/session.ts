import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

const COOKIE = "vistora_session";
const DAYS = 30;

export type User = { id: number; name: string; email: string; mobile: string; role: string };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  await db().query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${DAYS} days')`, [hashToken(token), userId]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS * 86_400,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  jar.delete(COOKIE);
  if (token) await db().query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}

export async function getUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { rows } = await db().query<User>(
    "SELECT u.id, u.name, u.email, u.mobile, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()",
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

/** Sends signed-out visitors to the login page, and back here afterwards. */
export async function requireUser(path: string, query: Record<string, string | string[] | undefined>) {
  const user = await getUser();
  if (user) return user;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (typeof value === "string") params.set(key, value);
  const next = params.size ? `${path}?${params}` : path;
  redirect(`/login?next=${encodeURIComponent(next)}`);
}
