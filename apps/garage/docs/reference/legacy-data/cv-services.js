(function () {
const KEY = "carvolf-service-catalogue-v3", PKEY = "carvolf-service-plan-off-v3";
const PLANS = [{ key: "carvolf", label: "CarVolf" }, { key: "starter", label: "Starter" }, { key: "professional", label: "Professional" }, { key: "business", label: "Business" }, { key: "enterprise", label: "Enterprise" }];
const SEED = [
  ["Mechanical","",[["Engine Repair",4999],["Clutch Repair & Replacement",3999],["Gearbox & Transmission Repair",5999],["Brake Repair",1499],["Suspension & Steering Repair",2499],["Cooling System Repair",1999],["Oil Leakage Repair",1499],["General Mechanical Inspection",499]]],
  ["Body Shop & Paint","",[["Denting & Panel Repair",2499],["Scratch Removal",999],["Paint Touch-Up",799],["Single Panel Painting",2999],["Full Body Painting",24999],["Bumper Repair & Replacement",2499],["Accident Damage Repair",9999],["Paintless Dent Repair",1499]]],
  ["Car Detailing","",[["Exterior Car Wash",299],["Premium Foam Wash",499],["Interior Deep Cleaning",1499],["Seat & Upholstery Cleaning",1299],["Engine Bay Cleaning",599],["Machine Polishing & Waxing",1999],["Ceramic / Graphene Coating",14999],["Paint Protection Film (PPF)",49999]]],
  ["Electrical","",[["Battery Testing & Replacement",299],["Alternator Repair",2499],["Starter Motor Repair",1999],["Wiring & Fuse Repair",799],["Headlight & Taillight Repair",699],["Power Window Repair",1199],["Central Locking Repair",1299],["Horn & Lighting Repair",499]]],
  ["AC Work","",[["AC Service & Gas Refill",1999],["AC Cooling Diagnosis",499],["AC Leak Detection",699],["AC Compressor Repair",5999],["Condenser Repair & Replacement",3999],["Evaporator Cleaning & Repair",2499],["Blower Motor Repair",1799],["Cabin AC Filter Replacement",399]]],
  ["Scanning & Updates","",[["OBD-II Scanning",499],["Engine Error Code Diagnosis",799],["ABS & Airbag Diagnostics",999],["ECU / TCU Diagnostics",1499],["ECU Software Updates",1999],["Service Reminder Reset",299],["Sensor Diagnostics & Calibration",1299],["ADAS Calibration",3999]]]
];
const CAT_BASE = { "general-service-maintenance": 899, "engine-mechanical-repairs": 2499, "brakes-tyres-suspension-steering": 999, "ac-battery-electrical": 1199, "car-wash-detailing-paint-protection": 699, "denting-painting-body-repair": 1999, "accessories-upgrades": 1499, "vehicle-inspection-diagnostics-ev-care": 799, "pick-up-drop-roadside-assistance": 499 };
const PRICE_HINT = [[/overhaul|full body|ppf|ceramic|graphene|gearbox repair|turbo|compressor|infotainment/i, 4], [/comprehensive|engine diagnostics|clutch|accident|alloy|body kit|transmission/i, 2.5], [/standard|replacement|repair|painting/i, 1.4], [/check|top-up|reset|puncture|wash|vacuum|scan|test|jump/i, 0.5]];
function defaultPrice(catId, name) { const b = CAT_BASE[catId] || 999; const h = PRICE_HINT.find(([re]) => re.test(name)); return Math.round((b * (h ? h[1] : 1)) / 50) * 50 - 1; }
function defaultTime(p) { p = Number(p) || 0; return p <= 500 ? "30 min" : p <= 1500 ? "1 hr" : p <= 4000 ? "2 hrs" : p <= 10000 ? "4 hrs" : "1 day"; }
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const seeded = () => SEED.map(([name, note, svcs]) => ({ id: slug(name), name, note, services: svcs.map(([n, p]) => ({ id: slug(name) + "--" + slug(n), name: n, price: p, time: defaultTime(p) })) }));
const DEFAULT_OFF = {};
let C = {};
function inval() { C = {}; }
const lastCat = l => l;
function get() { if (C.cat) return C.cat; try { const r = localStorage.getItem(KEY); if (r) { const l = JSON.parse(r); l.forEach(c => c.services.forEach(s => { if (typeof s.price !== "number") s.price = defaultPrice(c.id, s.name); if (typeof s.time !== "string") s.time = defaultTime(s.price); })); return (C.cat = lastCat(l)); } } catch (e) {} return (C.cat = lastCat(seeded())); }
function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} inval(); emit(); }
function defaultOff() { const cats = get(), out = {}; Object.keys(DEFAULT_OFF).forEach(p => { out[p] = cats.filter(c => DEFAULT_OFF[p].includes(c.id)).flatMap(c => c.services.map(s => s.id)); }); return out; }
function offMap() { if (C.off) return C.off; try { const r = localStorage.getItem(PKEY); if (r) return (C.off = JSON.parse(r)); } catch (e) {} return (C.off = defaultOff()); }
function offSet(plan) { C.offSet = C.offSet || {}; return C.offSet[plan] || (C.offSet[plan] = new Set(offMap()[plan] || [])); }
function saveOff(m) { try { localStorage.setItem(PKEY, JSON.stringify(m)); } catch (e) {} inval(); emit(); }
function activePlan() { try { return localStorage.getItem("carvolf-active-plan") || "carvolf"; } catch (e) { return "carvolf"; } }
function isEnabled(plan, id) { return !offSet(plan).has(id); }
function setEnabled(plan, ids, on) {
  const m = { ...offMap() }, cur = new Set(m[plan] || []);
  [].concat(ids).forEach(id => on ? cur.delete(id) : cur.add(id));
  m[plan] = [...cur]; saveOff(m);
}

// ---- Garages (sample onboarding of ~1,250) ----
const GKEY = "carvolf-service-garage-v4", MKEY = "carvolf-service-garage-meta-v1";
const CITIES = [["Jaipur","Rajasthan"],["Jodhpur","Rajasthan"],["Udaipur","Rajasthan"],["Kota","Rajasthan"],["Mumbai","Maharashtra"],["Pune","Maharashtra"],["Nagpur","Maharashtra"],["Nashik","Maharashtra"],["Bengaluru","Karnataka"],["Mysuru","Karnataka"],["Mangaluru","Karnataka"],["New Delhi","Delhi NCR"],["Gurugram","Delhi NCR"],["Noida","Delhi NCR"],["Ahmedabad","Gujarat"],["Surat","Gujarat"],["Vadodara","Gujarat"],["Chennai","Tamil Nadu"],["Coimbatore","Tamil Nadu"],["Madurai","Tamil Nadu"],["Hyderabad","Telangana"],["Warangal","Telangana"],["Kolkata","West Bengal"],["Lucknow","Uttar Pradesh"],["Kanpur","Uttar Pradesh"],["Indore","Madhya Pradesh"],["Bhopal","Madhya Pradesh"],["Kochi","Kerala"],["Chandigarh","Punjab"],["Ludhiana","Punjab"]];
const P1 = ["Sharma","Patel","Singh","Rathore","Reddy","Iyer","Khan","Gupta","Mehta","Nair","Verma","Joshi","Kapoor","Rao","Malik","Shah","Das","Bose","Pillai","Chauhan","Royal","Prime","Metro","Express","City","Highway","Star","Turbo","Precision","Elite"];
const P2 = ["Motors","Auto Care","Car Clinic","Garage","Auto Works","Service Centre","Car Care","Automobiles","Auto Hub","Motor Works"];
const BASE = [
  { id: "t1", code: "CV-0001", name: "CarVolf Garage", city: "Jaipur", state: "Rajasthan", planKey: "carvolf", status: "Active" },
  { id: "t2", code: "CV-0002", name: "SpeedFix Garages", city: "Mumbai", state: "Maharashtra", planKey: "enterprise", status: "Active" },
  { id: "t3", code: "CV-0003", name: "AutoNest Service Co.", city: "Bengaluru", state: "Karnataka", planKey: "business", status: "Active" },
  { id: "t4", code: "CV-0004", name: "TorqueWorks", city: "New Delhi", state: "Delhi NCR", planKey: "starter", status: "Trial" }];
function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }
const GARAGES = (() => {
  const r = rng(7), out = BASE.slice(), used = new Set(BASE.map(g => g.name));
  for (let i = 5; i <= 1248; i++) {
    const c = CITIES[Math.floor(r() * CITIES.length)];
    let name = P1[Math.floor(r() * P1.length)] + " " + P2[Math.floor(r() * P2.length)];
    if (used.has(name)) name += " " + c[0];
    if (used.has(name)) name += " " + (i % 9 + 2);
    used.add(name);
    const x = r(), planKey = x < 0.45 ? "starter" : x < 0.75 ? "professional" : x < 0.93 ? "business" : "enterprise";
    const y = r(), status = y < 0.86 ? "Active" : y < 0.96 ? "Trial" : "Suspended";
    out.push({ id: "g" + String(i).padStart(4, "0"), code: "CV-" + String(i).padStart(4, "0"), name, city: c[0], state: c[1], planKey, status });
  }
  return out;
})();
const GIDX = new Map(GARAGES.map(g => [g.id, g]));
const STATES = [...new Set(CITIES.map(c => c[1]))].sort();
function activeGarage() { try { return localStorage.getItem("carvolf-active-garage") || "t1"; } catch (e) { return "t1"; } }
function garage(gid) { return GIDX.get(gid); }
function garagePlan(gid) { const g = GIDX.get(gid); return g ? g.planKey : activePlan(); }
function seedG() {
  const m = {}, meta = {}, cats = get(), ev = (cats.find(c => c.id === "vehicle-inspection-diagnostics-ev-care") || { services: [] }).services.filter(s => /^EV/.test(s.name)).map(s => s.id);
  const acc = (cats.find(c => c.id === "accessories-upgrades") || { services: [] }).services.map(s => s.id);
  const by = ["Sufiyan Jin", "Ops Team", "Regional Admin"];
  GARAGES.forEach((g, i) => {
    if (i < 4 || i % 47) return;
    const o = {};
    if (g.planKey === "starter") acc.slice(0, 3 + (i % 4)).forEach(id => o[id] = true); else ev.forEach(id => o[id] = false);
    m[g.id] = o; meta[g.id] = { at: new Date(2026, 8, 1 + (i % 40), 9 + (i % 9), (i * 7) % 60).toISOString(), by: by[i % 3] };
  });
  return { m, meta };
}
function gMap() {
  if (C.g) return C.g;
  try { const r = localStorage.getItem(GKEY); if (r) { C.meta = JSON.parse(localStorage.getItem(MKEY) || "{}"); return (C.g = JSON.parse(r)); } } catch (e) {}
  const s = seedG(); C.meta = s.meta; return (C.g = s.m);
}
function gMeta() { gMap(); return C.meta || {}; }
function saveG(m, meta) { try { localStorage.setItem(GKEY, JSON.stringify(m)); localStorage.setItem(MKEY, JSON.stringify(meta)); } catch (e) {} inval(); emit(); }
function who() { try { return localStorage.getItem("carvolf-name") || "Super Admin"; } catch (e) { return "Super Admin"; } }
function garageOverride(gid, id) { const o = (gMap()[gid] || {})[id]; return typeof o === "boolean" ? o : null; }
function isEnabledForGarage(gid, id) { const o = garageOverride(gid, id); return o === null ? isEnabled(garagePlan(gid), id) : o; }
function setGarageEnabledMany(gids, ids, on) {
  const m = { ...gMap() }, meta = { ...gMeta() }, at = new Date().toISOString(), by = who();
  [].concat(gids).forEach(gid => {
    const cur = { ...(m[gid] || {}) }, plan = garagePlan(gid);
    [].concat(ids).forEach(id => { if (isEnabled(plan, id) === on) delete cur[id]; else cur[id] = on; });
    if (Object.keys(cur).length) { m[gid] = cur; meta[gid] = { at, by }; } else { delete m[gid]; delete meta[gid]; }
  });
  saveG(m, meta);
}
function setGarageEnabled(gid, ids, on) { setGarageEnabledMany([gid], ids, on); }
function garageCustomCount(gid) { return Object.keys(gMap()[gid] || {}).length; }
function resetGarages(gids) { const m = { ...gMap() }, meta = { ...gMeta() }; [].concat(gids).forEach(g => { delete m[g]; delete meta[g]; }); saveG(m, meta); }
function resetGarage(gid) { resetGarages([gid]); }
function customised() { const m = gMap(), meta = gMeta(); return Object.keys(m).filter(k => Object.keys(m[k]).length && GIDX.has(k)).map(k => ({ garage: GIDX.get(k), changes: Object.keys(m[k]).length, at: (meta[k] || {}).at || "", by: (meta[k] || {}).by || "—" })); }
function groups(gid) {
  const g = gid || activeGarage();
  return get().map(c => ({ label: c.name, options: c.services.filter(s => isEnabledForGarage(g, s.id)).map(s => s.name) })).filter(x => x.options.length);
}
try { window.addEventListener("storage", inval); } catch (e) {}
function emit() { try { window.dispatchEvent(new CustomEvent("carvolf-services-change")); } catch (e) {} }
function addCategory(name, note) { const l = get(); const id = slug(name) || ("cat-" + Date.now()); if (l.some(c => c.id === id)) return; l.push({ id, name, note: note || "", services: [] }); save(l); return id; }
function addService(catId, name, price, time) { const l = get(); const c = l.find(x => x.id === catId); if (!c) return; const id = catId + "--" + slug(name) + "-" + Date.now().toString(36); const p = Number(price); const pr = p > 0 ? p : defaultPrice(catId, name); c.services.push({ id, name, price: pr, time: String(time || "").trim() || defaultTime(pr) }); save(l); return id; }
function setTime(id, time) { const l = get(); l.forEach(c => c.services.forEach(s => { if (s.id === id) s.time = String(time || "").trim(); })); save(l); }
const PTKEY = "carvolf-service-garage-pt-v1";
function ptMap() { if (C.pt) return C.pt; try { return (C.pt = JSON.parse(localStorage.getItem(PTKEY) || "{}")); } catch (e) { return (C.pt = {}); } }
function savePt(m) { try { localStorage.setItem(PKEY_PT(), JSON.stringify(m)); } catch (e) {} inval(); emit(); }
function PKEY_PT() { return PTKEY; }
function garagePT(gid, id) { return (ptMap()[gid] || {})[id] || null; }
function garagePrice(gid, id, fallback) { const o = garagePT(gid, id); return o && typeof o.price === "number" ? o.price : fallback; }
function garageTime(gid, id, fallback) { const o = garagePT(gid, id); return o && typeof o.time === "string" && o.time ? o.time : fallback; }
function setGaragePT(gids, id, patch) { const m = { ...ptMap() }; [].concat(gids).forEach(g => { const cur = { ...((m[g] || {})[id] || {}) }; if ("price" in patch) cur.price = Math.max(0, Math.round(Number(patch.price) || 0)); if ("time" in patch) cur.time = String(patch.time || "").trim(); m[g] = { ...(m[g] || {}), [id]: cur }; }); savePt(m); }
function resetGaragePT(gids, id) { const m = { ...ptMap() }; [].concat(gids).forEach(g => { if (!m[g]) return; const o = { ...m[g] }; if (id) delete o[id]; else Object.keys(o).forEach(k => delete o[k]); m[g] = o; }); savePt(m); }
function garagePTCount(gid) { return Object.keys(ptMap()[gid] || {}).length; }
function timeOf(name, gid) { const g = gid || activeGarage(); let tm = null; get().forEach(c => c.services.forEach(s => { if (tm === null && s.name === name) tm = garageTime(g, s.id, s.time || null); })); return tm; }
function setPrice(id, price) { const l = get(); const p = Math.max(0, Math.round(Number(price) || 0)); l.forEach(c => c.services.forEach(s => { if (s.id === id) s.price = p; })); save(l); }
function priceOf(name, gid) { const g = gid || activeGarage(); let p = null; get().forEach(c => c.services.forEach(s => { if (p === null && s.name === name) p = garagePrice(g, s.id, s.price); })); return p; }
function renameService(id, name) { const l = get(); l.forEach(c => c.services.forEach(s => { if (s.id === id) s.name = name; })); save(l); }
function renameCategory(id, name, note) { const l = get(); const c = l.find(x => x.id === id); if (!c) return; c.name = name; c.note = note || ""; save(l); }
function moveService(id, catId) { const l = get(); let sv = null; l.forEach(c => { const i = c.services.findIndex(s => s.id === id); if (i >= 0 && c.id !== catId) sv = c.services.splice(i, 1)[0]; }); const to = l.find(c => c.id === catId); if (sv && to) { to.services.push(sv); save(l); } }
function reorderService(id, toId) { if (!id || !toId || id === toId) return; const l = get(); const c = l.find(c => c.services.some(s => s.id === id)); if (!c || !c.services.some(s => s.id === toId)) return; const from = c.services.findIndex(s => s.id === id); const [sv] = c.services.splice(from, 1); const to = c.services.findIndex(s => s.id === toId); c.services.splice(from <= to ? to + 1 : to, 0, sv); save(l); }
function removeService(id) { const l = get(); l.forEach(c => { c.services = c.services.filter(s => s.id !== id); }); save(l); }
function moveCategory(id, dir) { const l = get(); const i = l.findIndex(c => c.id === id), k = i + dir; if (i < 0 || k < 0 || k >= l.length) return; const [c] = l.splice(i, 1); l.splice(k, 0, c); save(l); }
function reorderCategory(id, toId) { if (!id || !toId || id === toId) return; const l = get(); const i = l.findIndex(c => c.id === id), k = l.findIndex(c => c.id === toId); if (i < 0 || k < 0) return; const [c] = l.splice(i, 1); l.splice(k, 0, c); save(l); }
function removeCategory(id) { save(get().filter(c => c.id !== id)); }
window.cvServices = { moveCategory, reorderCategory, PLANS, GARAGES, STATES, garage, activeGarage, garagePlan, garageOverride, isEnabledForGarage, setGarageEnabled, setGarageEnabledMany, garageCustomCount, resetGarage, resetGarages, customised, get, groups, isEnabled, setEnabled, activePlan, addCategory, addService, setPrice, priceOf, setTime, timeOf, garagePT, garagePrice, garageTime, setGaragePT, resetGaragePT, garagePTCount, renameService, renameCategory, reorderService, moveService, removeService, removeCategory, offMap };
})();
