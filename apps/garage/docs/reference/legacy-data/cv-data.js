/* CarVolf: live data layer. Modules publish their current records; dashboards/reports compute from them. */
(function () {
  if (window.cvStats) return;
  const P = "carvolf-data-";
  const J = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
  window.cvData = n => { const v = J(P + n, null); return Array.isArray(v) ? v : null; };
  window.cvPublish = (n, list) => {
    let s; try { s = JSON.stringify(list || []); } catch (e) { return; }
    try { if (localStorage.getItem(P + n) === s) return; localStorage.setItem(P + n, s); } catch (e) { return; }
    window.dispatchEvent(new CustomEvent("carvolf-data-change", { detail: n }));
  };
  window.CV_DATA_EVENTS = ["carvolf-data-change", "carvolf-invoices-change", "carvolf-jobs-change", "carvolf-intake-change", "carvolf-inventory-change", "carvolf-tenants-change", "carvolf-garage-change", "storage"];
  window.cvSubscribe = fn => { window.CV_DATA_EVENTS.forEach(e => window.addEventListener(e, fn)); return () => window.CV_DATA_EVENTS.forEach(e => window.removeEventListener(e, fn)); };

  /* plan limits (match Super Admin plan features) */
  const LIMITS = { starter: { staff: 6, branches: 1 }, professional: { staff: 15, branches: 1 }, business: { staff: 50, branches: 5 }, enterprise: { staff: Infinity, branches: Infinity }, carvolf: { staff: Infinity, branches: Infinity } };
  window.cvPlanKey = () => { try { return localStorage.getItem("carvolf-active-plan") || "carvolf"; } catch (e) { return "carvolf"; } };
  window.cvPlanLimit = what => (LIMITS[window.cvPlanKey()] || LIMITS.carvolf)[what];
  window.cvPlanLabel = () => ({ carvolf: "CarVolf", starter: "Starter", professional: "Professional", business: "Business", enterprise: "Enterprise" })[window.cvPlanKey()] || "CarVolf";

  /* parsing helpers */
  const num = v => typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9.\-]/g, "")) || 0;
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function parseDate(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return v > 1e11 ? v : null;
    const s = String(v).trim(), now = new Date(), day = 864e5;
    const tm = s.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
    const withTime = d => { if (tm) { let h = +tm[1] % 12; if (/pm/i.test(tm[3] || "")) h += 12; if (!tm[3]) h = +tm[1]; d.setHours(h, +tm[2], 0, 0); } return d.getTime(); };
    if (/^today|^just now/i.test(s)) return withTime(new Date());
    if (/^yesterday/i.test(s)) return withTime(new Date(now.getTime() - day));
    let m = s.match(/(\d+)\s*(min|hr|hour|day|week|month)s?\s*ago/i);
    if (m) { const u = { min: 6e4, hr: 36e5, hour: 36e5, day, week: 7 * day, month: 30 * day }[m[2].toLowerCase()]; return now.getTime() - +m[1] * u; }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
    m = s.match(/(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*[\s,-]*(\d{4})?/);
    if (m && MON[m[2].toLowerCase()] != null) { const d = new Date(m[3] ? +m[3] : now.getFullYear(), MON[m[2].toLowerCase()], +m[1]); if (!m[3] && d.getTime() > now.getTime() + day) d.setFullYear(d.getFullYear() - 1); return withTime(d); }
    m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime();
    return null;
  }
  const tsOf = (r, ...fields) => { for (const f of ["ts", "createdTs", ...fields]) { const t = parseDate(r && r[f]); if (t) return t; } return null; };
  window.cvParseDate = parseDate;

  /* ranges */
  const RANGES = [["all", "All Time"], ["today", "Today"], ["7d", "Last 7 Days"], ["30d", "Last 30 Days"], ["month", "This Month"], ["year", "This Year"]];
  window.CV_RANGES = RANGES;
  function rangeBounds(key) {
    const now = new Date(), end = now.getTime(), d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    if (key === "today") return [d0.getTime(), end, d0.getTime() - 864e5];
    if (key === "7d") return [end - 7 * 864e5, end, end - 14 * 864e5];
    if (key === "30d") return [end - 30 * 864e5, end, end - 60 * 864e5];
    if (key === "month") { const s = new Date(now.getFullYear(), now.getMonth(), 1).getTime(); return [s, end, new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime()]; }
    if (key === "year") { const s = new Date(now.getFullYear(), 0, 1).getTime(); return [s, end, new Date(now.getFullYear() - 1, 0, 1).getTime()]; }
    return null;
  }
  window.cvRangeKey = () => { try { return localStorage.getItem("carvolf-range") || "all"; } catch (e) { return "all"; } };
  window.cvSetRange = k => { try { localStorage.setItem("carvolf-range", k); } catch (e) {} window.dispatchEvent(new CustomEvent("carvolf-data-change", { detail: "range" })); };

  /* raw sources */
  const ACTIVE_WO = ["In Progress", "Awaiting Parts", "Awaiting QC", "Paused", "QC Failed"];
  function workOrders() {
    const ov = J("carvolf_wo_status_v1", {}), ex = J("carvolf_extra_work_orders_v1", []), tm = J("carvolf_wo_times_v1", {});
    const exMap = new Map(ex.map(o => [o.id, o]));
    const pub = window.cvData("workorders");
    const base = pub ? pub.slice() : [];
    ex.forEach(o => { if (!base.some(x => x.id === o.id)) base.unshift({ ...o, extra: true }); });
    return base.map(o => { const e = exMap.get(o.id); const st = e ? e.status : (ov[o.id] || o.status); return { ...o, ...(e ? { parts: e.parts || o.parts, tasks: e.tasks || o.tasks, engineer: e.engineer || o.engineer } : {}), status: st, completedAt: (tm[o.id] || {}).completedAt || o.completedAt || null }; });
  }
  window.cvSetWoStatus = function (id, status, patch) {
    try {
      const ex = J("carvolf_extra_work_orders_v1", []); const i = ex.findIndex(o => o.id === id);
      if (i >= 0) { ex[i] = { ...ex[i], ...(patch || {}), status }; localStorage.setItem("carvolf_extra_work_orders_v1", JSON.stringify(ex)); }
      const ov = J("carvolf_wo_status_v1", {}); ov[id] = status; localStorage.setItem("carvolf_wo_status_v1", JSON.stringify(ov));
      const tm = J("carvolf_wo_times_v1", {}); const t = tm[id] || {}; if (/Completed|Delivered/.test(status)) { if (!t.completedAt) t.completedAt = Date.now(); } else delete t.completedAt; tm[id] = t; localStorage.setItem("carvolf_wo_times_v1", JSON.stringify(tm));
      const pub = window.cvData("workorders"); if (pub) { const o = pub.find(x => x.id === id); if (o && /Completed|Delivered/.test(status)) window.cvConsumeParts(id, (i >= 0 ? ex[i].parts : o.parts) || []); window.cvPublish("workorders", pub.map(x => x.id === id ? { ...x, status, completedAt: t.completedAt || null } : x)); }
    } catch (e) {}
    window.dispatchEvent(new Event("carvolf-jobs-change"));
  };
  /* deduct stock once when a service order completes */
  window.cvConsumeParts = function (woId, list) {
    if (!woId || !list || !list.length) return;
    const done = J("carvolf-wo-consumed", {}); if (done[woId]) return;
    let inv = J("carvolf-inventory-parts-v1", null); if (!Array.isArray(inv)) inv = window.cvData("inventory"); if (!Array.isArray(inv)) return;
    const norm = x => String(x || "").toLowerCase().trim();
    let changed = false;
    const moves = J("carvolf-stock-moves", []);
    list.forEach(p => { const q = Number(p.qty) || 1; const it = inv.find(x => (p.sku && norm(x.no) === norm(p.sku)) || norm(x.name) === norm(p.name)); if (it) { it.qty = Math.max(0, (Number(it.qty) || 0) - q); changed = true; moves.unshift({ ts: Date.now(), ref: woId, part: it.name, qty: -q }); } });
    try { localStorage.setItem("carvolf-stock-moves", JSON.stringify(moves.slice(0, 200))); } catch (e) {}
    done[woId] = Date.now();
    try { localStorage.setItem("carvolf-wo-consumed", JSON.stringify(done)); if (changed) localStorage.setItem("carvolf-inventory-parts-v1", JSON.stringify(inv)); } catch (e) {}
    if (changed) window.dispatchEvent(new Event("carvolf-inventory-change"));
  };
  function invoices() {
    const pub = window.cvData("invoices") || [];
    const store = window.cvInvoices ? window.cvInvoices.load() : J("carvolf_invoices_v1", []);
    const map = new Map(); pub.forEach(i => map.set(i.no, i)); store.forEach(i => map.set(i.no, { ...(map.get(i.no) || {}), ...i }));
    const txns = window.cvData("payments") || [];
    return [...map.values()].map(i => {
      const total = num(i.total != null ? i.total : i.amount);
      const paid = i.paidAmt != null ? num(i.paidAmt) : (i.status === "Paid" ? total : i.status === "Partial" ? num(i.paid) : 0);
      const tx = txns.find(t => t.invoice === i.no);
      const pays = (i.payments || []).filter(p => p.mode !== "Pay Later");
      const payTs = pays.length ? parseDate(pays[pays.length - 1].at) : null;
      const ts = tsOf(i, "date", "createdAt", "issued") || payTs || (tx ? parseDate(tx.date) : null);
      return { ...i, total, paid, due: Math.max(0, total - paid), ts, paidTs: payTs || (tx ? parseDate(tx.date) : null) || ts };
    });
  }
  const intake = () => (window.cvIntake ? window.cvIntake.load() : Object.values(J("carvolf_intake_v1", {})));
  const staff = () => { const s = J("carvolf-staff", null); return Array.isArray(s) ? s : (window.cvData("staff") || []); };
  const parts = () => { const p = J("carvolf-inventory-parts-v1", null); return Array.isArray(p) ? p : (window.cvData("inventory") || []); };
  const customers = () => window.cvData("customers") || [];
  const branches = () => window.cvData("branches") || [];
  const txns = () => window.cvData("payments") || [];
  const feedback = () => window.cvData("feedback") || [];
  window.cvSources = { workOrders, invoices, intake, staff, parts, customers, branches, txns, feedback };

  const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");
  const inrShort = n => n >= 1e7 ? "₹" + (n / 1e7).toFixed(1) + "Cr" : n >= 1e5 ? "₹" + (n / 1e5).toFixed(1) + "L" : n >= 1e3 ? "₹" + (n / 1e3).toFixed(1) + "K" : inr(n);
  window.cvINR = inr; window.cvINRShort = inrShort;
  const isEngineer = s => /engineer|technician|mechanic|detailer|painter|electrician/i.test(s.role || "") && !s.isDriver;

  const hashId = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return "n" + h.toString(36); };
  const ICON = { payment: "credit-card", invoice: "receipt", intake: "car-front", rwr: "undo-2", wo: "check-check", qc: "clipboard-check", stock: "package" };
  window.cvNotifications = function () {
    const st = window.cvStats("all"), read = J("carvolf-notif-read", {});
    return st.activity.slice(0, 60).map(a => { const id = hashId(a.kind + "|" + a.text); return { id, ts: a.ts, kind: a.kind, tone: a.tone, icon: ICON[a.kind] || "bell", text: a.text, unread: !read[id] }; });
  };
  window.cvMarkRead = ids => { const r = J("carvolf-notif-read", {}); ids.forEach(i => r[i] = 1); try { localStorage.setItem("carvolf-notif-read", JSON.stringify(r)); } catch (e) {} window.dispatchEvent(new CustomEvent("carvolf-data-change", { detail: "notif" })); };
  window.cvStats = function (rangeKey) {
    const rk = rangeKey || window.cvRangeKey(), b = rangeBounds(rk);
    const inR = t => !b || (t != null && t >= b[0] && t <= b[1]);
    const inPrev = t => b && t != null && t >= b[2] && t < b[0];
    const wos = workOrders(), inv = invoices(), ik = intake(), st = staff(), pt = parts(), cu = customers(), br = branches(), tx = txns(), fb = feedback();
    const woTs = o => tsOf(o, "completedAt", "created", "date");
    const wosR = wos.filter(o => inR(woTs(o)));
    const invR = inv.filter(i => inR(i.paidTs));
    const revenue = invR.reduce((a, i) => a + i.paid, 0);
    const prevRevenue = b ? inv.filter(i => inPrev(i.paidTs)).reduce((a, i) => a + i.paid, 0) : 0;
    const active = wos.filter(o => ACTIVE_WO.includes(o.status));
    const completed = wosR.filter(o => /Completed|Delivered/.test(o.status || ""));
    const dl = J("carvolf_deliveries_v1", {});
    const ready = wos.filter(o => o.status === "Completed" && !/Delivered|Handed/i.test((dl[o.id] || {}).stage || ""));
    const inShop = ik.filter(j => /Checked In|Inspection|Estimate/.test(j.status || ""));
    const regOf = v => { const m = String(v || "").match(/\(([^)]+)\)/); return m ? m[1] : String(v || ""); };
    const shopRegs = new Set([...active.map(o => regOf(o.vehicle)), ...ready.map(o => regOf(o.vehicle)), ...inShop.map(j => j.reg || j.vehicle)].filter(Boolean));
    const pendingInv = inv.filter(i => i.due > 0);
    const pendingAmt = pendingInv.reduce((a, i) => a + i.due, 0);

    /* revenue trend: last 6 months */
    const now = new Date(), months = [];
    for (let k = 5; k >= 0; k--) { const d = new Date(now.getFullYear(), now.getMonth() - k, 1); months.push({ s: d.getTime(), e: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(), m: d.toLocaleString("en-US", { month: "short" }), v: 0 }); }
    inv.forEach(i => { const mo = months.find(x => i.paidTs != null && i.paidTs >= x.s && i.paidTs < x.e); if (mo) mo.v += i.paid; });
    if (!(window.cvClean && window.cvClean())) { const DEMO = [42500, 51200, 47800, 58400, 63100, 69000]; months.forEach((m, i) => { if (!m.v) m.v = DEMO[i]; }); }

    /* status donut */
    const cnt = f => wosR.filter(f).length;
    const status = [
      { label: "In Progress", value: cnt(o => o.status === "In Progress"), color: "#1C70D4" },
      { label: "Completed", value: cnt(o => /Completed|Delivered/.test(o.status || "")), color: "#34A853" },
      { label: "Waiting", value: cnt(o => /Awaiting|Paused|QC Failed/.test(o.status || "")), color: "#FBA715" },
      { label: "Checked In", value: inShop.filter(j => inR(tsOf(j, "checkedInAt"))).length, color: "#CDCDD6" }];

    /* activity feed */
    const ev = [];
    inv.forEach(i => { (i.payments || []).filter(p => p.mode !== "Pay Later").forEach(p => ev.push({ ts: parseDate(p.at), text: "Payment received of " + inr(num(p.amt)) + " from " + (i.customer || "customer") + " · " + i.no, tone: "success", kind: "payment" })); if (!(i.payments || []).length && i.status === "Paid") ev.push({ ts: i.paidTs, text: "Invoice " + i.no + " paid by " + (i.customer || "customer") + " (" + inr(i.total) + ")", tone: "success", kind: "payment" }); });
    inv.filter(i => i.due > 0).forEach(i => ev.push({ ts: i.ts, text: "Invoice " + i.no + " raised for " + (i.customer || "customer") + " · " + inr(i.due) + " due", tone: "warning", kind: "invoice" }));
    ik.forEach(j => { const t = tsOf(j, "checkedInAt"); ev.push({ ts: t, text: "Vehicle checked in - " + j.vehicle + (j.reg ? " (" + j.reg + ")" : ""), tone: "info", kind: "intake" }); if (j.status === "RWR") ev.push({ ts: parseDate(j.rwrAt) || j.rwrTs || t, text: "Returned without repair - " + j.vehicle + " (" + (j.rwrReason || "no reason") + ")", tone: "error", kind: "rwr" }); });
    wos.forEach(o => { const t = woTs(o); if (/Completed|Delivered/.test(o.status || "")) ev.push({ ts: tsOf(o, "completedAt") || t, text: "Work order " + o.id + " completed - " + o.vehicle, tone: "success", kind: "wo" }); else if (o.status === "Awaiting QC") ev.push({ ts: t, text: o.id + " sent to Quality Control - " + o.vehicle, tone: "warning", kind: "qc" }); else if (o.extra) ev.push({ ts: t, text: "Job sheet " + o.id + " opened - " + o.vehicle, tone: "info", kind: "wo" }); });
    pt.filter(p => num(p.qty) <= num(p.min || p.reorder || 5)).forEach(p => ev.push({ ts: null, text: "Low stock: " + p.name + " (" + num(p.qty) + " left)", tone: "error", kind: "stock" }));
    const activity = ev.filter(e => inR(e.ts) || (e.ts == null && e.kind === "stock")).sort((a, c) => (c.ts || 0) - (a.ts || 0));

    /* engineers */
    const engMap = new Map();
    st.filter(isEngineer).forEach(s => engMap.set(s.name, { name: s.name, dept: s.department || s.role || "—", rating: num(s.rating) || null, onLeave: s.state === "On Leave", branch: s.branch || "", assigned: 0, done: 0, active: 0 }));
    wos.forEach(o => { const n = o.engineer; if (!n || /unassigned/i.test(n)) return; if (!engMap.has(n)) engMap.set(n, { name: n, dept: "—", rating: null, onLeave: false, branch: "", assigned: 0, done: 0, active: 0 }); const e = engMap.get(n); if (ACTIVE_WO.includes(o.status)) e.active++; if (inR(woTs(o))) { e.assigned++; if (/Completed|Delivered/.test(o.status || "")) e.done++; } });
    const engineers = [...engMap.values()].map(e => ({ ...e, pct: e.assigned ? Math.round(e.done / e.assigned * 100) : 0 }));
    const rated = engineers.filter(e => e.rating);

    /* branches */
    const brList = br.length ? br.map(x => ({ name: x.name, city: x.city || "—", status: x.state || "Active", csat: x.csat })) : [{ name: "Main Workshop", city: "—", status: "Active" }];
    const main = brList[0].name;
    const bOf = r => brList.some(x => x.name === r.branch) ? r.branch : main;
    const branchStats = brList.map(x => {
      const rv = invR.filter(i => bOf(i) === x.name).reduce((a, i) => a + i.paid, 0);
      const jobs = wosR.filter(o => bOf(o) === x.name).length;
      const sf = st.filter(s => bOf(s) === x.name).length;
      return { ...x, revenue: rv, jobs, staff: sf };
    });
    const bays = new Set(wos.map(o => o.bay).filter(v => v && !/unassigned/i.test(v)));
    const baysBusy = new Set(active.map(o => o.bay).filter(v => v && !/unassigned/i.test(v)));
    const engs = engineers.filter(e => !e.onLeave);
    const custInv = {}; inv.forEach(i => { if (i.customer) custInv[i.customer] = (custInv[i.customer] || 0) + 1; });
    const custKeys = Object.keys(custInv);
    const low = pt.filter(p => num(p.qty) <= num(p.min || p.reorder || 5));
    const fbR = fb.map(f => num(f.rating)).filter(Boolean);

    const vehicles = new Set([...wos.map(o => regOf(o.vehicle)), ...ik.map(j => j.reg), ...cu.flatMap(c => (c.vehicles || []).map(v => v.registrationNo || v.reg || v))].filter(x => x && typeof x === "string"));

    return {
      range: rk, rangeLabel: (RANGES.find(r => r[0] === rk) || RANGES[0])[1], hasPrev: !!b,
      revenue, prevRevenue, revenueDelta: b ? (prevRevenue ? Math.round((revenue - prevRevenue) / prevRevenue * 1000) / 10 : null) : null,
      invoicesPaid: invR.filter(i => i.paid > 0).length, invoiceCount: inv.length,
      activeJobs: active.length, awaitingParts: active.filter(o => o.status === "Awaiting Parts").length, awaitingQC: active.filter(o => o.status === "Awaiting QC").length,
      inWorkshop: shopRegs.size, readyForDelivery: ready.length, checkedIn: inShop.length,
      pendingAmt, pendingCount: pendingInv.length, pending: pendingInv.sort((a, c) => (c.ts || 0) - (a.ts || 0)),
      months, status, activity, completedJobs: completed.length, jobsInRange: wosR.length,
      engineers, engineerCount: engineers.length, onLeave: engineers.filter(e => e.onLeave).length,
      avgRating: rated.length ? Math.round(rated.reduce((a, e) => a + e.rating, 0) / rated.length * 10) / 10 : null,
      branchStats, branchCount: brList.length, staffCount: st.length, staffActive: st.filter(s => s.state !== "On Leave").length,
      bayUtil: bays.size ? Math.round(baysBusy.size / bays.size * 100) : 0,
      staffUtil: engs.length ? Math.round(engs.filter(e => e.active > 0).length / engs.length * 100) : 0,
      stockHealth: pt.length ? Math.round((pt.length - low.length) / pt.length * 100) : 0,
      retention: custKeys.length ? Math.round(custKeys.filter(k => custInv[k] > 1).length / custKeys.length * 100) : 0,
      lowStock: low, partsCount: pt.length, stockValue: pt.reduce((a, p) => a + num(p.price) * num(p.qty), 0),
      customerCount: cu.length, vehicleCount: vehicles.size, csat: fbR.length ? Math.round(fbR.reduce((a, x) => a + x, 0) / fbR.length * 10) / 10 : null, feedbackCount: fbR.length,
      rwrCount: ik.filter(j => j.status === "RWR" && inR(parseDate(j.rwrAt) || j.rwrTs)).length,
      txns: tx, workOrders: wos, invoices: inv, intake: ik, staff: st, parts: pt, customers: cu
    };
  };
})();
