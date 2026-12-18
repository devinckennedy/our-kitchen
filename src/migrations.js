// One-time data updates, applied in order the first time the site starts
// after a deploy. Each runs once ("mig:<id>" in the meta table).
// add:   documents to create, skipped if that path ever existed (so things you
//        deleted don't come back).
// patch: fields to change, applied only while the document still has the
//        values in "when" (so your own edits win).

const COMMON = "Added as a common item. Set its real level, or delete it if you don't keep it.";
const SEEN = "From your kitchen photos. Fix the name or count if it's off.";
const sup = (n, lv, p, s, extra = {}) =>
  ({ n, c: "supplies", l: "drawer", t: "level", lv, p, s, rs: "remind", est: true, note: COMMON, used: 0, ...extra });
const tool = (n, l, extra = {}) =>
  ({ n, c: "tools", l, t: "count", q: 1, u: "each", min: 0, p: 0, s: "Other", rs: "remind", est: true, note: SEEN, used: 0, ...extra });

// ---- 2026-12-17 shopping: WinCo (all ours) and Costco (our lines only), from the receipts and photos ----
const DAY = "2026-12-17";
const r2 = (n) => Math.round(n * 100) / 100;
const nk = (s) => String(s || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim()
  .split(" ").map((w) => (w.length > 3 ? w.replace(/(es|s)$/, "") : w)).join(" ");
const lvl = (n, c, l, extra = {}) => ({ n, c, l, t: "level", lv: 3, used: 0, ...extra });
const cnt = (n, c, l, q, u, extra = {}) => ({ n, c, l, t: "count", q, u, min: 0, used: 0, ...extra });

const WINCO = [
  { text: "B/FOOD MAYO", id: "mayo", match: ["mayo", "mayonnaise"], q: 1, paid: 6.52, fill: { br: "Best Foods" }, add: lvl("Mayo", "sauce", "fridge", { br: "Best Foods", s: "WinCo" }) },
  { text: "G/COOK DISPENSR (6 @ 0.97)", id: "good-cook-dispensers", q: 6, paid: 5.82, add: cnt("Dispensers", "tools", "cabinet", 6, "each", { br: "Good Cook", s: "WinCo", rs: "remind", note: "From the WinCo receipt (G/COOK DISPENSR, 6 at $0.97). Fix the name if they're something else." }) },
  { text: "IMPERIAL SPREAD", id: "imperial-spread", match: ["margarine", "margarine spread", "imperial spread"], q: 1, paid: 3.72, add: lvl("Margarine spread", "dairy", "fridge", { br: "Imperial", s: "WinCo" }) },
  { text: "WINCO GRK YOG", id: "greek-yogurt", match: ["greek yogurt"], q: 1, paid: 3.28, note: "WinCo brand" },
  { text: "B/C CAKE MIX", id: "cake-mix", match: ["cake mix"], q: 1, paid: 1.38, add: cnt("Cake mix", "baking", "pantry", 1, "box", { br: "Betty Crocker", s: "WinCo" }) },
  { text: "WINCO TOMATO SC (4 @ 0.95)", id: "tomato-sauce", match: ["tomato sauce"], q: 4, paid: 3.80, add: cnt("Tomato sauce", "beans", "pantry", 4, "can", { br: "WinCo", sz: "15 oz", s: "WinCo" }) },
  { text: "R/RITA BEANS (2 @ 1.58)", id: "refried-beans", match: ["refried beans"], q: 2, paid: 3.16 },
  { text: "B/BUNNY ICE CREAM", id: "ice-cream", match: ["ice cream"], q: 1, paid: 3.87, add: lvl("Ice cream", "snack", "freezer", { br: "Blue Bunny", s: "WinCo" }) },
  { text: "G/MEDAL FLOUR", id: "self-rising-flour", match: ["self rising flour", "self-rising flour"], q: 1, paid: 4.97, add: lvl("Self-rising flour", "baking", "pantry", { br: "Gold Medal", sz: "5 lb", s: "WinCo" }) },
  { text: "WINCO SHRED CHS", id: "mexican-cheese", match: ["mexican cheese blend"], q: 1, paid: 6.88, fill: { br: "WinCo", sz: "32 oz" } },
  { text: "LETT,ICEBERG", id: "iceberg", match: ["iceberg lettuce"], q: 1, paid: 1.98, lot: {} },
  { text: "ONIONS,YLW 3#", id: "onions", match: ["onions", "yellow onions"], q: 1, paid: 1.84, fill: { sz: "3 lb bag" } },
  { text: "D/PANCHO WRAP", id: "tortillas", match: ["carb-control tortillas"], q: 1, paid: 4.48 },
  { text: "FLOUR,WHOLE WHEAT 1.63 lb @ 0.48/lb", id: "whole-wheat-flour", match: ["whole wheat flour"], q: 1, paid: 0.78, note: "1.63 lb from the bulk bins", add: lvl("Whole wheat flour", "baking", "pantry", { sz: "about 1.6 lb, bulk", s: "WinCo" }) },
  { text: "REFILLABLE LIGHTE", id: "lighter", match: ["lighter", "refillable lighter"], q: 1, paid: 2.22, add: cnt("Refillable lighter", "tools", "drawer", 1, "each", { s: "WinCo", rs: "remind" }) },
  { text: "WINCO PRCHMNT PAPE", id: "parchment", match: ["parchment paper"], q: 1, paid: 2.38, fill: { br: "WinCo" } },
  { text: "WINCO MARSHMALLOW", id: "marshmallows", match: ["marshmallows"], q: 1, paid: 1.58, add: lvl("Marshmallows", "baking", "pantry", { br: "WinCo", s: "WinCo" }) },
  { text: "FLOUR,UNBLEACHED ENR 3.46 lb @ 0.58/lb", id: "ap-flour", match: ["all-purpose flour"], q: 1, paid: 2.01, note: "3.46 lb from the bulk bins" },
  { text: "WINCO BREAD", id: "bread", match: ["bread"], q: 1, paid: 1.48, fill: { br: "WinCo", sz: "20 oz, round top white" } },
  { x: true, n: "Medicine (2 items)", q: 2, paid: 7.31 },
  { x: true, n: "Personal care", q: 1, paid: 8.21 },
  { text: "CENTO TOMTO PST (2 @ 2.35)", id: "tomato-paste", match: ["tomato paste"], q: 2, paid: 4.70, add: cnt("Tomato paste (tube)", "sauce", "pantry", 2, "tube", { br: "Cento", sz: "4.56 oz, double concentrated", s: "WinCo" }) },
  { text: "WINCO T/TISS", id: "toilet-paper", match: ["toilet paper"], q: 1, paid: 4.98, add: lvl("Toilet paper", "supplies", "house", { br: "WinCo", s: "WinCo" }) },
  { text: "ALANI ENERGY (2 @ 2.28)", id: "energy-drinks", match: ["energy drinks"], q: 2, paid: 4.56, add: cnt("Energy drinks", "drink", "fridge", 2, "can", { br: "Alani Nu", s: "WinCo" }) },
  { text: "ONIONS,GREEN (2 @ 0.98)", id: "green-onions", match: ["green onions", "scallions"], q: 2, paid: 1.96, lot: {}, add: cnt("Green onions", "produce", "fridge", 2, "bunch", { fd: 5, s: "WinCo" }) },
  { text: "DR PEPPER (2 @ 6.68)", id: "dr-pepper", match: ["dr pepper"], q: 2, paid: 13.36, note: "Zero Sugar Cream Soda 12-packs", fill: { sz: "12-pack" } },
];
const COSTCO = [
  { text: "KS EGG WHITE", id: "egg-whites", match: ["liquid egg whites", "egg whites"], q: 6, paid: 10.99, recount: { t: "count", q: 6, u: "carton", min: 1, lv: null }, set: { br: "Kirkland", sz: "16 oz carton", s: "Costco" }, note: "6 cartons" },
  { x: true, n: "Throw blanket", q: 1, paid: 21.99 },
  { text: "TIDE AP +OXI", id: "laundry-detergent", match: ["laundry detergent"], q: 1, paid: 15.99, add: lvl("Laundry detergent", "clean", "house", { br: "Tide", s: "Costco" }) },
  { text: "KS LBC", id: "breaded-chicken-chunks", match: ["breaded chicken chunks"], q: 1, paid: 14.99, add: lvl("Breaded chicken chunks", "protein", "freezer", { br: "Kirkland", sz: "lightly breaded, fully cooked", s: "Costco" }) },
  { text: "ROMA TOMATO", id: "roma-tomatoes", match: ["roma tomatoes"], q: 1, paid: 7.49, lot: {}, add: lvl("Roma tomatoes", "produce", "counter", { sz: "3 lb", fd: 7, s: "Costco" }) },
  { text: "ROSEMARY PRM", id: "rosemary-parmesan-bread", match: ["rosemary parmesan bread"], q: 1, paid: 7.99, add: lvl("Rosemary parmesan bread", "grains", "counter", { s: "Costco", note: "From the Costco receipt (ROSEMARY PRM). Fix the name if it's something else." }) },
  { text: "GND CHKN", id: "ground-chicken", match: ["ground chicken"], q: 4, paid: 25.99, lot: { ub: "2026-12-24" }, add: cnt("Ground chicken", "protein", "fridge", 4, "pack", { br: "Fulton Valley Farms", sz: "2 lb, 93% lean", s: "Costco", note: "Package says use or freeze by Dec 24." }) },
  { text: "BEEF BROTH", id: "beef-broth", match: ["beef broth", "beef bone broth"], q: 6, paid: 21.99, note: "count assumed", add: cnt("Beef broth", "soup", "pantry", 6, "carton", { br: "Kirkland", sz: "32 oz", s: "Costco", note: "From the Costco receipt. I assumed a 6-pack of 32 oz cartons; fix the count if not." }) },
  { text: "ZIPLOC GAL", id: "ziploc-gallon", match: ["gallon storage bags"], q: 1, paid: 14.99 },
  { text: "CHUNK LTTUNA", id: "tuna", match: ["chunk light tuna in water"], q: 12, paid: 17.59 },
  { text: "BTB CHICKEN", id: "btb-chicken", match: ["better than bouillon, chicken"], q: 1, paid: 9.69, fill: { sz: "21 oz, organic reduced sodium" } },
  { text: "CASCADE GEL", id: "cascade", match: ["cascade dishwasher pods"], q: 1, paid: 12.49, note: "gel this time" },
  { text: "ORG BELLAS", id: "baby-bella-mushrooms", match: ["baby bella mushrooms", "mushrooms"], q: 1, paid: 5.99, lot: {}, add: lvl("Baby bella mushrooms", "produce", "fridge", { br: "Champs organic", sz: "24 oz", fd: 5, s: "Costco" }) },
  { text: "PORKSHOULDER (separate receipt)", id: "pork-shoulder", match: ["pork shoulder"], q: 15.98, paid: 39.79, lot: {}, add: cnt("Pork shoulder", "protein", "fridge", 15.98, "lb", { br: "Swift", sz: "2 boneless roasts, saddle pack", s: "Costco", note: "Sell-by Dec 22 on the pack." }) },
];

function loadTrip(db, specs, store) {
  const all = db.list("items"), grocery = db.list("grocery"), out = [];
  for (const L of specs) {
    if (L.x) { out.push({ n: L.n, q: L.q, price: L.paid, x: true }); continue; }
    let path = "items/" + L.id, it = db.get(path);
    if (!it && L.match) {
      const want = L.match.map(nk);
      const hit = all.find((x) => want.includes(nk(x.data.n)) || want.includes(nk(String(x.data.n).split(",")[0])));
      if (hit) { path = hit.path; it = hit.data; }
    }
    const q = L.q, unit = r2(L.paid / q);
    const lot = (doc) => {
      const l = { st: L.lot.st || (doc.l === "freezer" ? "frozen" : "fresh"), d: DAY };
      if (doc.t !== "level") l.q = q;
      if (L.lot.ub) l.ub = L.lot.ub;
      return l;
    };
    if (!it) {
      if (!L.add) continue;
      it = { ...L.add, p: unit };
      if (L.lot) it.lots = [lot(it)];
    } else {
      const f = { ig: false, p: unit };
      if (L.recount) Object.assign(f, L.recount);
      else if (it.t === "level") f.lv = 3;
      else f.q = r2((+it.q || 0) + q);
      for (const [k, v] of Object.entries(L.fill || {})) if (it[k] == null || it[k] === "") f[k] = v;
      Object.assign(f, L.set || {});
      if (it.est) f.est = false;
      if (typeof it.note === "string" && it.note.startsWith("Added as a common item")) f.note = null;
      if (it.fl) f.fl = false;
      const next = { ...it, ...f };
      if (L.lot) {
        if (next.t === "level") f.lots = [lot(next)];
        else {
          const prevQ = +it.q || 0, had = Array.isArray(it.lots) ? it.lots : prevQ > 0 ? [{ q: prevQ, st: it.l === "freezer" ? "frozen" : "fresh" }] : [];
          f.lots = [...had, lot(next)];
        }
      }
      it = { ...it, ...f };
      for (const k of Object.keys(it)) if (it[k] === null) delete it[k];
    }
    db.set(path, it);
    const id = path.slice(6);
    for (const g of grocery) {
      if (g.data.done) continue;
      if (g.id === id || g.data.itemId === id || (!g.data.itemId && nk(g.data.n) === nk(it.n))) db.del(g.path);
    }
    const line = { n: it.n, itemId: id, q, price: L.paid, unit, text: L.text };
    if (L.note) line.note = L.note;
    out.push(line);
  }
  return out;
}

export default [
  {
    id: "2026-12-17-tools-and-disposables",
    add: {
      "items/ziploc-gallon": sup("Gallon storage bags", 2, 12.99, "Costco", { br: "Ziploc", rs: "auto" }),
      "items/ziploc-quart": sup("Quart storage bags", 2, 4.48, "WinCo", { br: "Ziploc" }),
      "items/ziploc-sandwich": sup("Sandwich bags", 2, 3.98, "WinCo", { br: "Ziploc" }),
      "items/freezer-bags": sup("Gallon freezer bags", 2, 5.48, "WinCo", { br: "Ziploc" }),
      "items/paper-towels": sup("Paper towels", 2, 22.99, "Costco", { br: "Kirkland", l: "top", rs: "auto" }),
      "items/foil": sup("Aluminum foil", 2, 14.99, "Costco", { br: "Kirkland" }),
      "items/plastic-wrap": sup("Plastic wrap", 2, 3.98, "WinCo"),
      "items/parchment": sup("Parchment paper", 2, 4.48, "WinCo"),
      "items/molcajete": tool("Molcajete (mortar and pestle)", "cabinet"),
      "items/glass-bowls": tool("Glass mixing bowls (nesting set)", "cabinet", { u: "set" }),
      "items/steel-bowl": tool("Stainless mixing bowl", "cabinet"),
      "items/measuring-cup": tool("Glass measuring cup", "cabinet", { br: "Pyrex" }),
      "items/large-pot": tool("Large brown pot", "cabinet"),
      "items/cast-iron": tool("Cast iron pan", "cabinet"),
      "items/toaster": tool("Toaster (4-slice)", "counter"),
      "items/utensils": tool("Spatulas and cooking utensils", "counter", { u: "set" }),
    },
    patch: {
      "items/napkins": { when: { c: "clean" }, set: { c: "supplies" } },
      "items/hefty-bags": { when: { c: "clean" }, set: { c: "supplies" } },
    },
  },
{
    id: "2026-12-17-winco-costco-shopping",
    run(db) {
      const now = Date.now();
      const w = loadTrip(db, WINCO, "WinCo");
      db.set("trips/2026-12-17-winco", {
        date: DAY, store: "WinCo", lines: w, spent: r2(w.reduce((a, l) => a + (l.price || 0), 0)), tax: 3.90, total: 111.13, src: "receipt", at: now,
      });
      const c = loadTrip(db, COSTCO, "Costco");
      db.set("trips/2026-12-17-costco", {
        date: DAY, store: "Costco", lines: c, spent: r2(c.reduce((a, l) => a + (l.price || 0), 0)), tax: 6.28, total: 234.24, src: "receipt", at: now + 1,
        note: "Shared receipt: only our lines are here (the hand-checked lines were family's). The pork shoulder was rung up separately. Total is our share with tax.",
      });
    },
  },
  {
    // You'd already ticked most of these in the cart. Clear those (they're stocked now), file the
    // Cascade under your "Dishwasher detergent", and fold list-only placeholders into what was bought.
    id: "2026-12-17-shopping-cleanup",
    run(db) {
      const trips = ["trips/2026-12-17-winco", "trips/2026-12-17-costco"].map((p) => db.get(p)).filter(Boolean);
      const bought = new Set(trips.flatMap((t) => t.lines.map((l) => l.itemId).filter(Boolean)));
      const costco = db.get("trips/2026-12-17-costco");
      // Cascade: restock the dishwasher detergent you already track.
      const dd = db.get("items/dishwasher-detergent");
      if (costco && !costco.lines.some((l) => /CASCADE/.test(l.text || ""))) {
        const line = { n: dd ? dd.n : "Cascade dishwasher gel", q: 1, price: 12.49, unit: 12.49, text: "CASCADE GEL", note: "Cascade gel" };
        if (dd) {
          const next = { ...dd, lv: dd.t === "level" ? 3 : dd.lv, q: dd.t === "level" ? dd.q : (+dd.q || 0) + 1, p: 12.49, ig: false, br: dd.br || "Cascade", s: dd.s === "WinCo" && !dd.br ? "Costco" : dd.s };
          delete next.fl;
          for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
          db.set("items/dishwasher-detergent", next);
          line.itemId = "dishwasher-detergent"; bought.add("dishwasher-detergent");
        }
        costco.lines.splice(Math.max(0, costco.lines.length - 2), 0, line);
        costco.spent = r2(costco.lines.reduce((a, l) => a + (l.price || 0), 0));
        db.set("trips/2026-12-17-costco", costco);
      }
      // Placeholders that only existed because they were on the list, now bought under another name.
      for (const [ph, real] of [["ziplock", "ziploc-gallon"], ["canned-tomato-sauce", "tomato-sauce"]]) {
        const it = db.get("items/" + ph);
        if (it && it.nd && it.fl && (it.t === "level" ? !it.lv : !(+it.q > 0)) && db.get("items/" + real)) { db.del("items/" + ph); bought.add(ph); }
      }
      // Ticked in the cart and now stocked: take them off the list so they aren't put away twice.
      for (const g of db.list("grocery")) {
        const id = g.data.itemId || g.id;
        if (g.data.done && bought.has(id)) db.del(g.path);
        if (!db.get("items/" + id) && bought.has(id)) db.del(g.path);
      }
      // Your own pork and ground chicken entries: note where they came from.
      const pork = db.get("items/pork-shoulder");
      if (pork) db.set("items/pork-shoulder", { ...pork, br: pork.br || "Swift", s: pork.s === "WinCo" ? "Costco" : pork.s });
      const gc = db.get("items/ground-chicken");
      if (gc) db.set("items/ground-chicken", { ...gc, br: gc.br || "Fulton Valley Farms" });
    },
  },
  {
    // Size should be just the size; descriptions go in the note. And the tuna was a 12-pack, not 8.
    id: "2026-12-17-sizes-and-tuna",
    run(db) {
      const fix = [
        ["breaded-chicken-chunks", "lightly breaded, fully cooked", "4 lb bag", "Lightly breaded, fully cooked."],
        ["btb-chicken", "21 oz, organic reduced sodium", "21 oz", "Organic, reduced-sodium roasted chicken base."],
        ["tomato-paste", "4.56 oz, double concentrated", "4.56 oz", "Double concentrated."],
        ["whole-wheat-flour", "about 1.6 lb, bulk", "1.63 lb", "From the bulk bins."],
        ["bread", "20 oz, round top white", "20 oz", "Round top white."],
      ];
      for (const [id, was, sz, note] of fix) {
        const it = db.get("items/" + id);
        if (it && it.sz === was) db.set("items/" + id, { ...it, sz, note: it.note ? it.note : note });
      }
      const tuna = db.get("items/tuna");
      if (tuna && +tuna.q === 12) db.set("items/tuna", { ...tuna, q: 16, p: tuna.p === 2.2 ? 1.47 : tuna.p });
      const t = db.get("trips/2026-12-17-costco");
      if (t) {
        const l = t.lines.find((x) => x.itemId === "tuna" && x.q === 8);
        if (l) { l.q = 12; l.unit = 1.47; delete l.note; db.set("trips/2026-12-17-costco", t); }
      }
    },
  },
  {
    // Package sizes on the Dec 17 lines, so prices compare per ounce across stores.
    id: "2026-12-17-trip-sizes",
    run(db) {
      const SZ = {
        "tomato-sauce": "15 oz", "self-rising-flour": "5 lb", "mexican-cheese": "32 oz", "whole-wheat-flour": "1.63 lb",
        "ap-flour": "3.46 lb", bread: "20 oz", "tomato-paste": "4.56 oz", "dr-pepper": "12 x 12 fl oz", tortillas: "13.1 oz",
        onions: "3 lb", "egg-whites": "16 oz", "roma-tomatoes": "3 lb", "ground-chicken": "2 lb", "beef-broth": "32 fl oz",
        "btb-chicken": "21 oz", "breaded-chicken-chunks": "4 lb", "baby-bella-mushrooms": "24 oz",
      };
      for (const path of ["trips/2026-12-17-winco", "trips/2026-12-17-costco"]) {
        const t = db.get(path); if (!t) continue;
        for (const l of t.lines) {
          if (l.itemId === "pork-shoulder" && !l.u) l.u = "lb";
          else if (SZ[l.itemId] && !l.sz) l.sz = SZ[l.itemId];
        }
        db.set(path, t);
      }
    },
  },
];
