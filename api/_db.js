// Shared database helpers. Neon supplies DATABASE_URL when you connect it in Vercel.
import { neon } from "@neondatabase/serverless";

let sqlClient = null;
let ready = null;

export function db() {
  if (globalThis.__TEST_DB__) return globalThis.__TEST_DB__; // local tests only
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Connect the Neon database in Vercel and redeploy.");
  }
  if (!sqlClient) sqlClient = neon(process.env.DATABASE_URL);
  return sqlClient;
}

export async function q(text, params = []) {
  const sql = db();
  await ensureTables(sql);
  return sql.query(text, params);
}

function ensureTables(sql) {
  if (!ready) {
    ready = (async () => {
      const stmts = [
        `CREATE TABLE IF NOT EXISTS projects (
           id SERIAL PRIMARY KEY,
           term TEXT NOT NULL,
           team_no TEXT NOT NULL DEFAULT '',
           title TEXT NOT NULL DEFAULT '',
           domain TEXT NOT NULL DEFAULT '',
           guide TEXT NOT NULL DEFAULT '',
           members JSONB NOT NULL DEFAULT '[]',
           final_link TEXT NOT NULL DEFAULT '',
           notes TEXT NOT NULL DEFAULT '',
           updated_by TEXT NOT NULL DEFAULT '',
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
         )`,
        `CREATE TABLE IF NOT EXISTS review_status (
           project_id INTEGER NOT NULL,
           review INTEGER NOT NULL,
           term TEXT NOT NULL,
           status TEXT NOT NULL DEFAULT 'pending',
           link TEXT NOT NULL DEFAULT '',
           remarks TEXT NOT NULL DEFAULT '',
           updated_by TEXT NOT NULL DEFAULT '',
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
           PRIMARY KEY (project_id, review)
         )`,
        `CREATE TABLE IF NOT EXISTS event_edits (
           term TEXT NOT NULL,
           event_id TEXT NOT NULL,
           title TEXT NOT NULL DEFAULT '',
           type TEXT NOT NULL DEFAULT '',
           dates JSONB NOT NULL DEFAULT '[]',
           cancelled BOOLEAN NOT NULL DEFAULT false,
           custom BOOLEAN NOT NULL DEFAULT false,
           updated_by TEXT NOT NULL DEFAULT '',
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
           PRIMARY KEY (term, event_id)
         )`,
      ];
      for (const s of stmts) await sql.query(s, []);
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

// Coordinators sign in with a login ID (EDIT_USER, e.g. 213) and a password (EDIT_CODE).
export function loginOk(user, code) {
  const expUser = process.env.EDIT_USER || "";
  const expCode = process.env.EDIT_CODE || "";
  if (!expCode) return false;
  if (expUser && String(user).trim() !== expUser) return false;
  return code === expCode;
}

export function codeOk(req) {
  return loginOk(req.headers["x-edit-user"] || "", req.headers["x-edit-code"] || "");
}

export async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

export function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}
