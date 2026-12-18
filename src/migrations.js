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
];
