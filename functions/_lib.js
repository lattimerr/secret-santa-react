const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

const fail = (message, status = 400) => json({ error: message }, status);

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = 24) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return [...data].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

async function requireAdmin(db, eventId, request) {
  const key = request.headers.get("x-admin-key") || "";
  if (!key) return null;
  const event = await db.prepare("SELECT id, name, admin_key_hash, drawn_at FROM events WHERE id = ?").bind(eventId).first();
  if (!event) return null;
  return (await sha256(key)) === event.admin_key_hash ? event : null;
}

function normalizeParticipants(input) {
  if (!Array.isArray(input) || input.length < 2) throw new Error("Add at least two participants.");
  if (input.length > 500) throw new Error("A maximum of 500 participants is supported.");
  const rows = input.map((p, i) => ({
    id: typeof p.id === "string" && p.id ? p.id : crypto.randomUUID(),
    name: String(p.name || "").trim().replace(/\s+/g, " "),
    email: String(p.email || "").trim(),
    exclusions: Array.isArray(p.exclusions) ? p.exclusions.map(x => String(x).trim()).filter(Boolean) : []
  }));
  if (rows.some(p => !p.name)) throw new Error("Every participant needs a name.");
  const names = rows.map(p => p.name.toLocaleLowerCase());
  if (new Set(names).size !== names.length) throw new Error("Participant names must be unique. Check for duplicate names.");
  return rows;
}

function makeMatching(participants) {
  const byName = new Map(participants.map(p => [p.name.toLocaleLowerCase(), p.id]));
  const blocked = new Map();
  for (const p of participants) {
    const set = new Set([p.id]);
    for (const raw of p.exclusions) {
      const id = byName.get(raw.toLocaleLowerCase());
      if (id) set.add(id);
    }
    blocked.set(p.id, set);
  }
  // Exclusions are mutual: either person's exclusion blocks the pair.
  for (const p of participants) {
    for (const q of participants) {
      if (blocked.get(q.id).has(p.id)) blocked.get(p.id).add(q.id);
    }
  }
  const candidates = new Map();
  for (const p of participants) {
    const options = participants.filter(q => !blocked.get(p.id).has(q.id)).map(q => q.id);
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    candidates.set(p.id, options);
  }
  // Kuhn augmenting-path matching: complete if a valid one exists.
  const recipientToGiver = new Map();
  function augment(giver, seen) {
    for (const recipient of candidates.get(giver)) {
      if (seen.has(recipient)) continue;
      seen.add(recipient);
      const previous = recipientToGiver.get(recipient);
      if (!previous || augment(previous, seen)) {
        recipientToGiver.set(recipient, giver);
        return true;
      }
    }
    return false;
  }
  const order = [...participants].sort((a, b) => candidates.get(a.id).length - candidates.get(b.id).length);
  for (const giver of order) {
    if (!augment(giver.id, new Set())) {
      throw new Error("No valid draw exists with these exclusions. Remove or adjust some exclusions and try again.");
    }
  }
  const giverToRecipient = new Map();
  for (const [recipient, giver] of recipientToGiver) giverToRecipient.set(giver, recipient);
  return giverToRecipient;
}

export { json, fail, sha256, randomToken, readJson, requireAdmin, normalizeParticipants, makeMatching };
