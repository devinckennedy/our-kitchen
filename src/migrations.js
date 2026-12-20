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

  // Dec 18: our favorite recipes from Craft. Burritos keep their three versions. Skips any recipe already there.
  {
    id: "2026-12-18-craft-recipes",
    run(db) {
      for (const r of CRAFT_RECIPES) {
        const { id, ...doc } = r;
        if (db.get("recipes/" + id)) continue;
        db.set("recipes/" + id, doc);
      }
    },
  },

  // Dec 18: tortilla pizza macros. Our tortillas are the 45-calorie Don Pancho Carb Control wraps (37 g),
  // tomato sauce gets label nutrition, and the pizza lists what we actually use per pizza.
  {
    id: "2026-12-18-pizza-macros",
    run(db) {
      const t = db.get("items/tortillas");
      if (t) db.set("items/tortillas", { ...t, m: [45, 5, 16, 1.5], sv: "1 wrap (37 g)" });
      const s = db.get("items/tomato-sauce");
      if (s && !(Array.isArray(s.m) && s.m.length)) db.set("items/tomato-sauce", { ...s, m: [20, 1, 4, 0], sv: "¼ cup (61 g)" });
      const r = db.get("recipes/craft-tortilla-pizza");
      if (r) db.set("recipes/craft-tortilla-pizza", {
        ...r, ingredients: PIZZA_INGS, perServing: { kcal: 143, protein: 14, carbs: 21, fat: 6 },
        summary: "Crispy tortilla pizzas with part-skim mozzarella and turkey pepperoni. Amounts are for 2 pizzas.", updatedAt: Date.now(),
      });
    },
  },

  // Dec 19: the half onion and half can of refried beans were saved as cooked parts (the only way then).
  // They become saved parts of their own items, with fridge times; taco meat learns how much raw went in (1.75 lb → 1.25 lb).
  {
    id: "2026-12-19-saved-parts",
    run(db) {
      const plus = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
      for (const [cid, rid, w, days] of [["halved-onion", "onions", "½ onion", 7], ["opened-can-refried-beans", "refried-beans", "½ can", 4]]) {
        const c = db.get("items/" + cid), r = db.get("items/" + rid);
        if (!c || !r || !c.comp) continue;
        const d = (Array.isArray(c.lots) && c.lots[0] && c.lots[0].d) || c.comp.made || "2026-12-19";
        const open = [...(Array.isArray(r.open) ? r.open : []), { k: "m-" + cid.slice(0, 12), w, d, ub: plus(d, days) }];
        db.set("items/" + rid, { ...r, open });
        db.del("items/" + cid);
      }
      const t = db.get("items/taco-meat-chicken");
      if (t && t.comp && !t.comp.per) db.set("items/taco-meat-chicken", { ...t, comp: { ...t.comp, per: { "ground-chicken": 1.4 } } });
    },
  },

  // Dec 19: Devin's list of kitchen tools. Things already in the kitchen get the list's brand and count;
  // the rest are added. Tools get a kind so they group as equipment; twine and cheesecloth are supplies.
  {
    id: "2026-12-19-kitchen-tools",
    run(db) {
      const T = (id, n, kd, l, q, br, x) => ({ id, doc: { n, c: "tools", kd, l, t: "count", q: q || 1, u: "each", min: 0, rs: "remind", s: "Other", used: 0, ...(br ? { br } : {}), ...(x || {}) } });
      const add = [
        T("stand-mixer", "Stand mixer", "appliance", "counter", 1, "KitchenAid"),
        T("food-processor", "Food processor", "appliance", "cabinet", 1, "Cuisinart"),
        T("ninja-creami", "Ninja Creami", "appliance", "cabinet", 1, "Ninja"),
        T("convection-oven", "Convection oven", "appliance", "counter", 1, "KitchenAid"),
        T("pressure-cooker", "Pressure cooker", "appliance", "cabinet", 1, "Instant Pot"),
        T("immersion-blender", "Immersion blender", "appliance", "cabinet", 1, "KitchenAid"),
        T("espresso-machine", "Espresso machine", "appliance", "counter", 1, "De'Longhi", { care: { w: "Descale", ev: 60 } }),
        T("coffee-grinder", "Coffee grinder", "appliance", "counter", 1, "", { care: { w: "Clean the burrs", ev: 30 } }),
        T("vacuum-sealer", "Vacuum sealer", "appliance", "cabinet", 1),
        T("electric-kettle", "Electric kettle", "appliance", "counter", 1, "", { care: { w: "Descale", ev: 90 } }),
        T("saute-pan-12", "12\u2033 stainless sauté pan", "cookware", "cabinet", 2, "All-Clad"),
        T("saute-pan-10", "10\u2033 stainless sauté pan", "cookware", "cabinet", 2, "All-Clad"),
        T("deep-saute-pan", "Deep sauté pan", "cookware", "cabinet", 1, "All-Clad"),
        T("nonstick-pan-12", "12\u2033 nonstick pan", "cookware", "cabinet", 1, "All-Clad"),
        T("nonstick-pan-8", "8\u2033 nonstick pan", "cookware", "cabinet", 1, "All-Clad"),
        T("saucier", "Saucier pot", "cookware", "cabinet", 1, "All-Clad"),
        T("dutch-oven", "Dutch oven", "cookware", "cabinet", 2),
        T("wood-cutting-board", "Wooden cutting board", "prep", "cabinet", 2),
        T("poly-cutting-board", "Polycarbonate cutting board", "prep", "cabinet", 1),
        T("pie-dish", "Pie dish", "bakeware", "cabinet", 2),
        T("baking-dish", "Baking dish", "bakeware", "cabinet", 2),
        T("roasting-tray", "Roasting tray", "bakeware", "cabinet", 1),
        T("bread-pan", "Bread pan", "bakeware", "cabinet", 2),
        T("muffin-pan", "Muffin pan", "bakeware", "cabinet", 2),
        T("ring-molds", "Ring molds and circle cutters", "gadget", "cabinet", 1, "", { u: "set" }),
        T("mandoline", "Mandoline", "gadget", "cabinet", 1),
        T("microplane", "Microplane", "gadget", "drawer", 1),
        T("box-grater", "Box grater", "gadget", "cabinet", 1),
        T("thermometer", "Instant-read thermometer", "gadget", "drawer", 1),
        T("bench-scraper", "Bench scraper", "gadget", "drawer", 2),
        T("mesh-strainer", "Mesh strainer", "gadget", "cabinet", 5),
        T("chefs-knife", "Chef\u2019s knife", "knives", "drawer", 3, "", { care: { w: "Sharpen", ev: 90 } }),
        T("nakiri", "Nakiri", "knives", "drawer", 1),
        T("utility-knife", "Utility knife", "knives", "drawer", 1),
        T("bread-knife", "Bread knife", "knives", "drawer", 1),
        T("whetstone", "Whetstone", "care", "cabinet", 2),
        T("deli-containers", "Deli containers", "storage", "cabinet", 1, "", { u: "stack" }),
        { id: "twine", doc: { n: "Kitchen twine", c: "supplies", l: "drawer", t: "level", lv: 2, rs: "remind", s: "WinCo", used: 0 } },
        { id: "cheesecloth", doc: { n: "Cheesecloth", c: "supplies", l: "drawer", t: "level", lv: 0, rs: "remind", s: "WinCo", used: 0 } },
      ];
      const names = new Set(db.list("items").map(d => String(d.data && d.data.n || "").toLowerCase()));
      for (const { id, doc } of add) {
        if (db.get("items/" + id) || names.has(doc.n.toLowerCase())) continue;
        db.set("items/" + id, doc);
      }
      // Already in the kitchen: same thing, now with the list's details.
      const merge = {
        "toaster": { kd: "appliance" },
        "cast-iron": { kd: "cookware", br: "Lodge" },
        "molcajete": { kd: "gadget" },
        "glass-bowls": { kd: "prep" },
        "steel-bowl": { kd: "prep", n: "Metal mixing bowls", u: "set" },
        "measuring-cup": { kd: "prep" },
        "utensils": { kd: "gadget" },
        "lighter": { kd: "gadget" },
        "good-cook-dispensers": { kd: "storage" },
      };
      for (const [id, f] of Object.entries(merge)) {
        const d = db.get("items/" + id);
        if (!d || d.c !== "tools" || d.kd) continue;
        db.set("items/" + id, { ...d, ...f, ...(f.br && d.br ? { br: d.br } : {}) });
      }
    },
  },

  // Dec 19: the calorie tracker keeps a log for each of us. Names and the goals Devin gave.
  {
    id: "2026-12-19-tracker-people",
    run(db) {
      const p = db.get("meta/prefs") || { notes: "" };
      if (Array.isArray(p.people) && p.people.length) return;
      db.set("meta/prefs", { ...p, people: [
        { k: "devin", n: "Devin", goal: { kcal: 1800, protein: 200 } },
        { k: "katrina", n: "Katrina", goal: { kcal: 1370 } },
      ] });
    },
  },
];

// Recipes from our Craft notes (loaded by the 2026-12-18 migration).
const CRAFT_RECIPES = [
 {
  "id": "craft-burritos",
  "title": "Burritos",
  "servings": 1,
  "summary": "Low-carb burritos three ways: breakfast, beef & turkey, or chicken. Amounts are per burrito.",
  "freq": "Weekly",
  "stars": {
   "health": 4,
   "flavor": 4
  },
  "variants": [
   {
    "k": "breakfast",
    "label": "Breakfast",
    "perServing": {
     "kcal": 345,
     "protein": 37,
     "carbs": 12,
     "fat": 16
    },
    "ingredients": [
     {
      "name": "Eggs",
      "amount": "2-3 large, scrambled",
      "itemId": "eggs",
      "use": 3
     },
     {
      "name": "Carb-control tortilla",
      "amount": "1 (Don Pancho)",
      "itemId": "tortillas"
     },
     {
      "name": "Ground turkey",
      "amount": "2 oz, cooked and seasoned",
      "itemId": "ground-turkey"
     },
     {
      "name": "Cheddar cheese",
      "amount": "¼ cup, shredded",
      "cat": "dairy"
     },
     {
      "name": "Fat-free Greek yogurt",
      "amount": "2 tbsp",
      "itemId": "greek-yogurt"
     },
     {
      "name": "Canned diced tomatoes",
      "amount": "2 tbsp, drained",
      "cat": "beans"
     },
     {
      "name": "Onions",
      "amount": "2 tbsp, diced and sautéed",
      "itemId": "onions"
     },
     {
      "name": "Salt, pepper and garlic powder",
      "amount": "to taste",
      "have": true,
      "status": "have"
     },
     {
      "name": "Cooking spray",
      "amount": "",
      "have": true,
      "status": "have"
     }
    ],
    "steps": [
     "Cook the turkey: in a non-stick skillet over medium heat, cook ground turkey with salt, pepper and garlic powder until browned and cooked through, about 5–6 minutes. Remove and set aside.",
     "Sauté onions: in the same skillet, cook the diced onions until softened, about 3–4 minutes. Remove and set aside.",
     "Scramble eggs: spray the skillet with cooking spray. Scramble the eggs over medium-low heat until just set but still slightly creamy. Season with salt and pepper.",
     "Warm the tortilla in a dry skillet or the microwave for 15–20 seconds until pliable.",
     "Assemble: down the center of the tortilla, layer the eggs, turkey, onions, diced tomatoes and cheddar.",
     "Top with a dollop of Greek yogurt (as a healthy sour cream).",
     "Wrap: fold in the sides, then roll tightly from bottom to top.",
     "Optional: return the burrito to the skillet seam-side down for 1–2 minutes to crisp and seal."
    ],
    "tips": [
     "Per burrito: about 345 calories, 37 g protein, 12 g carbs (6 g net), 16 g fat."
    ]
   },
   {
    "k": "beef-turkey",
    "label": "Beef & turkey",
    "perServing": {
     "kcal": 425,
     "protein": 39,
     "carbs": 13,
     "fat": 23
    },
    "ingredients": [
     {
      "name": "Ground beef",
      "amount": "2 oz (80/20 or 85/15)",
      "cat": "protein"
     },
     {
      "name": "Ground turkey",
      "amount": "2 oz",
      "itemId": "ground-turkey"
     },
     {
      "name": "Carb-control tortilla",
      "amount": "1 (Don Pancho)",
      "itemId": "tortillas"
     },
     {
      "name": "Low-moisture mozzarella",
      "amount": "¼ cup, shredded",
      "itemId": "mozzarella"
     },
     {
      "name": "Cheddar cheese",
      "amount": "¼ cup, shredded",
      "cat": "dairy"
     },
     {
      "name": "Fat-free Greek yogurt",
      "amount": "3 tbsp",
      "itemId": "greek-yogurt"
     },
     {
      "name": "Canned diced tomatoes",
      "amount": "¼ cup, drained",
      "cat": "beans"
     },
     {
      "name": "Onions",
      "amount": "¼ cup, diced",
      "itemId": "onions"
     },
     {
      "name": "Chili powder",
      "amount": "1 tsp",
      "itemId": "chili-powder"
     },
     {
      "name": "Cumin",
      "amount": "½ tsp",
      "itemId": "cumin"
     },
     {
      "name": "Garlic powder",
      "amount": "½ tsp",
      "itemId": "garlic-powder"
     },
     {
      "name": "Onion powder",
      "amount": "½ tsp",
      "itemId": "onion-powder"
     },
     {
      "name": "Salt and pepper",
      "amount": "to taste",
      "have": true,
      "status": "have"
     },
     {
      "name": "Olive oil or cooking spray",
      "amount": "a light spray",
      "itemId": "graza-green"
     }
    ],
    "steps": [
     "Cook the meat: heat a skillet over medium-high heat with a light spray of oil. Add the ground beef and turkey together, breaking them up as they cook.",
     "Season with chili powder, cumin, garlic powder, onion powder, salt and pepper. Cook until browned and cooked through, about 7–8 minutes.",
     "Add the onions and tomatoes. Cook 3–4 minutes more until the onions soften. If there’s extra liquid, let it cook off.",
     "Warm the tortilla in a dry skillet or the microwave until pliable.",
     "Assemble: add the meat down the center, then both cheeses and a generous dollop of Greek yogurt.",
     "Wrap: fold in the sides, then roll tightly from bottom to top.",
     "Optional: crisp seam-side down in a hot skillet, 2–3 minutes per side."
    ],
    "tips": [
     "The 50/50 beef-turkey blend keeps the rich beef flavor while cutting calories. Mozzarella melts, cheddar brings flavor.",
     "Per burrito: about 425 calories, 39 g protein, 13 g carbs (7 g net), 23 g fat."
    ]
   },
   {
    "k": "chicken",
    "label": "Chicken",
    "perServing": {
     "kcal": 360,
     "protein": 44,
     "carbs": 13,
     "fat": 14
    },
    "ingredients": [
     {
      "name": "Chicken breast",
      "amount": "4 oz, diced small",
      "itemId": "chicken-breast"
     },
     {
      "name": "Carb-control tortilla",
      "amount": "1 (Don Pancho)",
      "itemId": "tortillas"
     },
     {
      "name": "Low-moisture mozzarella",
      "amount": "¼ cup, shredded",
      "itemId": "mozzarella"
     },
     {
      "name": "Cheddar cheese",
      "amount": "2 tbsp, shredded",
      "cat": "dairy"
     },
     {
      "name": "Fat-free Greek yogurt",
      "amount": "3 tbsp",
      "itemId": "greek-yogurt"
     },
     {
      "name": "Canned diced tomatoes",
      "amount": "¼ cup, drained",
      "cat": "beans"
     },
     {
      "name": "Onions",
      "amount": "¼ cup, diced",
      "itemId": "onions"
     },
     {
      "name": "Garlic powder",
      "amount": "1 tsp",
      "itemId": "garlic-powder"
     },
     {
      "name": "Smoked paprika",
      "amount": "1 tsp",
      "itemId": "smoked-paprika"
     },
     {
      "name": "Cumin",
      "amount": "½ tsp",
      "itemId": "cumin"
     },
     {
      "name": "Chili powder",
      "amount": "½ tsp",
      "itemId": "chili-powder"
     },
     {
      "name": "Salt and pepper",
      "amount": "to taste",
      "have": true,
      "status": "have"
     },
     {
      "name": "Olive oil",
      "amount": "1 tbsp",
      "itemId": "graza-green"
     }
    ],
    "steps": [
     "Season the chicken: cut it into small bite-sized pieces and season with garlic powder, smoked paprika, cumin, chili powder, salt and pepper.",
     "Cook the chicken: heat the olive oil in a skillet over medium-high heat. Cook 6–7 minutes, stirring now and then, until golden and cooked through (165°F inside).",
     "Push the chicken to one side. Add the onions and cook 3–4 minutes until soft. Add the tomatoes and cook 2 minutes more, then mix everything together.",
     "Warm the tortilla in a dry skillet or the microwave until pliable.",
     "Assemble: chicken mixture down the center, then mozzarella, cheddar and Greek yogurt.",
     "Wrap: fold in the sides, then roll tightly from bottom to top.",
     "Optional: crisp seam-side down in a hot skillet, 2–3 minutes per side."
    ],
    "tips": [
     "Per burrito: about 360 calories, 44 g protein, 13 g carbs (7 g net), 14 g fat."
    ]
   }
  ],
  "vk": "breakfast",
  "src": "own",
  "craft": true,
  "savedAt": 1797580000000,
  "cooked": 0
 },
 {
  "id": "craft-chicken-piccata",
  "title": "Chicken Piccata",
  "servings": 2,
  "summary": "Butterflied chicken in a lemony white-wine caper sauce with sun-dried tomatoes. Serve with spaghetti squash or orzo.",
  "freq": "Weekly",
  "stars": {
   "health": 4,
   "flavor": 5
  },
  "ingredients": [
   {
    "name": "Chicken breast",
    "amount": "butterflied",
    "itemId": "chicken-breast"
   },
   {
    "name": "Salt and pepper",
    "amount": "to taste",
    "have": true,
    "status": "have"
   },
   {
    "name": "Garlic powder",
    "amount": "to taste",
    "itemId": "garlic-powder"
   },
   {
    "name": "All-purpose flour",
    "amount": "for dusting (plus optional, for thickening)",
    "itemId": "ap-flour"
   },
   {
    "name": "Olive oil",
    "amount": "1 tbsp",
    "itemId": "graza-green"
   },
   {
    "name": "Onions",
    "amount": "1 small, diced",
    "itemId": "onions"
   },
   {
    "name": "Sun-dried tomatoes",
    "amount": "¼ cup, chopped",
    "itemId": "sun-dried-tomatoes"
   },
   {
    "name": "Capers",
    "amount": "2–3 tbsp, drained",
    "cat": "sauce"
   },
   {
    "name": "Garlic",
    "amount": "3–4 cloves, minced",
    "itemId": "garlic"
   },
   {
    "name": "White wine",
    "amount": "½ cup",
    "itemId": "white-wine"
   },
   {
    "name": "Better Than Bouillon, chicken",
    "amount": "for 1 cup stock",
    "itemId": "btb-chicken"
   },
   {
    "name": "Cornstarch",
    "amount": "optional, for thickening",
    "itemId": "cornstarch"
   },
   {
    "name": "Lemon juice",
    "amount": "juice of 1 lemon (2–3 tbsp)",
    "itemId": "lemon-juice"
   },
   {
    "name": "Butter",
    "amount": "2–3 tbsp",
    "itemId": "butter"
   },
   {
    "name": "Spaghetti squash or orzo",
    "amount": "for serving",
    "itemId": "spaghetti-squash"
   }
  ],
  "steps": [
   "Prepare the chicken: butterfly the breast into thinner, even pieces. Season both sides with salt, pepper and garlic powder. Dust lightly with flour, shaking off the extra.",
   "Cook the chicken: heat the olive oil in a large skillet over medium-high heat. Cook 4–5 minutes per side until golden and 155°F inside. Rest it; carryover cooking brings it to 165°F.",
   "Start the sauce: in the same skillet over medium heat, add the onion, sun-dried tomatoes and capers. Cook about 5 minutes until the onion softens.",
   "Add the garlic and cook 30–60 seconds until fragrant.",
   "Deglaze with the wine, scraping up the browned bits. Simmer and reduce by about half, 2–3 minutes (raise to medium-high if needed).",
   "Add the stock and simmer 5–7 minutes to reduce. For a thicker sauce, whisk in a slurry of flour or cornstarch and a little water.",
   "Finish: off the heat, stir in the lemon juice and butter until glossy.",
   "Serve: return the chicken to the pan to coat, or spoon the sauce over. Serve with spaghetti squash or orzo."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579940000,
  "cooked": 0
 },
 {
  "id": "craft-sushi-bowl",
  "title": "Sushi Bowl",
  "servings": 2,
  "summary": "Tuna over seasoned rice with spicy mayo, soy and crispy onion straws.",
  "freq": "Weekly",
  "stars": {
   "health": 4,
   "flavor": 4
  },
  "ingredients": [
   {
    "name": "Canned tuna",
    "amount": "2 cans (5 oz each), drained",
    "itemId": "tuna",
    "use": 2
   },
   {
    "name": "Instant rice",
    "amount": "2 cups, cooked per package",
    "itemId": "instant-rice"
   },
   {
    "name": "Onion straws",
    "amount": "¼ cup",
    "itemId": "fried-onions"
   },
   {
    "name": "Rice vinegar",
    "amount": "2 tbsp",
    "itemId": "rice-vinegar"
   },
   {
    "name": "Low-sodium soy sauce",
    "amount": "2 tbsp",
    "itemId": "soy-sauce"
   },
   {
    "name": "Light mayo",
    "amount": "3 tbsp",
    "itemId": "mayo"
   },
   {
    "name": "Sriracha",
    "amount": "1–2 tbsp",
    "itemId": "sriracha"
   }
  ],
  "steps": [
   "Cook the instant rice per the package. While it’s warm, stir in the rice vinegar. Let it cool slightly.",
   "Mix the light mayo and sriracha into a spicy mayo; adjust the heat to taste.",
   "Divide the rice between two bowls.",
   "Top each with the drained tuna.",
   "Drizzle with spicy mayo and soy sauce.",
   "Garnish with onion straws.",
   "Optional: add cucumber, avocado, edamame or seaweed squares."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579880000,
  "cooked": 0
 },
 {
  "id": "craft-protein-mac-cheese",
  "title": "Protein Mac & Cheese",
  "servings": 1,
  "summary": "Creamy high-protein mac: a blended cottage cheese, yogurt and Laughing Cow sauce over starchy pasta.",
  "freq": "Weekly",
  "stars": {
   "health": 3,
   "flavor": 5
  },
  "perServing": {
   "kcal": 600,
   "protein": 50
  },
  "ingredients": [
   {
    "name": "Laughing Cow cream cheese",
    "amount": "2 triangles (garlic herb recommended)",
    "cat": "dairy"
   },
   {
    "name": "Fat-free American cheese slices",
    "amount": "2–3 slices",
    "itemId": "cheese-slices"
   },
   {
    "name": "Fat-free cottage cheese",
    "amount": "¼ cup",
    "itemId": "cottage-cheese"
   },
   {
    "name": "Fat-free Greek yogurt",
    "amount": "3–4 tbsp",
    "itemId": "greek-yogurt"
   },
   {
    "name": "Mustard",
    "amount": "2 tbsp (or ½ tsp mustard powder)",
    "itemId": "mustard"
   },
   {
    "name": "Hot sauce",
    "amount": "1–2 tbsp",
    "itemId": "hot-sauce"
   },
   {
    "name": "Mac & cheese powder",
    "amount": "2–3 tbsp",
    "cat": "baking"
   },
   {
    "name": "Garlic powder",
    "amount": "1 tbsp",
    "itemId": "garlic-powder"
   },
   {
    "name": "Smoked paprika",
    "amount": "1 tbsp",
    "itemId": "smoked-paprika"
   },
   {
    "name": "Salt",
    "amount": "1 tbsp, plus more for the pasta water",
    "have": true,
    "status": "have"
   },
   {
    "name": "Black pepper",
    "amount": "½ tbsp (2–3 cracks)",
    "itemId": "peppercorns"
   },
   {
    "name": "Imperial spread",
    "amount": "1 tbsp",
    "itemId": "imperial-spread"
   },
   {
    "name": "Fat-free milk",
    "amount": "as needed",
    "itemId": "milk"
   },
   {
    "name": "Dry pasta",
    "amount": "2 oz per person",
    "cat": "grains"
   }
  ],
  "steps": [
   "Prepare the cheese base: in a microwave-safe bowl, combine the Laughing Cow triangles and cheese slices with a dash of milk. Microwave about 30 seconds to soften.",
   "Build the sauce: add the cottage cheese, Greek yogurt, mustard, hot sauce, mac and cheese powder, garlic powder, smoked paprika, salt, pepper and butter.",
   "Blend until smooth with an immersion blender, at least 30 seconds. If it looks grainy, add milk 1 tablespoon at a time and keep blending. Taste and adjust. Set aside.",
   "Cook the pasta in a deep pan with just enough well-salted water to cover (less water makes starchier pasta water). Add a little water if it boils off too fast. Aim to have about ¼ cup starchy water left.",
   "Combine: lower to medium-low, pour the sauce over the pasta and its water, and stir gently for about 5 minutes. The starchy water thickens the sauce and keeps it from splitting.",
   "Adjust with more pasta water if needed and serve right away."
  ],
  "tips": [
   "Per portion: about 600 calories and 50 g protein (from the Craft note)."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579820000,
  "cooked": 0
 },
 {
  "id": "craft-spicy-mayo",
  "title": "Spicy Mayo",
  "servings": 4,
  "summary": "Light mayo and sriracha. Keeps a week in the fridge.",
  "freq": "Weekly",
  "stars": {
   "health": 3,
   "flavor": 5
  },
  "ingredients": [
   {
    "name": "Light mayo",
    "amount": "½ cup",
    "itemId": "mayo"
   },
   {
    "name": "Sriracha",
    "amount": "2–3 tbsp, to taste",
    "itemId": "sriracha"
   }
  ],
  "steps": [
   "Combine the light mayo and sriracha in a small bowl.",
   "Whisk until smooth.",
   "Taste and adjust the sriracha.",
   "Store airtight in the fridge for up to 1 week.",
   "Use on sushi bowls, wraps, sandwiches, or as a dip."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579760000,
  "cooked": 0
 },
 {
  "id": "craft-butter-chicken",
  "title": "Butter Chicken",
  "servings": 4,
  "summary": "Lightened butter chicken: tomato sauce, garam masala and Greek yogurt instead of cream.",
  "freq": "Biweekly",
  "stars": {
   "health": 4,
   "flavor": 5
  },
  "ingredients": [
   {
    "name": "Chicken breast",
    "amount": "1.5 lb, bite-sized pieces",
    "itemId": "chicken-breast"
   },
   {
    "name": "Tomato sauce",
    "amount": "1 can (15 oz)",
    "itemId": "tomato-sauce",
    "use": 1
   },
   {
    "name": "Garlic",
    "amount": "4 cloves, minced",
    "itemId": "garlic"
   },
   {
    "name": "Onions",
    "amount": "1 medium, diced",
    "itemId": "onions"
   },
   {
    "name": "Turmeric",
    "amount": "1 tsp",
    "itemId": "turmeric"
   },
   {
    "name": "Garam masala",
    "amount": "2 tbsp",
    "itemId": "garam-masala"
   },
   {
    "name": "Garlic salt",
    "amount": "1 tsp",
    "cat": "spice"
   },
   {
    "name": "Kosher salt",
    "amount": "to taste",
    "have": true,
    "status": "have"
   },
   {
    "name": "Onion powder",
    "amount": "1 tsp",
    "itemId": "onion-powder"
   },
   {
    "name": "Fat-free Greek yogurt",
    "amount": "½ cup",
    "itemId": "greek-yogurt"
   },
   {
    "name": "Olive oil",
    "amount": "2 tbsp",
    "itemId": "graza-green"
   },
   {
    "name": "All-purpose flour",
    "amount": "2 tbsp",
    "itemId": "ap-flour"
   }
  ],
  "steps": [
   "Season the chicken with salt, pepper and garlic salt. Dust lightly with flour.",
   "Heat the olive oil in a large skillet over medium-high heat. Brown the chicken, 5–6 minutes. Remove and set aside.",
   "In the same pan, cook the onions until soft, about 5 minutes. Add the garlic and cook 1 minute.",
   "Add the turmeric, garam masala and onion powder. Toast 30 seconds.",
   "Pour in the tomato sauce and simmer 10 minutes.",
   "Lower the heat. Stir in the Greek yogurt a little at a time so it doesn’t curdle.",
   "Return the chicken and simmer 5–7 minutes until cooked through.",
   "Serve over rice or with naan."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579700000,
  "cooked": 0
 },
 {
  "id": "craft-paella",
  "title": "Paella",
  "servings": 4,
  "summary": "Chicken thigh paella with saffron, snow peas and butter beans.",
  "freq": "Biweekly",
  "stars": {
   "health": 3,
   "flavor": 4
  },
  "ingredients": [
   {
    "name": "Chicken thighs",
    "amount": "1 lb, cut into pieces",
    "cat": "protein"
   },
   {
    "name": "Arborio rice",
    "amount": "1½ cups",
    "cat": "grains"
   },
   {
    "name": "Saffron",
    "amount": "a pinch of threads",
    "itemId": "saffron"
   },
   {
    "name": "Garlic",
    "amount": "4 cloves, minced",
    "itemId": "garlic"
   },
   {
    "name": "Olive oil",
    "amount": "3 tbsp",
    "itemId": "graza-green"
   },
   {
    "name": "Canned diced tomatoes",
    "amount": "1 can (14.5 oz)",
    "use": 1,
    "cat": "beans"
   },
   {
    "name": "Snow peas",
    "amount": "1 cup",
    "cat": "produce",
    "fd": 4
   },
   {
    "name": "Butter beans",
    "amount": "1 can (15 oz), drained",
    "itemId": "butter-beans",
    "use": 1
   },
   {
    "name": "Better Than Bouillon, chicken",
    "amount": "for 2 cups stock",
    "itemId": "btb-chicken"
   },
   {
    "name": "Salt and pepper",
    "amount": "to taste",
    "have": true,
    "status": "have"
   }
  ],
  "steps": [
   "Steep the saffron threads in ¼ cup warm chicken stock. Set aside.",
   "Season the chicken thighs with salt and pepper. Heat the olive oil in a large paella pan or wide skillet over medium-high heat.",
   "Brown the chicken on all sides, about 8 minutes. Remove and set aside.",
   "In the same pan, cook the garlic for 1 minute.",
   "Add the arborio rice and stir to coat with oil. Toast 2 minutes.",
   "Add the diced tomatoes, the saffron with its liquid, and the rest of the stock. Stir once.",
   "Return the chicken to the pan. Bring to a boil, then reduce the heat to low.",
   "Cover and simmer 15 minutes without stirring.",
   "Add the snow peas and butter beans on top. Cover and cook 5 more minutes.",
   "Take off the heat and rest 5 minutes before serving."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579640000,
  "cooked": 0
 },
 {
  "id": "craft-chicken-tuna-patties",
  "title": "Chicken/Tuna Patties",
  "servings": 3,
  "summary": "Canned chicken and tuna patties bound with Greek yogurt, protein powder and panko. Makes 4–6.",
  "freq": "Biweekly",
  "stars": {
   "health": 5,
   "flavor": 4
  },
  "ingredients": [
   {
    "name": "Canned chicken",
    "amount": "1 can (12.5 oz), drained",
    "itemId": "chunk-chicken",
    "use": 1
   },
   {
    "name": "Canned tuna",
    "amount": "1 can (5 oz), drained",
    "itemId": "tuna",
    "use": 1
   },
   {
    "name": "Fat-free Greek yogurt",
    "amount": "½ cup",
    "itemId": "greek-yogurt"
   },
   {
    "name": "Unflavored protein powder",
    "amount": "¼ cup",
    "cat": "drink"
   },
   {
    "name": "Garlic salt",
    "amount": "1 tsp",
    "cat": "spice"
   },
   {
    "name": "Kosher salt",
    "amount": "to taste",
    "have": true,
    "status": "have"
   },
   {
    "name": "Panko",
    "amount": "½ cup",
    "itemId": "breadcrumbs"
   },
   {
    "name": "Cooking spray",
    "amount": "",
    "have": true,
    "status": "have"
   }
  ],
  "steps": [
   "In a large bowl, mix the chicken, tuna, Greek yogurt, protein powder, garlic salt and kosher salt.",
   "Add the panko and mix until the mixture holds together.",
   "Form 4–6 patties about ½ inch thick.",
   "Heat a non-stick skillet over medium heat and spray it.",
   "Cook 4–5 minutes per side until golden and heated through."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579580000,
  "cooked": 0
 },
 {
  "id": "craft-turkey-bolognese",
  "title": "Turkey Bolognese",
  "servings": 4,
  "summary": "Ground turkey simmered with hand-crushed tomatoes, soffritto and white wine.",
  "freq": "Monthly",
  "stars": {
   "health": 5,
   "flavor": 4
  },
  "ingredients": [
   {
    "name": "Ground turkey",
    "amount": "1 lb",
    "itemId": "ground-turkey"
   },
   {
    "name": "Peeled tomatoes",
    "amount": "1 can (28 oz), crushed by hand",
    "itemId": "san-marzano",
    "use": 1
   },
   {
    "name": "Garlic",
    "amount": "4 cloves, minced",
    "itemId": "garlic"
   },
   {
    "name": "Onions",
    "amount": "1 medium, diced",
    "itemId": "onions"
   },
   {
    "name": "Carrots",
    "amount": "2, finely diced",
    "cat": "produce"
   },
   {
    "name": "Celery",
    "amount": "2 stalks, finely diced",
    "cat": "produce",
    "fd": 7
   },
   {
    "name": "White wine",
    "amount": "½ cup",
    "itemId": "white-wine"
   },
   {
    "name": "Olive oil",
    "amount": "3 tbsp",
    "itemId": "graza-green"
   },
   {
    "name": "Salt and pepper",
    "amount": "to taste",
    "have": true,
    "status": "have"
   }
  ],
  "steps": [
   "Heat the olive oil in a large pot over medium heat. Add the onions, carrots and celery and cook until soft, 8–10 minutes.",
   "Add the garlic and cook 1 minute until fragrant.",
   "Raise to medium-high. Add the ground turkey, breaking it up, and brown it, 7–8 minutes.",
   "Pour in the white wine and reduce by half, about 3 minutes.",
   "Add the crushed tomatoes with their juices. Season with salt and pepper.",
   "Bring to a simmer, then lower the heat. Cook 30–45 minutes, stirring now and then.",
   "Serve over pasta with grated Parmesan."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579520000,
  "cooked": 0
 },
 {
  "id": "craft-protein-pancakes",
  "title": "Protein Pancakes",
  "servings": 2,
  "summary": "Protein waffle mix boosted with unflavored protein powder.",
  "freq": "Monthly",
  "stars": {
   "health": 3,
   "flavor": 3
  },
  "ingredients": [
   {
    "name": "Protein waffle mix",
    "amount": "1 cup",
    "itemId": "protein-pancake-mix"
   },
   {
    "name": "Unflavored protein powder",
    "amount": "¼ cup",
    "cat": "drink"
   },
   {
    "name": "Water or milk",
    "amount": "as needed (per package)",
    "have": true,
    "status": "have"
   },
   {
    "name": "Sugar-free syrup",
    "amount": "for serving",
    "cat": "sauce"
   },
   {
    "name": "Cooking spray",
    "amount": "",
    "have": true,
    "status": "have"
   }
  ],
  "steps": [
   "Combine the protein waffle mix and unflavored protein powder in a bowl.",
   "Add water or milk per the package directions. Mix until just combined; some lumps are fine.",
   "Heat a non-stick griddle or skillet over medium heat and spray it.",
   "Pour ¼ cup batter per pancake.",
   "Cook until bubbles form and the edges look set, 2–3 minutes.",
   "Flip and cook 2 minutes more until golden.",
   "Serve warm with sugar-free syrup."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579460000,
  "cooked": 0
 },
 {
  "id": "craft-ronto-wrap",
  "title": "Ronto Wrap",
  "servings": 2,
  "summary": "Sausage and sliced pork loin in a pita with a tangy yogurt slaw.",
  "freq": "Monthly",
  "stars": {
   "health": 3,
   "flavor": 4
  },
  "ingredients": [
   {
    "name": "Sausage links",
    "amount": "2, cooked and sliced",
    "itemId": "turkey-sausage"
   },
   {
    "name": "Pork loin",
    "amount": "8 oz, cooked and sliced",
    "cat": "protein"
   },
   {
    "name": "Joseph’s pitas",
    "amount": "2",
    "cat": "grains"
   },
   {
    "name": "Coleslaw mix",
    "amount": "2 cups",
    "cat": "produce",
    "fd": 4
   },
   {
    "name": "Fat-free Greek yogurt",
    "amount": "¼ cup",
    "itemId": "greek-yogurt"
   },
   {
    "name": "Rice vinegar",
    "amount": "1 tbsp",
    "itemId": "rice-vinegar"
   },
   {
    "name": "Red wine vinegar",
    "amount": "1 tbsp",
    "itemId": "red-wine-vinegar"
   },
   {
    "name": "Black pepper",
    "amount": "to taste",
    "itemId": "peppercorns"
   }
  ],
  "steps": [
   "Mix the coleslaw mix, Greek yogurt, rice vinegar, red wine vinegar and black pepper. Let it sit 10 minutes.",
   "Cook the sausage links per the package. Slice on a diagonal.",
   "Season and cook the pork loin to 145°F inside. Rest, then slice thin.",
   "Warm the pitas in a dry skillet or the microwave.",
   "Layer the slaw down the center of each pita.",
   "Top with the sausage and pork.",
   "Fold and wrap tightly. Serve right away."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579400000,
  "cooked": 0
 },
 {
  "id": "craft-fish-wraps",
  "title": "Fish Wraps",
  "servings": 4,
  "summary": "Tilapia wraps with sweet chili sauce, feta and mozzarella.",
  "freq": "Infrequently",
  "stars": {
   "health": 4,
   "flavor": 3
  },
  "ingredients": [
   {
    "name": "Tilapia",
    "amount": "4 fillets",
    "cat": "protein"
   },
   {
    "name": "Carb-control tortillas",
    "amount": "4 (Don Pancho)",
    "itemId": "tortillas"
   },
   {
    "name": "Sweet chili sauce",
    "amount": "4 tbsp",
    "itemId": "mae-ploy"
   },
   {
    "name": "Feta",
    "amount": "¼ cup, crumbled",
    "itemId": "feta"
   },
   {
    "name": "Low-moisture mozzarella",
    "amount": "½ cup, shredded",
    "itemId": "mozzarella"
   },
   {
    "name": "Salt and pepper",
    "amount": "to taste",
    "have": true,
    "status": "have"
   },
   {
    "name": "Cooking spray",
    "amount": "",
    "have": true,
    "status": "have"
   }
  ],
  "steps": [
   "Season the tilapia with salt and pepper.",
   "Heat a non-stick skillet over medium-high heat with cooking spray. Cook the tilapia 3–4 minutes per side until cooked through and flaky. Break into chunks.",
   "Warm the tortillas in a dry skillet or the microwave.",
   "Divide the fish among the tortillas.",
   "Drizzle with sweet chili sauce.",
   "Top with feta and mozzarella.",
   "Optional: add shredded cabbage, lettuce or pico de gallo.",
   "Fold and serve right away."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579340000,
  "cooked": 0
 },
 {
  "id": "craft-protein-oatmeal",
  "title": "A Better Protein Oatmeal",
  "servings": 1,
  "summary": "Protein oatmeal with diced apple, monkfruit, molasses and cinnamon.",
  "freq": "Infrequently",
  "stars": {
   "health": 3,
   "flavor": 3
  },
  "ingredients": [
   {
    "name": "Protein oatmeal",
    "amount": "1 packet",
    "cat": "grains"
   },
   {
    "name": "Apples",
    "amount": "1, diced",
    "itemId": "apples"
   },
   {
    "name": "Monkfruit sweetener",
    "amount": "1 tsp",
    "itemId": "monkfruit"
   },
   {
    "name": "Molasses",
    "amount": "1 tsp",
    "cat": "baking"
   },
   {
    "name": "Cinnamon",
    "amount": "½ tsp",
    "itemId": "cinnamon"
   }
  ],
  "steps": [
   "Make the protein oatmeal per the package.",
   "While it cooks, dice the apple small.",
   "Stir in the apple, monkfruit, molasses and cinnamon.",
   "Let it sit 1–2 minutes for the flavors to meld.",
   "Serve warm. Optional: more cinnamon or a dollop of Greek yogurt on top."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579280000,
  "cooked": 0
 },
 {
  "id": "craft-tortilla-pizza",
  "title": "Tortilla Pizza",
  "servings": 2,
  "summary": "Crispy tortilla pizzas with mozzarella, feta and turkey pepperoni.",
  "freq": "Infrequently",
  "stars": {
   "health": 3,
   "flavor": 3
  },
  "ingredients": [
   {
    "name": "Carb-control tortillas",
    "amount": "2 (Don Pancho)",
    "itemId": "tortillas"
   },
   {
    "name": "Tomato sauce",
    "amount": "½ cup",
    "itemId": "tomato-sauce"
   },
   {
    "name": "Oregano",
    "amount": "1 tsp",
    "itemId": "oregano"
   },
   {
    "name": "Garlic salt",
    "amount": "1 tsp",
    "cat": "spice"
   },
   {
    "name": "Low-moisture mozzarella",
    "amount": "½ cup, shredded",
    "itemId": "mozzarella"
   },
   {
    "name": "Feta",
    "amount": "¼ cup, crumbled",
    "itemId": "feta"
   },
   {
    "name": "Turkey pepperoni",
    "amount": "slices",
    "cat": "protein"
   }
  ],
  "steps": [
   "Heat the oven to 400°F.",
   "Put the tortillas on a baking sheet.",
   "Mix the tomato sauce with the oregano and garlic salt, and spread it over the tortillas.",
   "Sprinkle with mozzarella and feta.",
   "Top with turkey pepperoni.",
   "Bake 8–10 minutes until the cheese melts and the edges crisp."
  ],
  "src": "own",
  "craft": true,
  "savedAt": 1797579220000,
  "cooked": 0
 }
];

const PIZZA_INGS = [
 {
  "name": "Carb-control tortillas",
  "amount": "2 (1 per pizza)",
  "itemId": "tortillas",
  "status": "have"
 },
 {
  "name": "Tomato sauce",
  "amount": "½ cup (¼ cup per pizza)",
  "itemId": "tomato-sauce",
  "status": "have"
 },
 {
  "name": "Oregano",
  "amount": "1 tsp",
  "itemId": "oregano",
  "status": "have"
 },
 {
  "name": "Garlic salt",
  "amount": "1 tsp",
  "cat": "spice",
  "status": "need"
 },
 {
  "name": "Part-skim mozzarella",
  "amount": "1 oz, shredded (½ oz per pizza)",
  "itemId": "mozzarella",
  "status": "have"
 },
 {
  "name": "Turkey pepperoni",
  "amount": "16 slices (8 per pizza)",
  "cat": "protein",
  "status": "need",
  "mac": [
   75,
   8.5,
   0,
   4.7
  ],
  "mamt": "16 slices (8 per pizza)",
  "mhow": "Hormel turkey pepperoni label: 17 slices (30 g) = 80 cal, 9 g protein, 5 g fat"
 },
 {
  "name": "Feta",
  "amount": "optional, about 2 tbsp per pizza",
  "itemId": "feta",
  "status": "have"
 }
];
