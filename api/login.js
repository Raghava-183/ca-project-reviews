// POST /api/login  { name, user, code }  — checks the coordinator login ID and password.
import { readBody, send, loginOk } from "./_db.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST" });
  try {
    const { name = "", user = "", code = "" } = await readBody(req);
    if (!String(name).trim()) return send(res, 400, { error: "Please enter your name." });
    if (!process.env.EDIT_CODE) return send(res, 500, { error: "EDIT_CODE is not set in Vercel. Add it and redeploy." });
    if (!loginOk(user, code)) return send(res, 401, { error: "Login ID or password is not correct." });
    return send(res, 200, { ok: true, name: String(name).trim() });
  } catch (e) {
    return send(res, 500, { error: e.message });
  }
}
