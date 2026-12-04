// GET /api/records?term=...  — everything the page needs for one term.
// Review remarks are coordinators-only: they are returned only with a valid edit code.
import { q, codeOk, send } from "./_db.js";

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, "http://x");
    const term = url.searchParams.get("term") || "";
    if (!term) return send(res, 400, { error: "term is required" });
    const editor = codeOk(req);

    const projects = await q(
      `SELECT id, team_no, title, domain, guide, members, final_link, notes, updated_by, updated_at
       FROM projects WHERE term = $1 ORDER BY id`, [term]);
    const reviews = await q(
      `SELECT project_id, review, status, link, remarks, updated_by, updated_at
       FROM review_status WHERE term = $1`, [term]);
    const edits = await q(
      `SELECT event_id, title, type, dates, cancelled, custom, updated_by, updated_at
       FROM event_edits WHERE term = $1`, [term]);

    for (const p of projects) {
      if (typeof p.members === "string") p.members = JSON.parse(p.members);
      if (!editor) p.notes = "";
    }
    for (const r of reviews) if (!editor) r.remarks = "";
    for (const e of edits) if (typeof e.dates === "string") e.dates = JSON.parse(e.dates);

    return send(res, 200, { projects, reviews, edits, editor });
  } catch (e) {
    return send(res, 500, { error: e.message });
  }
}
