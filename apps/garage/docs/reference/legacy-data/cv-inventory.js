/* Shared inventory store: live stock consumption by Service Orders / Job Sheets, stock history and Purchase Orders. */
(function () {
  const PK = "carvolf-inventory-parts-v1", MK = "carvolf-stock-moves", OK = "carvolf-purchase-orders-v1";
  const SEED = [
    { no: "PT-40021", name: "Fully Synth Engine Oil 5W-30 4L", category: "Fluids", price: "₹3,850", qty: 3 },
    { no: "PT-40114", name: "Front Brake Pads Set (OEM Creta)", category: "Brakes", price: "₹3,200", qty: 2 },
    { no: "PT-40255", name: "Oil Filter (Universal K11)", category: "Filters", price: "₹450", qty: 48 },
    { no: "PT-40318", name: "Cabin Air Filter (i20/Venue)", category: "Filters", price: "₹750", qty: 5 },
    { no: "PT-40402", name: "Coolant Concentrate 1L", category: "Fluids", price: "₹520", qty: 4 },
    { no: "PT-40467", name: "Wiper Blade Set 24/16", category: "Body", price: "₹980", qty: 22 },
    { no: "PT-40551", name: "Battery 45Ah (Exide)", category: "Electrical", price: "₹6,400", qty: 9 },
    { no: "PT-40623", name: "Spark Plug Iridium (Set of 4)", category: "Engine", price: "₹2,600", qty: 15 }];
  const rj = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
  const wj = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const num = v => Number(String(v == null ? "" : v).replace(/[^0-9.]/g, "")) || 0;
  const by = () => { try { return localStorage.getItem("carvolf-name") || ""; } catch (e) { return ""; } };

  /* General-service and regularly used parts, by car model and fuel. Merged into stored inventory once. */
  (function seedCatalog() {
    const FLAG = "carvolf-inventory-seed-v3"; if (window.cvClean && window.cvClean()) return; try { if (localStorage.getItem(FLAG)) return; } catch (e) { return; }
    const M = [["Maruti Suzuki", 1, [["Swift", ["Petrol"]], ["Baleno", ["Petrol"]], ["Dzire", ["Petrol", "CNG"]], ["Brezza", ["Petrol"]], ["Ertiga", ["Petrol", "CNG"]], ["Wagon R", ["Petrol", "CNG"]]]],
      ["Hyundai", 1.15, [["Creta", ["Petrol", "Diesel"]], ["i20", ["Petrol"]], ["Venue", ["Petrol"]], ["Verna", ["Petrol"]], ["Grand i10 Nios", ["Petrol"]]]],
      ["Tata Motors", 1.1, [["Nexon", ["Petrol", "Diesel"]], ["Punch", ["Petrol"]], ["Altroz", ["Petrol", "Diesel"]]]],
      ["Kia", 1.25, [["Seltos", ["Petrol", "Diesel"]], ["Sonet", ["Petrol"]]]],
      ["Honda", 1.3, [["City", ["Petrol"]], ["Amaze", ["Petrol"]]]],
      ["Toyota", 1.35, [["Innova Crysta", ["Diesel"]], ["Glanza", ["Petrol"]]]],
      ["Mahindra", 1.2, [["Bolero Neo", ["Diesel"]]]]];
    const r10 = v => Math.round(v / 10) * 10, fmt = v => "₹" + v.toLocaleString("en-IN");
    let seq = 50000, h = 7; const rnd = () => { h = (h * 1103515245 + 12345) & 0x7fffffff; return h; };
    const out = [];
    const add = (make, model, fuel, name, category, brand, base, k, unit) => { const sell = r10(base * k); out.push({ no: "PT-" + (++seq), name, category, brand, price: fmt(sell), mrp: fmt(r10(sell * 1.12)), unit: unit || "Piece", desc: "", sub: "", supplier: brand + " India", supplierPartNo: "", purchasePrice: fmt(r10(sell * 0.72)), tax: "18", qty: rnd() % 31, reorder: 5, location: "", carMake: make, carModel: model, carFuel: fuel, image: "" }); };
    M.forEach(([make, k, models]) => models.forEach(([model, fuels]) => {
      add(make, model, "", "Oil Filter - " + model, "Filters", "Mann-Filter", 280, k);
      add(make, model, "", "Air Filter - " + model, "Filters", "Bosch", 450, k);
      add(make, model, "", "Cabin Air Filter - " + model, "Filters", "Valeo", 650, k);
      add(make, model, "", "Front Brake Pads - " + model, "Brakes", "Brembo", 1900, k, "Set");
      add(make, model, "", "Rear Brake Pads - " + model, "Brakes", "Brembo", 1500, k, "Set");
      fuels.forEach(f => {
        const d = f === "Diesel";
        add(make, model, f, "Engine Oil " + (d ? "5W-40" : "5W-30") + " 3.5L - " + model + " (" + f + ")", "Fluids", d ? "Castrol" : "Mobil", d ? 2900 : 2400, k, "Litre");
        add(make, model, f, (d ? "Glow Plug Set" : f === "CNG" ? "Spark Plug Set (CNG)" : "Spark Plug Set") + " - " + model + " (" + f + ")", "Engine", d ? "Bosch" : "NGK", d ? 2200 : 1100, k, "Set");
        add(make, model, f, "Fuel Filter - " + model + " (" + f + ")", "Filters", "Bosch", d ? 1300 : 700, k);
      });
    }));
    const U = [["Brake Fluid DOT 4 500ml", "Fluids", "Castrol", 380, ""], ["Coolant Premix 1L", "Fluids", "Prestone", 340, ""], ["Windshield Washer Fluid 500ml", "Fluids", "Bosch", 180, ""], ["Engine Oil 10W-30 1L", "Fluids", "Mobil", 520, "Litre"], ["Gear Oil 75W-90 1L", "Fluids", "Castrol", 690, "Litre"], ["Power Steering Fluid 1L", "Fluids", "Castrol", 460, "Litre"], ["Battery 35Ah", "Electrical", "Exide", 4800, ""], ["Battery 60Ah", "Electrical", "Amaron", 7900, ""], ["Headlight Bulb H4", "Electrical", "Philips", 320, ""], ["Fuse Assortment Kit", "Electrical", "Bosch", 260, "Set"], ["Wiper Blade 20 inch", "Body", "Bosch", 360, ""], ["Wiper Blade 24 inch", "Body", "Bosch", 420, ""], ["Drive Belt (Universal)", "Engine", "Gates", 850, ""], ["Radiator Hose Clamp Set", "Engine", "Gates", 220, "Set"], ["Engine Mount Rubber", "Engine", "Bosch", 1250, ""], ["Clutch Cable", "Engine", "Valeo", 640, ""], ["Tyre Valve Cap Set", "Body", "Generic", 90, "Set"], ["Wheel Balancing Weights (Pack)", "Body", "Generic", 280, "Pack"]];
    U.forEach(([name, category, brand, base, unit]) => add("", "", "", name, category, brand, base, 1, unit));
    try { const l = rj(PK, null) || SEED.map(p => ({ ...p })); const have = new Set(l.map(p => String(p.name).toLowerCase())); out.forEach(p => { if (!have.has(p.name.toLowerCase())) l.push(p); }); wj(PK, l); localStorage.setItem(FLAG, "1"); } catch (e) {}
  })();
  (function seedPOs() {
    const FLAG = "carvolf-po-seed-v1"; if (window.cvClean && window.cvClean()) return; try { if (localStorage.getItem(FLAG)) return; } catch (e) { return; }
    const D = (d, m) => new Date(2026, m || 9, d, 10).getTime();
    const S = [["1028", 21, "Maharashtra Auto Parts", "+91 98765 43210", 12, 32450, "Received", 22, 22, "Vikram"], ["1027", 20, "BOSCH India", "+91 91234 56789", 8, 18760, "Pending", 25, 0, "Rakesh"], ["1026", 18, "Mahindra Genuine Parts", "+91 99887 66554", 15, 56200, "Partially Received", 20, 19, "Ajay"], ["1025", 16, "Tata Motors Parts", "+91 90987 12345", 20, 42300, "Received", 17, 17, "Suresh"], ["1024", 14, "Mobil Lubricants", "+91 98123 45678", 10, 12450, "Received", 15, 15, "Vikram"], ["1023", 12, "SKF Bearings", "+91 78965 43210", 6, 28900, "Pending", 18, 0, "Rakesh"], ["1022", 10, "MANN Filters", "+91 87654 32109", 8, 14780, "Received", 11, 11, "Ajay"], ["1021", 8, "Exide Batteries", "+91 96543 21098", 5, 21500, "Cancelled", 12, 0, "Suresh"], ["1020", 5, "JSW Steel & Auto", "+91 93456 78901", 18, 48250, "Received", 7, 7, "Vikram"], ["1019", 2, "Aisin Auto Parts", "+91 91230 87654", 9, 19480, "Partially Received", 6, 5, "Rakesh"]];
    const l = rj(OK, []); const have = new Set(l.map(x => x.id));
    S.forEach(([no, d, sup, ph, n, amt, st, ex, rc, by]) => { const id = "PO-2026-" + no; if (have.has(id)) return; l.push({ id, type: "stock", ref: "", reason: "Replenishment", supplier: sup, supplierPhone: ph, status: st, createdAt: D(d), expectedAt: D(ex), receivedAt: rc ? D(rc) : 0, by, amount: amt, itemCount: n, lines: [{ name: "Assorted parts", partNo: "", qty: n, taken: 0, short: /Received$/.test(st) && st === "Received" ? 0 : n }] }); });
    wj(OK, l); try { localStorage.setItem(FLAG, "1"); } catch (e) {}
  })();
  const parts = () => { const l = rj(PK, null); return Array.isArray(l) ? l : (window.cvClean && window.cvClean() ? [] : SEED.map(p => ({ ...p }))); };
  const savePartsList = l => { wj(PK, l); window.dispatchEvent(new Event("carvolf-inventory-change")); };
  const move = (ref, part, qty) => { if (!qty) return; const mv = rj(MK, []); mv.unshift({ ts: Date.now(), ref, part, qty, by: by() }); wj(MK, mv.slice(0, 200)); };
  const norm = o => o.lines ? o : { ...o, type: /^WO-/.test(o.ref || "") ? "workorder" : "stock", lines: [{ name: o.part, partNo: o.partNo || "", qty: num(o.qty), taken: 0, short: num(o.qty) }] };
  const cvNum = ref => { try { const g = window.cvGid && window.cvGid.of(ref); return g && window.cvGid.isG(g) ? String(g).replace(/^CVGID-/, "") : ""; } catch (e) { return ""; } };
  const woPoId = (ref, l) => { const k = cvNum(ref), id = k ? "PO-" + k : ""; return id && !l.some(x => x.id === id) ? id : nextId(l); };
  let migrated = false;
  const pos = () => { let l = rj(OK, []); if (!migrated && window.cvGid && l.length) { migrated = true; let ch = false; l.forEach(o => { if (o.type === "workorder" && o.ref) { const k = cvNum(o.ref), id = k ? "PO-" + k : ""; if (id && o.id !== id && !l.some(x => x.id === id)) { o.id = id; ch = true; } } }); if (ch) wj(OK, l); } return l.map(norm); };
  const savePos = l => { wj(OK, l); window.dispatchEvent(new Event("carvolf-po-change")); };
  const nextId = l => { const d = new Date(), mmyy = String(d.getMonth() + 1).padStart(2, "0") + String(d.getFullYear()).slice(-2); let id; do { id = "PO-" + mmyy + "-" + (1000 + Math.floor(Math.random() * 9000)); } while (l.some(x => x.id === id)); return id; };
  const statusOf = po => po.type === "stock" ? (po.status === "Received" ? "Received" : "Ordered") : (po.lines.some(x => num(x.short) > 0) ? "Awaiting Stock" : "Fulfilled");
  // Stock replenishment PO (e.g. from a Low Stock alert)
  function addPart(o) {
    const l = parts(), nm = String(o.name || "").trim(); if (!nm) return null;
    let p = l.find(x => String(x.name).trim().toLowerCase() === nm.toLowerCase()); if (p) return p;
    const max = l.reduce((m, x) => Math.max(m, parseInt(String(x.no || "").replace(/\D/g, ""), 10) || 0), 40000);
    p = { no: "PT-" + (max + 1), name: nm, category: o.category || "General", brand: o.brand || "", price: "₹" + num(o.price).toLocaleString("en-IN"), mrp: "", unit: "Piece", desc: "", sub: "", supplier: "", supplierPartNo: "", purchasePrice: o.purchasePrice || "", tax: "", qty: 0, reorder: 5, location: "", carMake: o.carMake || "", carModel: o.carModel || "", carFuel: o.carFuel || "", image: "" };
    l.push(p); savePartsList(l); return p;
  }
  function createPO(o) {
    const l = pos(), p = parts().find(x => x.name === o.name) || {};
    const open = l.find(x => x.type === "stock" && x.status !== "Received" && x.lines[0].name === o.name);
    if (open) { open.lines[0].qty = num(open.lines[0].qty) + num(o.qty); open.lines[0].short = open.lines[0].qty; savePos(l); return open; }
    const q = Math.max(1, Math.floor(num(o.qty)));
    const po = { id: nextId(l), type: "stock", ref: o.ref || "", reason: o.reason || "", supplier: o.supplier || p.supplier || "", status: "Ordered", createdAt: Date.now(), lines: [{ name: o.name, partNo: p.no || "", qty: q, taken: 0, short: q }] };
    l.unshift(po); savePos(l); return po;
  }
  function createFullPO(o) {
    const l = pos(), po = { id: o.id && !l.some(x => x.id === o.id) ? o.id : nextId(l), type: "stock", ref: o.ref || "", reason: "Manual", gstOn: o.gstOn !== false, supplier: o.supplier, supplierPhone: o.supplierPhone || "", status: o.draft ? "Draft" : "Ordered", createdAt: o.createdAt || Date.now(), expectedAt: o.expectedAt || 0, receivedAt: 0, by: o.by || by(), amount: o.amount, itemCount: o.itemCount, terms: o.terms, payType: o.payType, deliveryTo: o.deliveryTo, notes: o.notes, internalNotes: o.internalNotes, attachments: o.attachments || [], lines: o.lines.map(x => ({ name: x.name, partNo: x.partNo || "", qty: x.qty, taken: 0, short: x.qty, unit: x.unit, discount: x.discount || 0 })) };
    l.unshift(po); savePos(l); return po;
  }
  function updatePO(id, patch) { const l = pos(), po = l.find(x => x.id === id); if (!po) return null; Object.assign(po, patch); savePos(l); return po; }
  function deletePO(id) { const l = pos(), n = l.filter(x => x.id !== id); if (n.length === l.length) return false; savePos(n); return true; }
  function receive(id) {
    const l = pos(), po = l.find(x => x.id === id); if (!po) return;
    const pl = parts();
    if (po.type === "stock") {
      if (po.status === "Received") return;
      po.lines.forEach(ln => { const p = pl.find(x => x.name === ln.name); if (p) p.qty = num(p.qty) + num(ln.qty); move(po.id, ln.name, num(ln.qty)); });
      po.status = "Received"; po.receivedAt = Date.now(); savePartsList(pl);
    } else {
      po.lines.forEach(ln => { const s = num(ln.short); if (s > 0) { move(po.id + " (received)", ln.name, s); move(po.ref, ln.name, -s); ln.taken = num(ln.taken) + s; ln.short = 0; } });
      po.status = "Fulfilled"; po.receivedAt = Date.now();
    }
    savePos(l);
  }
  // Every service order gets its own PO. Parts are consumed from live stock; shortfalls stay on the PO as "short".
  function sync(oldParts, newParts, ref) {
    const tot = l => { const m = {}; (l || []).filter(x => x && x.name).forEach(x => { m[x.name] = (m[x.name] || 0) + (num(x.qty) || 1); }); return m; };
    const a = tot(oldParts), b = tot(newParts), names = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    const pl = parts(), all = pos(); let po = all.find(x => x.type === "workorder" && x.ref === ref); const short = []; let changed = false, poChanged = false;
    if (!po && ref) { po = { id: woPoId(ref, all), type: "workorder", ref, supplier: "", status: "Fulfilled", createdAt: Date.now(), by: by(), lines: [] }; all.unshift(po); poChanged = true; }
    names.forEach(name => {
      const d = (b[name] || 0) - (a[name] || 0), p = pl.find(x => x.name === name); if (!d) return;
      if (!p) { let ln = po.lines.find(x => x.name === name); if (!ln) { ln = { name, partNo: "", qty: 0, taken: 0, short: 0, manual: true }; po.lines.push(ln); } ln.qty = Math.max(0, num(ln.qty) + d); ln.taken = ln.qty; poChanged = true; return; }
      if (!po) { if (d < 0) return; po = { id: woPoId(ref, all), type: "workorder", ref, supplier: "", status: "Fulfilled", createdAt: Date.now(), lines: [] }; all.unshift(po); }
      let ln = po.lines.find(x => x.name === name); if (!ln) { ln = { name, partNo: p.no || "", qty: 0, taken: 0, short: 0 }; po.lines.push(ln); }
      const have = num(p.qty); poChanged = true;
      if (d > 0) { const take = Math.min(have, d), sh = d - take; if (take) { p.qty = have - take; move(ref, name, -take); changed = true; } ln.taken = num(ln.taken) + take; ln.short = num(ln.short) + sh; if (sh > 0) short.push({ name, short: sh }); }
      else { let back = -d; const cut = Math.min(back, num(ln.short)); ln.short = num(ln.short) - cut; back -= cut; const ret = Math.min(back, num(ln.taken)); ln.taken = num(ln.taken) - ret; if (ret > 0) { p.qty = have + ret; move(ref + " (returned)", name, ret); changed = true; } }
      ln.qty = num(ln.taken) + num(ln.short);
    });
    if (po) { po.lines = po.lines.filter(x => num(x.qty) > 0); po.status = statusOf(po); }
    if (changed) savePartsList(pl);
    if (poChanged) savePos(all.map(x => x));
    return { short, po, message: short.length ? short.map(s => s.name + " (short " + s.short + ")").join(", ") + " out of stock — awaiting stock on " + (po ? po.id : "PO") + "." : (po ? "Parts consumed from inventory on " + po.id + "." : "") };
  }
  const openPOs = () => pos().filter(x => !/^(Received|Fulfilled|Cancelled|Draft)$/.test(x.status));
    window.cvInventory = { cvNo: cvNum, woPoId: ref => woPoId(ref, pos()), updatePO, deletePO, nextPoId: () => nextId(pos()), createFullPO, parts, find: n => parts().find(p => p.name === n), stockOf: n => { const p = parts().find(x => x.name === n); return p ? num(p.qty) : 0; }, sync, createPO, addPart, receive, pos, openPOs, poFor: ref => pos().find(x => x.type === "workorder" && x.ref === ref) };
})();
