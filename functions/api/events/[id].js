import { json, fail, requireAdmin } from "../../_lib.js";

export async function onRequestGet({ params, request, env }) {
  const event = await requireAdmin(env.DB, params.id, request);
  if (!event) return fail("Event not found or organiser key is incorrect.", 404);
  const participants = await env.DB.prepare(
    "SELECT id, name, email, exclusions FROM participants WHERE event_id = ? ORDER BY name COLLATE NOCASE"
  ).bind(params.id).all();
  const assignments = await env.DB.prepare(
    `SELECT a.giver_id, a.recipient_id, p1.name AS giver_name, p2.name AS recipient_name
     FROM assignments a JOIN participants p1 ON p1.id = a.giver_id
     JOIN participants p2 ON p2.id = a.recipient_id WHERE a.event_id = ? ORDER BY p1.name COLLATE NOCASE`
  ).bind(params.id).all();
  return json({
    event: { id: event.id, name: event.name, drawnAt: event.drawn_at },
    participants: (participants.results || []).map(p => ({...p, exclusions: JSON.parse(p.exclusions || "[]")})),
    assignments: assignments.results || []
  });
}
