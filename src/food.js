// Food lookups for the calorie tracker: USDA FoodData Central and Open Food Facts.
//
// USDA has whole foods ("Butter, salted", "Rice, white, cooked") and US branded products.
// It needs an API key: set the secret usda_api in Cloudflare (a free key from
// fdc.nal.usda.gov/api-key-signup). Without one we try the shared DEMO_KEY, which allows
// only a few searches an hour. Open Food Facts needs no key and covers packaged products.
//
// Every result comes back in one shape:
//   {id, src: "usda"|"off", name, brand, per: [kcal, protein, carbs, fat] per 100 g (or ml),
//    base: "g"|"ml", servings: [{l: "1 tbsp", q: 14.2}]}   (q is grams or ml)

const UA = "OurKitchen/1.0 (a home kitchen tracker for two people)";
const num = (v) => (v == null || v === "" || !isFinite(+v) ? null : +v);
const r1 = (v) => Math.round(v * 10) / 10;

// "BUTTER, SALTED" → "Butter, salted"; leaves mixed-case names alone.
function tidy(s) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  if (s && s === s.toUpperCase()) s = s.toLowerCase().replace(/^./, (c) => c.toUpperCase());
  return s.slice(0, 120);
}

// Open Food Facts can tag brands with a language code: "xx:Starbucks" (xx = any language), "en:fairlife".
function cleanBrand(b) {
  b = tidy(String(Array.isArray(b) ? b[0] : b || "").split(",")[0]).replace(/^[a-z]{2,3}:\s*/i, "").trim();
  if (b && b === b.toLowerCase()) b = b.replace(/(^|[\s-])(\p{L})/gu, (m, a, c) => a + c.toUpperCase());
  return b;
}
// "100.0g" → "100 g", "1 bottle (325ml)" → "1 bottle (325 ml)"
const tidyServing = (s) => tidy(s).replace(/(\d+)\.0+(?!\d)/g, "$1").replace(/(\d)\s*(g|ml|oz)\b/gi, "$1 $2");

function usdaNut(food) {
  const out = [null, null, null, null];
  for (const n of food.foodNutrients || []) {
    const id = +n.nutrientId, no = String(n.nutrientNumber || ""), v = num(n.value);
    if (v == null) continue;
    const unit = String(n.unitName || "").toUpperCase();
    if ((id === 1008 || no === "208") && unit !== "KJ") out[0] = v;
    else if ((id === 2047 || id === 2048 || no === "957" || no === "958") && out[0] == null && unit !== "KJ") out[0] = v;
    else if (id === 1003 || no === "203") out[1] = v;
    else if (id === 1005 || no === "205") out[2] = v;
    else if (id === 1004 || no === "204") out[3] = v;
  }
  return out[0] == null ? null : out.map((v) => r1(v || 0));
}

function usdaItem(f) {
  const per = usdaNut(f);
  if (!per) return null;
  const servings = [];
  const su = String(f.servingSizeUnit || "").toLowerCase();
  const base = /^(ml|mlt)$/.test(su) ? "ml" : "g";
  if (num(f.servingSize) > 0 && /^(g|grm|ml|mlt)$/.test(su)) {
    const hh = tidy(f.householdServingFullText || "");
    servings.push({ l: hh && !/^\d+(\.\d+)?\s*(g|ml)$/i.test(hh) ? hh : `${r1(+f.servingSize)} ${base}`, q: r1(+f.servingSize) });
  }
  for (const m of (f.foodMeasures || []).slice().sort((a, b) => (a.rank || 99) - (b.rank || 99))) {
    // "1 medium (7\" to 7-7/8\" long)" → "1 medium"
    const l = tidy(m.disseminationText || "").replace(/\s*\([^)]*["”][^)]*\)/g, "").replace(/\s*\([^)]{18,}\)/g, "").trim(), q = num(m.gramWeight);
    if (l && q > 0 && !/^quantity not specified$/i.test(l) && servings.length < 6) servings.push({ l, q: r1(q) });
  }
  return {
    id: "usda:" + f.fdcId,
    src: "usda",
    name: tidy(f.description),
    brand: tidy(f.brandName || f.brandOwner || ""),
    kind: f.dataType === "Branded" ? "branded" : "generic",
    per,
    base,
    servings,
  };
}

async function usda(q, key, types, size, env) {
  const r = await fetch(`${env.USDA_BASE || "https://api.nal.usda.gov"}/fdc/v1/foods/search?api_key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": UA },
    body: JSON.stringify({ query: q, dataType: types, pageSize: size }),
    signal: AbortSignal.timeout(8000),
  });
  if (r.status === 429) return { status: "limited", items: [] };
  if (r.status === 401 || r.status === 403) return { status: "bad_key", items: [] };
  if (!r.ok) return { status: "error", items: [] };
  const j = await r.json();
  return { status: "ok", items: (j.foods || []).map(usdaItem).filter(Boolean), raw: j.foods || [] };
}

function offItem(p) {
  const n = p.nutriments || {};
  const kcal = num(n["energy-kcal_100g"]) ?? (num(n["energy_100g"]) != null ? num(n["energy_100g"]) / 4.184 : null);
  if (kcal == null || !p.product_name) return null;
  const per = [kcal, num(n.proteins_100g) || 0, num(n.carbohydrates_100g) || 0, num(n.fat_100g) || 0].map(r1);
  const servings = [];
  const sq = num(p.serving_quantity);
  if (sq > 0) servings.push({ l: tidyServing(p.serving_size || `${sq} g`), q: r1(sq) });
  const brand = cleanBrand(p.brands);
  const base = /\bml\b/i.test(String(p.serving_size || "")) && /\bml\b/i.test(String(p.quantity || "")) ? "ml" : "g";
  return { id: "off:" + p.code, src: "off", name: tidy(p.product_name), brand, kind: "branded", per, base, servings };
}

async function openFoodFacts(q, size, env) {
  const fields = "code,product_name,brands,nutriments,serving_size,serving_quantity,quantity";
  const tries = env.OFF_BASE ? [`${env.OFF_BASE}/search?q=${encodeURIComponent(q)}&page_size=${size}&fields=${fields}`] : [
    `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=${size}&langs=en&fields=${fields}`,
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=${size}&fields=${fields}`,
  ];
  for (const u of tries) {
    try {
      const r = await fetch(u, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(7000) });
      if (r.status === 429) return { status: "limited", items: [] };
      if (!r.ok) continue;
      const j = await r.json();
      const list = Array.isArray(j.hits) ? j.hits : Array.isArray(j.products) ? j.products : [];
      return { status: "ok", items: list.map(offItem).filter(Boolean) };
    } catch {}
  }
  return { status: "error", items: [] };
}

export async function searchFood(q, env) {
  const key = env.usda_api || env.USDA_API_KEY || "";
  const out = { items: [], usda: "off", off: "off", usdaKey: !!key };
  const jobs = [
    usda(q, key || "DEMO_KEY", ["Foundation", "SR Legacy", "Survey (FNDDS)"], 6, env).catch(() => ({ status: "error", items: [] })),
    key ? usda(q, key, ["Branded"], 6, env).catch(() => ({ status: "error", items: [] })) : Promise.resolve({ status: "off", items: [] }),
    openFoodFacts(q, 6, env),
  ];
  const [gen, br, off] = await Promise.all(jobs);
  out.usda = gen.status === "ok" || br.status === "ok" ? "ok" : gen.status;
  out.off = off.status;
  // Whole foods first, then US brands, then Open Food Facts; drop near-duplicates.
  const seen = new Set();
  for (const it of [...gen.items, ...br.items, ...off.items]) {
    const k = (it.brand + "|" + it.name).toLowerCase().replace(/[^a-z0-9|]+/g, " ").trim();
    if (seen.has(k)) continue;
    seen.add(k);
    out.items.push(it);
  }
  out.items = out.items.slice(0, 14);
  return out;
}

// One product by its barcode (UPC/EAN). Open Food Facts first, then USDA's branded foods.
export async function foodByCode(code, env) {
  const fields = "code,product_name,brands,nutriments,serving_size,serving_quantity,quantity";
  const base = env.OFF_BASE || "https://world.openfoodfacts.org";
  const tries = [code];
  if (code.length === 12) tries.push("0" + code);
  if (code.length === 13 && code[0] === "0") tries.push(code.slice(1));
  for (const c of tries) {
    try {
      const r = await fetch(`${base}/api/v2/product/${c}?fields=${fields}`, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(7000) });
      if (!r.ok) continue;
      const j = await r.json();
      const it = j && (j.status === 1 || j.product) && j.product ? offItem({ ...j.product, code: j.product.code || c }) : null;
      if (it) return { item: it };
    } catch {}
  }
  const key = env.usda_api || env.USDA_API_KEY || "DEMO_KEY";
  try {
    // USDA keeps US products as 12-digit UPCs; a scanner may read the same code as 13 digits with a leading 0.
    const upc = code.length === 13 && code[0] === "0" ? code.slice(1) : code;
    const r = await usda(upc, key, ["Branded"], 10, env);
    const strip = (x) => String(x || "").replace(/^0+/, "");
    const hit = r.raw?.find((f) => strip(f.gtinUpc) === strip(code));
    const it = hit ? usdaItem(hit) : null;
    if (it) return { item: it };
    if (r.status === "limited") return { item: null, usda: "limited" };
  } catch {}
  return { item: null };
}
