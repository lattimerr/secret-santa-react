import { json, fail, requireAdmin, randomToken, makeMatching } from "../../../_lib.js";

export async function onRequestPost({ params, request, env }) {
  const event = await requireAdmin(env.DB, params.id, request);
  if (!event) return fail("Event not found or organiser key is incorrect.", 404);
  if (event.drawn_at) return fail("A draw already exists. Reset it before drawing again.", 409);
  const result = await env.DB.prepare("SELECT id, name, exclusions FROM participants WHERE event_id = ?")
    .bind(params.id).all();
  const participants = (result.results || []).map(p => ({...p, exclusions: JSON.parse(p.exclusions || "[]")}));
  let matches;
  try { matches = makeMatching(participants); } catch (e) { return fail(e.message, 422); }
  const inserts = [];
  const links = [];
  for (const p of participants) {
    const recipientId = matches.get(p.id);
    const token = randomToken(32);
    const tokenHash = await (async () => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
    })();
    inserts.push(env.DB.prepare(
      "INSERT INTO assignments (id, event_id, giver_id, recipient_id, reveal_token_hash) VALUES (?, ?, ?, ?, ?)"
    ).bind(crypto.randomUUID(), params.id, p.id, recipientId, tokenHash));
    links.push({ giverId: p.id, giverName: p.name, token });
  }
  inserts.push(env.DB.prepare("UPDATE events SET drawn_at = CURRENT_TIMESTAMP WHERE id = ?").bind(params.id));
  await env.DB.batch(inserts);
  return json({ links });
}

export async function onRequestDelete({ params, request, env }) {
  const event = await requireAdmin(env.DB, params.id, request);
  if (!event) return fail("Event not found or organiser key is incorrect.", 404);
  await env.DB.prepare("DELETE FROM assignments WHERE event_id = ?").bind(params.id).run();
  await env.DB.prepare("UPDATE events SET drawn_at = NULL WHERE id = ?").bind(params.id).run();
  return json({ ok: true });
}
