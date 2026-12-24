"use server";

import { checkPassword, hashPassword } from "../../scripts/password.mjs";
import { db } from "./db";
import { endSession, getUser, startSession } from "./session";

// After success the browser does a full load of `to`. A redirect from here would let
// Next.js replay the "please sign in" page it remembered from before.
export type FormState = { error: string; values?: Record<string, string>; to?: string };

/** Only paths on this site, so a crafted link cannot send people elsewhere. */
const safeNext = (value: string) => (/^\/(?![/\\])[^\s\\]*$/.test(value) ? value : "/");

const field = (data: FormData, name: string) => String(data.get(name) ?? "");

export async function register(_: FormState, data: FormData): Promise<FormState> {
  const name = field(data, "name").trim();
  const email = field(data, "email").trim().toLowerCase();
  const mobile = field(data, "mobile").trim();
  const password = field(data, "password");
  const values = { name, email, mobile };

  if (!name || name.length > 60) return { error: "Please enter your name.", values };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return { error: "Please enter a valid email.", values };
  if (!/^[6-9]\d{9}$/.test(mobile)) return { error: "Please enter a 10-digit Indian mobile number.", values };
  if (password.length < 8 || password.length > 100) return { error: "Use 8 to 100 characters for your password.", values };
  if (password !== field(data, "confirm")) return { error: "The passwords do not match.", values };

  try {
    const { rows } = await db().query<{ id: number }>(
      "INSERT INTO users (name, email, mobile, password_hash) VALUES ($1, $2, $3, $4) RETURNING id",
      [name, email, mobile, await hashPassword(password)],
    );
    await startSession(rows[0].id);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return { error: "An account with this email or mobile already exists.", values };
    console.error("Registration failed:", error);
    return { error: "We could not create your account. Please try again.", values };
  }
  return { error: "", to: safeNext(field(data, "next")) };
}

export async function login(_: FormState, data: FormData): Promise<FormState> {
  const identifier = field(data, "identifier").trim().toLowerCase();
  const password = field(data, "password");
  const values = { identifier };
  if (!identifier || !password || identifier.length > 120 || password.length > 100) {
    return { error: "Enter your email or mobile number and password.", values };
  }

  try {
    const recent = await db().query("SELECT 1 FROM login_attempts WHERE identifier = $1 AND at > now() - interval '15 minutes'", [identifier]);
    if ((recent.rowCount ?? 0) >= 8) return { error: "Too many attempts. Please wait 15 minutes.", values };
    await db().query("INSERT INTO login_attempts (identifier) VALUES ($1)", [identifier]);

    const { rows } = await db().query<{ id: number; password_hash: string }>(
      "SELECT id, password_hash FROM users WHERE email = $1 OR mobile = $1",
      [identifier],
    );
    // The same message either way, so nobody can find out who has an account.
    if (!rows[0] || !(await checkPassword(password, rows[0].password_hash))) {
      return { error: "Those details do not match an account.", values };
    }
    await db().query("DELETE FROM login_attempts WHERE identifier = $1", [identifier]);
    await startSession(rows[0].id);
  } catch (error) {
    console.error("Login failed:", error);
    return { error: "We could not sign you in. Please try again.", values };
  }
  return { error: "", to: safeNext(field(data, "next")) };
}

export async function logout() {
  await endSession();
}

export async function currentUser() {
  const user = await getUser().catch(() => null);
  return user && { name: user.name };
}
