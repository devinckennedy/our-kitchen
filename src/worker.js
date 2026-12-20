import { checkTarget, fetchPage } from "./importer.js";
import { searchFood, foodByCode } from "./food.js";
// Our kitchen: a Cloudflare Worker that serves the app and keeps its data.
//
// All data lives in one Durable Object ("home") backed by SQLite. Each record
// is a JSON document at a path such as "items/eggs" or "grocery/butter",
// the same shape the page uses everywhere. Phones keep a copy, send changes
// here, and pull what changed since they last looked. A WebSocket tells every
// open phone when something changed so the other one updates within a second.

import { DurableObject } from "cloudflare:workers";
import seed from "./seed.json";
import migrations from "./migrations.js";

const SEG = /^[A-Za-z0-9_.~:@+-]{1,200}$/;
const MAX_BODY = 256 * 1024;

function validPath(p) {
  const parts = p.split("/");
  return parts.length >= 2 && parts.length <= 16 && parts.length % 2 === 0 &&
    parts.every((s) => SEG.test(s) && s !== "." && s !== "..");
}
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function merge(a, b) {
  for (const k of Object.keys(b)) {
    if (isObj(b[k]) && isObj(a[k])) a[k] = merge({ ...a[k] }, b[k]);
    else a[k] = b[k];
  }
  return a;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const home = env.KITCHEN.get(env.KITCHEN.idFromName("home"));
      return home.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

export class Kitchen extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS docs(
        path TEXT PRIMARY KEY, coll TEXT NOT NULL, data TEXT,
        updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0)`);
      this.sql.exec(`CREATE INDEX IF NOT EXISTS docs_updated ON docs(updated)`);
      this.sql.exec(`CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)`);
      const done = this.sql.exec(`SELECT v FROM meta WHERE k = 'seeded'`).toArray();
      if (!done.length) {
        let t = Date.now();
        for (const [path, data] of Object.entries(seed)) {
          if (!validPath(path)) continue;
          this.sql.exec(
            `INSERT OR IGNORE INTO docs(path, coll, data, updated, deleted) VALUES (?, ?, ?, ?, 0)`,
            path, path.slice(0, path.lastIndexOf("/")), JSON.stringify(data), t++);
        }
        this.sql.exec(`INSERT INTO meta(k, v) VALUES ('seeded', ?)`, new Date().toISOString());
      }
      this.migrate();
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  migrate() {
    for (const m of migrations) {
      if (this.sql.exec(`SELECT 1 FROM meta WHERE k = ?`, "mig:" + m.id).toArray().length) continue;
      for (const [path, data] of Object.entries(m.add || {})) {
        if (!validPath(path)) continue;
        if (this.sql.exec(`SELECT 1 FROM docs WHERE path = ?`, path).toArray().length) continue;
        this.sql.exec(`INSERT INTO docs(path, coll, data, updated, deleted) VALUES (?, ?, ?, ?, 0)`,
          path, path.slice(0, path.lastIndexOf("/")), JSON.stringify(data), this.tick());
      }
      for (const [path, { when, set }] of Object.entries(m.patch || {})) {
        const cur = this.read(path);
        if (!cur || !Object.entries(when || {}).every(([k, v]) => cur[k] === v)) continue;
        this.sql.exec(`UPDATE docs SET data = ?, updated = ? WHERE path = ?`, JSON.stringify({ ...cur, ...set }), this.tick(), path);
      }
      // A migration can also run code against the data (used to load a shopping trip).
      if (typeof m.run === "function") {
        const docs = this;
        // All or nothing: if anything goes wrong, nothing from this one is kept and the site still starts.
        try { this.ctx.storage.transactionSync(() => m.run({
          get: (path) => docs.read(path),
          set: (path, data) => { if (validPath(path)) docs.write(path, data); },
          del: (path) => { if (validPath(path) && docs.read(path)) docs.write(path, null); },
          list: (coll) => this.sql.exec(`SELECT path, data FROM docs WHERE coll = ? AND deleted = 0`, coll).toArray()
            .map((r) => ({ path: r.path, id: r.path.slice(coll.length + 1), data: JSON.parse(r.data) })),
        })); } catch (e) {
          console.error("migration failed", m.id, e);
          this.sql.exec(`INSERT INTO meta(k, v) VALUES (?, ?)`, "mig:" + m.id, "failed: " + String(e && e.message || e));
          continue;
        }
      }
      this.sql.exec(`INSERT INTO meta(k, v) VALUES (?, ?)`, "mig:" + m.id, new Date().toISOString());
    }
  }

  // A clock that never repeats or goes backwards, so "changed since" is exact.
  tick() {
    const row = this.sql.exec(`SELECT MAX(updated) AS m FROM docs`).one();
    return Math.max(Date.now(), (row.m || 0) + 1);
  }

  write(path, data) {
    const u = this.tick();
    if (data === null) {
      this.sql.exec(`UPDATE docs SET data = NULL, deleted = 1, updated = ? WHERE path = ?`, u, path);
    } else {
      this.sql.exec(
        `INSERT INTO docs(path, coll, data, updated, deleted) VALUES (?, ?, ?, ?, 0)
         ON CONFLICT(path) DO UPDATE SET data = excluded.data, updated = excluded.updated, deleted = 0`,
        path, path.slice(0, path.lastIndexOf("/")), JSON.stringify(data), u);
    }
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send("changed"); } catch {}
    }
    return u;
  }

  read(path) {
    const rows = this.sql.exec(`SELECT data FROM docs WHERE path = ? AND deleted = 0`, path).toArray();
    return rows.length ? JSON.parse(rows[0].data) : undefined;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (p === "/api/live") {
      if (request.headers.get("Upgrade") !== "websocket") return json({ error: "expected a websocket" }, 426);
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    if (p === "/api/ai/status" && request.method === "GET") {
      const last = this.sql.exec(`SELECT v FROM meta WHERE k = 'ai-last'`).toArray();
      return json({ enabled: !!this.apiKey(), limit: this.aiLimit(), used: this.aiUsed(), last: last.length ? JSON.parse(last[0].v) : null });
    }

    if (p === "/api/ai" && request.method === "POST") return this.ai(request);
    if (p === "/api/import" && request.method === "POST") return this.importPage(request, url);
    if (p === "/api/food" && request.method === "GET") return this.food(request, url);
    if (p === "/api/food/code" && request.method === "GET") return this.foodCode(request, url);

    if (p === "/api/sync" && request.method === "GET") {
      const since = Number(url.searchParams.get("since")) || 0;
      const LIMIT = 2000;
      const rows = this.sql.exec(
        `SELECT path, data, updated, deleted FROM docs WHERE updated > ? ORDER BY updated LIMIT ?`,
        since, LIMIT + 1).toArray();
      const more = rows.length > LIMIT;
      return json({
        more,
        docs: rows.slice(0, LIMIT).map((r) => ({ p: r.path, u: r.updated, d: r.deleted ? null : JSON.parse(r.data) })),
      });
    }

    if (p === "/api/export" && request.method === "GET") {
      const out = {};
      for (const r of this.sql.exec(`SELECT path, data FROM docs WHERE deleted = 0 ORDER BY path`)) {
        out[r.path] = JSON.parse(r.data);
      }
      return new Response(JSON.stringify(out, null, 1), {
        headers: {
          "content-type": "application/json",
          "content-disposition": `attachment; filename="our-kitchen-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        },
      });
    }

    if (p.startsWith("/api/doc/")) {
      const path = p.slice("/api/doc/".length).split("/").map(decodeURIComponent).join("/");
      if (!validPath(path)) return json({ error: "bad path" }, 400);
      if (request.method === "GET") {
        const d = this.read(path);
        return d === undefined ? json({ error: "not found" }, 404) : json({ data: d });
      }
      if (request.method === "DELETE") return json({ u: this.write(path, null) });
      if (request.method === "PUT" || request.method === "PATCH") {
        const text = await request.text();
        if (text.length > MAX_BODY) return json({ error: "too large" }, 413);
        let body;
        try { body = JSON.parse(text); } catch { return json({ error: "bad json" }, 400); }
        if (!isObj(body?.data)) return json({ error: "data must be an object" }, 400);
        if (request.method === "PUT") return json({ u: this.write(path, body.data) });
        const cur = this.read(path);
        if (cur === undefined) return json({ error: "not found" }, 404);
        return json({ u: this.write(path, merge(cur, body.data)) });
      }
      return json({ error: "method not allowed" }, 405);
    }

    return json({ error: "not found" }, 404);
  }

  // ---- Claude, through the household's own API key ----
  // The key is a Worker secret (claude_api or ANTHROPIC_API_KEY) and never reaches the page.
  // AI_DAILY_LIMIT caps requests per day, since the site has no sign-in.
  apiKey() { return this.env.ANTHROPIC_API_KEY || this.env.claude_api || this.env.CLAUDE_API; }
  aiLimit() { return Number(this.env.AI_DAILY_LIMIT) || 150; }
  aiUsed() {
    const r = this.sql.exec(`SELECT v FROM meta WHERE k = ?`, "ai:" + new Date().toISOString().slice(0, 10)).toArray();
    return r.length ? Number(r[0].v) : 0;
  }
  async ai(request) {
    const key = this.apiKey();
    if (!key) return json({ error: "no_key" }, 501);
    const used = this.aiUsed();
    if (used >= this.aiLimit()) return json({ error: "daily_limit" }, 429);
    this.sql.exec(`INSERT INTO meta(k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
      "ai:" + new Date().toISOString().slice(0, 10), String(used + 1));
    let body;
    try { body = await request.json(); } catch { return json({ error: "bad json" }, 400); }
    const prompt = typeof body?.prompt === "string" ? body.prompt : "";
    if (!prompt || prompt.length > 80000) return json({ error: "bad prompt" }, 400);
    // Photos (labels, lists, receipts) arrive as base64 JPEG/PNG, already shrunk by the page.
    const images = Array.isArray(body.images) ? body.images.slice(0, 3) : [];
    for (const im of images) {
      if (!/^image\/(jpeg|png|webp|gif)$/.test(im?.type || "") || typeof im.data !== "string" || im.data.length > 6000000) {
        return json({ error: "bad_image" }, 400);
      }
    }
    const content = images.length
      ? [...images.map((im) => ({ type: "image", source: { type: "base64", media_type: im.type, data: im.data } })), { type: "text", text: prompt }]
      : prompt;
    const quick = body.tier === "quick";
    const MODELS = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5", opus: "claude-opus-5-5" };
    const model = MODELS[body.model] || (quick ? MODELS.haiku : MODELS.sonnet);
    const note = (o) => this.sql.exec(`INSERT INTO meta(k, v) VALUES ('ai-last', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
      JSON.stringify({ at: new Date().toISOString(), model, ...o }));
    let r;
    try {
      r = await fetch((this.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com") + "/v1/messages", {
        method: "POST",
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({
          model,
          // Only what Claude actually writes is billed, so these are ceilings, not costs.
          max_tokens: quick ? 4000 : body.tier === "long" ? 16000 : 8000,
          messages: [{ role: "user", content }],
        }),
      });
    } catch {
      note({ ok: false, error: "could not reach Anthropic" });
      return json({ error: "upstream" }, 502);
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const t = j?.error?.type || "upstream";
      note({ ok: false, status: r.status, error: t, message: String(j?.error?.message || "").slice(0, 200) });
      return json({ error: t === "rate_limit_error" ? "rate_limited" : t === "authentication_error" ? "bad_key" : t === "invalid_request_error" && /credit/i.test(j?.error?.message || "") ? "no_credit" : "upstream" }, r.status === 429 ? 429 : 502);
    }
    const text = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
    const usage = { in: j.usage?.input_tokens || 0, out: j.usage?.output_tokens || 0 };
    note({ ok: true, ...usage });
    return json({ text, truncated: j.stop_reason === "max_tokens", model: j.model || model, usage });
  }

  // ---- Recipe import: fetch a page for the household and return just the recipe in it ----
  // Same-origin only, a daily cap (IMPORT_DAILY_LIMIT, default 80), public web addresses only.
  async importPage(request, url) {
    const sfs = request.headers.get("sec-fetch-site");
    if (sfs && sfs !== "same-origin") return json({ error: "forbidden" }, 403);
    const day = "imp:" + new Date().toISOString().slice(0, 10);
    const row = this.sql.exec(`SELECT v FROM meta WHERE k = ?`, day).toArray();
    const used = row.length ? Number(row[0].v) : 0;
    if (used >= (Number(this.env.IMPORT_DAILY_LIMIT) || 80)) return json({ error: "daily_limit" }, 429);
    let body;
    try { body = await request.json(); } catch { return json({ error: "bad json" }, 400); }
    const allowLocal = this.env.IMPORT_ALLOW_LOCAL === "1";
    const t = checkTarget(body?.url, url.hostname, allowLocal);
    if (t.error) return json(t, 400);
    this.sql.exec(`INSERT INTO meta(k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, day, String(used + 1));
    const out = await fetchPage(t.url, url.hostname, allowLocal);
    return json(out, out.error ? 502 : 200);
  }

  // Food database search for the tracker. Same-origin only, cached for two weeks,
  // and capped at FOOD_DAILY_LIMIT searches a day (default 400) that actually go out.
  async food(request, url) {
    const sfs = request.headers.get("sec-fetch-site");
    if (sfs && sfs !== "same-origin") return json({ error: "forbidden" }, 403);
    const q = String(url.searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (q.length < 2) return json({ items: [] });
    const k = q.toLowerCase();
    this.sql.exec(`CREATE TABLE IF NOT EXISTS food_cache(q TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)`);
    const hit = this.sql.exec(`SELECT data, at FROM food_cache WHERE q = ?`, k).toArray();
    if (hit.length && Date.now() - hit[0].at < 14 * 864e5) return json({ ...JSON.parse(hit[0].data), cached: true });
    const day = "food:" + new Date().toISOString().slice(0, 10);
    const row = this.sql.exec(`SELECT v FROM meta WHERE k = ?`, day).toArray();
    const used = row.length ? Number(row[0].v) : 0;
    if (used >= (Number(this.env.FOOD_DAILY_LIMIT) || 400)) return json({ error: "daily_limit", items: [] }, 429);
    this.sql.exec(`INSERT INTO meta(k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, day, String(used + 1));
    const out = await searchFood(q, this.env);
    if (out.items.length) {
      this.sql.exec(`INSERT INTO food_cache(q, data, at) VALUES (?, ?, ?) ON CONFLICT(q) DO UPDATE SET data = excluded.data, at = excluded.at`, k, JSON.stringify(out), Date.now());
      if (Math.random() < 0.05) this.sql.exec(`DELETE FROM food_cache WHERE at < ?`, Date.now() - 30 * 864e5);
    }
    return json(out);
  }

  // A product by barcode, for the tracker's scanner. Same rules as food search; found products are kept for 60 days.
  async foodCode(request, url) {
    const sfs = request.headers.get("sec-fetch-site");
    if (sfs && sfs !== "same-origin") return json({ error: "forbidden" }, 403);
    const code = String(url.searchParams.get("c") || "").replace(/\D/g, "");
    if (code.length < 6 || code.length > 14) return json({ error: "bad_code" }, 400);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS food_cache(q TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)`);
    const k = "code:" + code;
    const hit = this.sql.exec(`SELECT data, at FROM food_cache WHERE q = ?`, k).toArray();
    if (hit.length && Date.now() - hit[0].at < 60 * 864e5) return json({ ...JSON.parse(hit[0].data), cached: true });
    const day = "food:" + new Date().toISOString().slice(0, 10);
    const row = this.sql.exec(`SELECT v FROM meta WHERE k = ?`, day).toArray();
    const used = row.length ? Number(row[0].v) : 0;
    if (used >= (Number(this.env.FOOD_DAILY_LIMIT) || 400)) return json({ error: "daily_limit", item: null }, 429);
    this.sql.exec(`INSERT INTO meta(k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, day, String(used + 1));
    const out = await foodByCode(code, this.env);
    if (out.item) this.sql.exec(`INSERT INTO food_cache(q, data, at) VALUES (?, ?, ?) ON CONFLICT(q) DO UPDATE SET data = excluded.data, at = excluded.at`, k, JSON.stringify(out), Date.now());
    return json({ ...out, code });
  }

  webSocketClose(ws, code) {
    try { ws.close(code, "bye"); } catch {}
  }
}
