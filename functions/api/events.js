import { json, fail, sha256, randomToken, readJson } from "../_lib.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return fail("Database is not configured. Complete the Cloudflare D1 setup.", 503);
  const body = await readJson(request);
  const name = String(body?.name || "Secret Santa").trim().slice(0, 100);
  const adminKey = randomToken(32);
  const id = randomToken(9);
  await env.DB.prepare("INSERT INTO events (id, name, admin_key_hash) VALUES (?, ?, ?)")
    .bind(id, name, await sha256(adminKey)).run();
  return json({ id, name, adminKey }, 201);
}
