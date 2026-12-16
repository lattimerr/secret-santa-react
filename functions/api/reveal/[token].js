import { json, fail, sha256 } from "../../_lib.js";

export async function onRequestGet({ params, env }) {
  const tokenHash = await sha256(params.token);
  const row = await env.DB.prepare(
    `SELECT e.name AS event_name, giver.name AS giver_name, recipient.name AS recipient_name
     FROM assignments a
     JOIN events e ON e.id = a.event_id
     JOIN participants giver ON giver.id = a.giver_id
     JOIN participants recipient ON recipient.id = a.recipient_id
     WHERE a.reveal_token_hash = ?`
  ).bind(tokenHash).first();
  if (!row) return fail("This reveal link is invalid. Ask the organiser for a current link.", 404);
  return json(row);
}
