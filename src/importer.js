// Recipe import: fetch a recipe page for the household and pull out just the recipe.
// Most recipe sites publish schema.org Recipe data (JSON-LD); when a page doesn't, we send back
// the page's readable text so Claude can find the recipe in it. Raw HTML never goes back to the page.

const MAX_BYTES = 3_000_000;
const MAX_TEXT = 16000;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

// Only ordinary public web addresses: no IP addresses, local names or unusual ports.
export function checkTarget(raw, ownHost, allowLocal = false) {
  let u;
  try { u = new URL(String(raw || "").trim()); } catch { return { error: "bad_url" }; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { error: "bad_url" };
  if (u.username || u.password) return { error: "bad_url" };
  if (u.port && u.port !== "80" && u.port !== "443" && !allowLocal) return { error: "blocked_host" };
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (allowLocal && (h === "127.0.0.1" || h === "localhost")) { u.hash = ""; return { url: u }; } // local testing only
  if (!h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return { error: "blocked_host" };
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|home\.arpa)$/.test(h)) return { error: "blocked_host" };
  if (ownHost && h === ownHost.toLowerCase()) return { error: "blocked_host" };
  u.hash = "";
  return { url: u };
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾", frac13: "⅓", frac23: "⅔",
  frac18: "⅛", deg: "°", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", times: "×", eacute: "é", egrave: "è",
  ntilde: "ñ", uuml: "ü", ouml: "ö", auml: "ä", ccedil: "ç", reg: "®", trade: "™", copy: "©", bull: "•", middot: "·" };
export function decode(s) {
  return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return m; } }
    return ENT[e.toLowerCase()] ?? m;
  });
}
const clean = (s, max = 2000) => decode(String(s ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, max);

function isRecipe(n) {
  const t = n && n["@type"];
  return Array.isArray(t) ? t.some((x) => String(x).toLowerCase() === "recipe") : String(t || "").toLowerCase() === "recipe";
}
function findRecipe(n, depth = 0) {
  if (!n || typeof n !== "object" || depth > 6) return null;
  if (Array.isArray(n)) { for (const x of n) { const r = findRecipe(x, depth + 1); if (r) return r; } return null; }
  if (isRecipe(n)) return n;
  for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "about"]) { const r = findRecipe(n[k], depth + 1); if (r) return r; }
  return null;
}
function steps(x, out = [], depth = 0) {
  if (!x || depth > 5 || out.length > 80) return out;
  if (typeof x === "string") { for (const line of decode(x).split(/\n+|(?<=\.)\s{2,}/)) { const t = clean(line, 1200); if (t) out.push(t); } return out; }
  if (Array.isArray(x)) { for (const y of x) steps(y, out, depth + 1); return out; }
  if (typeof x === "object") {
    const type = String(x["@type"] || "");
    if (/HowToSection/i.test(type)) { if (x.name) out.push("== " + clean(x.name, 200) + " =="); steps(x.itemListElement || x.steps, out, depth + 1); return out; }
    const t = clean(x.text || x.name || x.description || "", 1200);
    if (t) out.push(t);
    else if (x.itemListElement) steps(x.itemListElement, out, depth + 1);
  }
  return out;
}
const str = (v, max) => (v == null ? undefined : clean(Array.isArray(v) ? v.join(", ") : typeof v === "object" ? v.name || v["@value"] || "" : v, max) || undefined);

export function pruneRecipe(r) {
  const n = r.nutrition && typeof r.nutrition === "object" ? r.nutrition : null;
  const o = {
    name: str(r.name, 200),
    description: str(r.description, 600),
    yield: str(r.recipeYield, 80),
    prepTime: str(r.prepTime, 40), cookTime: str(r.cookTime, 40), totalTime: str(r.totalTime, 40),
    ingredients: (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : []).map((x) => clean(x, 300)).filter(Boolean).slice(0, 80),
    steps: steps(r.recipeInstructions).slice(0, 60),
    nutrition: n ? Object.fromEntries(["servingSize", "calories", "proteinContent", "carbohydrateContent", "fatContent"].map((k) => [k, str(n[k], 60)]).filter(([, v]) => v)) : undefined,
  };
  return o.ingredients.length ? o : null;
}

// Readable text of a page, without scripts, menus and footers; centered on the recipe when it's long.
export function pageText(html) {
  let t = String(html || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|template|nav|header|footer|aside|form|button|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|section|article|table|dt|dd|figcaption|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  t = decode(t).replace(/[ \t\f\r]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (t.length <= MAX_TEXT) return t;
  const i = t.search(/\bingredients\b/i);
  const start = i > 3000 ? i - 3000 : 0;
  return t.slice(start, start + MAX_TEXT);
}

export function extract(html, finalUrl) {
  const head = String(html || "").slice(0, 400000);
  const meta = (p) => { const m = head.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']*)["']`, "i")) || head.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${p}["']`, "i")); return m ? clean(m[1], 200) : ""; };
  const title = meta("og:title") || clean((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "", 200);
  const site = meta("og:site_name") || new URL(finalUrl).hostname.replace(/^www\./, "");
  let recipe = null;
  for (const m of String(html || "").matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    let j;
    try { j = JSON.parse(m[1].trim()); } catch { try { j = JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, " ")); } catch { continue; } }
    const r = findRecipe(j);
    if (r) { recipe = pruneRecipe(r); if (recipe) break; }
  }
  return { title, site, recipe, text: recipe ? "" : pageText(html) };
}

// Fetch with our own redirect handling, so every hop goes through checkTarget.
export async function fetchPage(target, ownHost, allowLocal = false) {
  let url = target, res;
  for (let hop = 0; hop < 6; hop++) {
    try {
      res = await fetch(url.toString(), {
        redirect: "manual",
        headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "accept-language": "en-US,en;q=0.9" },
        signal: AbortSignal.timeout(12000),
      });
    } catch (e) { return { error: e?.name === "TimeoutError" ? "timeout" : "fetch_failed" }; }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      const next = checkTarget(new URL(res.headers.get("location"), url).toString(), ownHost, allowLocal);
      if (next.error) return next;
      url = next.url;
      continue;
    }
    break;
  }
  if (!res || res.status >= 300) return { error: "fetch_failed", status: res?.status || 0 };
  const ct = res.headers.get("content-type") || "";
  if (ct && !/html|xml|text\/plain/i.test(ct)) return { error: "not_html" };
  const reader = res.body?.getReader();
  if (!reader) return { error: "fetch_failed" };
  const chunks = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { try { await reader.cancel(); } catch {} break; }
    chunks.push(value);
  }
  const buf = new Uint8Array(Math.min(size, MAX_BYTES)); let off = 0;
  for (const c of chunks) { buf.set(c.subarray(0, Math.min(c.byteLength, buf.length - off)), off); off += c.byteLength; if (off >= buf.length) break; }
  const html = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  return { url: url.toString(), ...extract(html, url.toString()) };
}
