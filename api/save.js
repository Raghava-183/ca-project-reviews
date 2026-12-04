// POST /api/save  — every change goes through here. Requires the edit code.
// Body: { action, term, by, ...fields }
import { q, codeOk, readBody, send } from "./_db.js";

const STATUSES = ["pending", "done", "absent", "redo"];
const clean = (v, max = 2000) => String(v ?? "").trim().slice(0, max);
const isLink = (v) => v === "" || /^https?:\/\//i.test(v);

function cleanMembers(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((m) => ({ reg: clean(m.reg, 40), name: clean(m.name, 120) }))
    .filter((m) => m.reg || m.name)
    .slice(0, 10);
}

function cleanProject(p) {
  const out = {
    team_no: clean(p.team_no, 40),
    title: clean(p.title, 300),
    domain: clean(p.domain, 80),
    guide: clean(p.guide, 120),
    members: cleanMembers(p.members),
    final_link: clean(p.final_link, 1000),
    notes: clean(p.notes, 2000),
  };
  if (!out.title && !out.team_no) throw new Error("Give the project a title or a team number.");
  if (!isLink(out.final_link)) throw new Error("The project link must start with https://");
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST" });
  if (!codeOk(req)) return send(res, 401, { error: "Sign in again — the edit code was not accepted." });
  try {
    const b = await readBody(req);
    const term = clean(b.term, 60);
    const by = clean(b.by, 80) || "Unknown";
    if (!term) return send(res, 400, { error: "term is required" });

    switch (b.action) {
      case "project.save": {
        const p = cleanProject(b.project || {});
        if (b.project && b.project.id) {
          const rows = await q(
            `UPDATE projects SET team_no=$1, title=$2, domain=$3, guide=$4, members=$5::jsonb,
               final_link=$6, notes=$7, updated_by=$8, updated_at=now()
             WHERE id=$9 AND term=$10 RETURNING id`,
            [p.team_no, p.title, p.domain, p.guide, JSON.stringify(p.members), p.final_link, p.notes, by, Number(b.project.id), term]);
          if (!rows.length) return send(res, 404, { error: "That project no longer exists." });
          return send(res, 200, { ok: true, id: rows[0].id });
        }
        const rows = await q(
          `INSERT INTO projects (term, team_no, title, domain, guide, members, final_link, notes, updated_by)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9) RETURNING id`,
          [term, p.team_no, p.title, p.domain, p.guide, JSON.stringify(p.members), p.final_link, p.notes, by]);
        return send(res, 200, { ok: true, id: rows[0].id });
      }

      case "project.import": {
        const list = Array.isArray(b.projects) ? b.projects.slice(0, 300) : [];
        if (!list.length) return send(res, 400, { error: "Nothing to import." });
        const cleaned = list.map(cleanProject);
        let n = 0;
        for (const p of cleaned) {
          await q(
            `INSERT INTO projects (term, team_no, title, domain, guide, members, final_link, notes, updated_by)
             VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`,
            [term, p.team_no, p.title, p.domain, p.guide, JSON.stringify(p.members), p.final_link, p.notes, by]);
          n++;
        }
        return send(res, 200, { ok: true, imported: n });
      }

      case "project.delete": {
        const id = Number(b.id);
        await q(`DELETE FROM review_status WHERE project_id=$1 AND term=$2`, [id, term]);
        await q(`DELETE FROM projects WHERE id=$1 AND term=$2`, [id, term]);
        return send(res, 200, { ok: true });
      }

      case "review.set": {
        const id = Number(b.project_id), review = Number(b.review);
        const status = STATUSES.includes(b.status) ? b.status : "pending";
        const link = clean(b.link, 1000), remarks = clean(b.remarks, 2000);
        if (!isLink(link)) throw new Error("The review link must start with https://");
        if (!(review >= 1 && review <= 12)) throw new Error("Unknown review.");
        await q(
          `INSERT INTO review_status (project_id, review, term, status, link, remarks, updated_by, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,now())
           ON CONFLICT (project_id, review) DO UPDATE SET
             status=EXCLUDED.status, link=EXCLUDED.link, remarks=EXCLUDED.remarks,
             updated_by=EXCLUDED.updated_by, updated_at=now()`,
          [id, review, term, status, link, remarks, by]);
        return send(res, 200, { ok: true });
      }

      case "event.save": {
        const id = clean(b.event_id, 120) || "custom-" + Date.now();
        const dates = (Array.isArray(b.dates) ? b.dates : [])
          .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 120);
        if (!dates.length) throw new Error("Pick at least one date.");
        await q(
          `INSERT INTO event_edits (term, event_id, title, type, dates, cancelled, custom, updated_by, updated_at)
           VALUES ($1,$2,$3,$4,$5::jsonb,false,$6,$7,now())
           ON CONFLICT (term, event_id) DO UPDATE SET
             title=EXCLUDED.title, type=EXCLUDED.type, dates=EXCLUDED.dates, cancelled=false,
             custom=event_edits.custom OR EXCLUDED.custom, updated_by=EXCLUDED.updated_by, updated_at=now()`,
          [term, id, clean(b.title, 200), clean(b.type, 20), JSON.stringify(dates), !!b.custom, by]);
        return send(res, 200, { ok: true, event_id: id });
      }

      case "event.cancel":
      case "event.restore": {
        const id = clean(b.event_id, 120);
        const cancel = b.action === "event.cancel";
        if (cancel) {
          await q(
            `INSERT INTO event_edits (term, event_id, cancelled, custom, updated_by, updated_at)
             VALUES ($1,$2,true,false,$3,now())
             ON CONFLICT (term, event_id) DO UPDATE SET cancelled=true, updated_by=EXCLUDED.updated_by, updated_at=now()`,
            [term, id, by]);
        } else {
          // Restoring removes the override entirely, so the published version comes back.
          await q(`DELETE FROM event_edits WHERE term=$1 AND event_id=$2`, [term, id]);
        }
        return send(res, 200, { ok: true });
      }

      default:
        return send(res, 400, { error: "Unknown action." });
    }
  } catch (e) {
    return send(res, 400, { error: e.message });
  }
}
