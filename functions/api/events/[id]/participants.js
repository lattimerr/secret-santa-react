import { json, fail, requireAdmin, readJson, normalizeParticipants } from "../../../_lib.js";

export async function onRequestPut({ params, request, env }) {
  const event = await requireAdmin(env.DB, params.id, request);
  if (!event) return fail("Event not found or organiser key is incorrect.", 404);
  if (event.drawn_at) return fail("This draw has already been made. Reset the draw before changing participants.", 409);
  const body = await readJson(request);
  let rows;
  try { rows = normalizeParticipants(body?.participants); }
  catch (e) { return fail(e.message); }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM participants WHERE event_id = ?").bind(params.id),
    ...rows.map(p => env.DB.prepare(
      "INSERT INTO participants (id, event_id, name, email, exclusions) VALUES (?, ?, ?, ?, ?)"
    ).bind(p.id, params.id, p.name, p.email, JSON.stringify(p.exclusions)))
  ]);
  return json({ participants: rows });
}
