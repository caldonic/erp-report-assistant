// 產生示範用的模擬 ERP 資料（虛構）。
// 同一份資料輸出兩種格式：js/data.js（網頁用）和 sql/02_sample_data.sql（SQL Server 用），
// 所以網頁上的答案和在 SQL Server 跑 sql/03_reports.sql 的結果會一樣。
//
//   node tools/gen_data.js
//
// 亂數有固定種子，每次產生的資料都一樣。
"use strict";
const fs = require("fs");
const path = require("path");

const TODAY = "2026-12-28"; // 示範資料的「今天」

// ---------------------------------------------------------------- 工具
let seed = 20261228;
function rnd() { // mulberry32
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + (b - a) * rnd();
const int = (a, b) => Math.floor(between(a, b + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const d2n = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
const n2d = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const eom = (n) => { const d = new Date(n * 864e5); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0) / 864e5; };
const ym = (n) => n2d(n).slice(2, 4) + n2d(n).slice(5, 7);
const r0 = (x) => Math.sign(x) * Math.round(Math.abs(x));
// 金額 = 數量 × 單價（單價最多一位小數），用整數算，避免浮點誤差讓 .5 進位跟 SQL Server 不一樣
const money = (qty, price) => r0(qty * Math.round(price * 10) / 10);
const r1 = (x) => Math.round(x * 10) / 10;
const TODAY_N = d2n(TODAY);

// ---------------------------------------------------------------- 主檔
// [代號, 名稱, 地區, 業務, 月結天數, 信用額度, 規模, 折扣, 平均晚付天數, 常買品項]
const CUSTOMERS = [
  ["C001", "鼎峰機械", "北部", "王思妤", 60, 1500000, 3.0, 0.06, 1, ["P-1001", "P-1003", "B-3001", "F-4001", "F-4002", "A-5001", "A-5002"]],
  ["C002", "永駿自動化", "中部", "林家豪", 60, 1200000, 2.6, 0.08, 4, ["P-1001", "P-1004", "B-3003", "B-3004", "F-4002", "A-5001"]],
  ["C003", "立揚電機", "北部", "王思妤", 90, 1000000, 2.0, 0.10, 12, ["B-3001", "B-3003", "S-2001", "S-2004", "F-4003", "F-4004"]],
  ["C004", "協和衛浴設備", "南部", "張雅婷", 60, 800000, 1.8, 0.03, 0, ["P-1005", "S-2002", "S-2003", "F-4003", "A-5003", "A-5004"]],
  ["C005", "恆新家具", "中部", "林家豪", 30, 600000, 1.6, 0.02, 38, ["S-2001", "S-2002", "F-4004", "A-5002", "A-5003", "A-5004"]],
  ["C006", "大川農機", "南部", "張雅婷", 60, 900000, 1.7, 0.04, 85, ["P-1001", "P-1002", "P-1003", "B-3002", "F-4001", "F-4003"]],
  ["C007", "品岳醫材", "北部", "王思妤", 30, 500000, 1.0, 0.00, 0, ["P-1002", "P-1004", "B-3003", "A-5003"]],
  ["C008", "森達車業", "中部", "林家豪", 90, 2500000, 4.2, 0.19, 15, ["P-1001", "P-1002", "P-1003", "S-2003", "S-2004", "F-4001", "F-4002", "F-4003"]],
  ["C009", "光禾照明", "北部", "王思妤", 60, 700000, 1.4, 0.05, 6, ["S-2001", "S-2004", "B-3003", "B-3004", "F-4004"]],
  ["C010", "富群建材", "南部", "張雅婷", 60, 800000, 1.5, 0.07, 55, ["S-2002", "S-2003", "F-4001", "F-4003", "A-5002"]],
  ["C011", "晴川運動器材", "中部", "林家豪", 60, 700000, 1.3, 0.04, 3, ["P-1003", "A-5001", "A-5002", "A-5003", "F-4002"]],
  ["C012", "啟元工具", "北部", "王思妤", 30, 400000, 0.9, 0.00, 0, ["P-1004", "P-1005", "A-5004", "F-4004"]],
];

// [料號, 品名, 類別, 單位, 標準成本, 牌價, 安全庫存, 每行訂購量(min,max), 特性]
const ITEMS = [
  ["P-1001", "傳動軸 φ12×80", "車削件", "個", 38, 58, 600, [80, 400], ""],
  ["P-1002", "襯套 φ20", "車削件", "個", 12, 19, 1500, [200, 1000], ""],
  ["P-1003", "調整螺桿 M16", "車削件", "個", 25, 39, 800, [100, 500], ""],
  ["P-1004", "定位銷 φ8", "車削件", "個", 3.2, 5.5, 4000, [500, 3000], ""],
  ["P-1005", "法蘭接頭 1/2\"", "車削件", "個", 65, 98, 300, [40, 200], ""],
  ["S-2001", "L 型支架 2mm", "沖壓件", "個", 6.5, 10.5, 3000, [500, 2500], ""],
  ["S-2002", "固定片", "沖壓件", "個", 1.8, 3.2, 8000, [1000, 6000], ""],
  ["S-2003", "墊片 M10", "沖壓件", "個", 0.6, 1.1, 20000, [3000, 15000], ""],
  ["S-2004", "彈片", "沖壓件", "個", 2.4, 4.3, 5000, [800, 4000], ""],
  ["S-2005", "鉸鏈片（舊款）", "沖壓件", "個", 4.5, 7.2, 1000, [500, 1500], "slow"],
  ["B-3001", "控制箱外殼 300×200", "鈑金件", "組", 420, 620, 60, [10, 60], ""],
  ["B-3002", "機台護蓋", "鈑金件", "件", 880, 1250, 30, [5, 25], ""],
  ["B-3003", "電源盒", "鈑金件", "件", 160, 245, 150, [20, 120], "low"],
  ["B-3004", "走線槽 1m", "鈑金件", "支", 95, 140, 200, [30, 150], ""],
  ["B-3005", "操作面板（改版前）", "鈑金件", "件", 310, 460, 40, [10, 30], "slow"],
  ["F-4001", "六角螺栓 M8×25", "扣件", "個", 1.1, 1.8, 30000, [5000, 25000], "low"],
  ["F-4002", "內六角螺絲 M6×16", "扣件", "個", 0.9, 1.5, 25000, [4000, 20000], ""],
  ["F-4003", "螺帽 M10", "扣件", "個", 0.5, 0.85, 30000, [5000, 25000], ""],
  ["F-4004", "不鏽鋼鉚釘", "扣件", "個", 0.7, 1.2, 15000, [3000, 12000], ""],
  ["A-5001", "滑軌組 400mm", "組立件", "組", 210, 320, 120, [20, 120], "low"],
  ["A-5002", "調整腳座", "組立件", "組", 48, 75, 400, [50, 400], ""],
  ["A-5003", "把手組", "組立件", "組", 55, 88, 300, [50, 300], ""],
  ["A-5004", "鉸鏈組", "組立件", "組", 36, 58, 400, [80, 400], ""],
  ["A-5005", "客製治具（2025 專案）", "組立件", "組", 1500, 2300, 0, [2, 6], "slow"],
];

const customers = CUSTOMERS.map((c, i) => ({
  CustomerId: i + 1, CustomerCode: c[0], CustomerName: c[1], Region: c[2], SalesRep: c[3],
  PaymentTermDays: c[4], CreditLimit: c[5], _size: c[6], _disc: c[7], _late: c[8], _prefs: c[9],
}));
const items = ITEMS.map((it, i) => ({
  ItemId: i + 1, ItemCode: it[0], ItemName: it[1], Category: it[2], Unit: it[3],
  StdCost: it[4], ListPrice: it[5], SafetyStock: it[6], _lot: it[7], _flag: it[8],
}));
const itemByCode = Object.fromEntries(items.map((i) => [i.ItemCode, i]));

// ---------------------------------------------------------------- 訂單
const orders = [], orderLines = [], shipments = [], shipLines = [];
const seq = {};
const nextNo = (prefix, n) => { const k = prefix + ym(n); seq[k] = (seq[k] || 0) + 1; return k + "-" + String(seq[k]).padStart(4, "0"); };
const season = [0.85, 0.55, 1.0, 1.0, 1.05, 1.0, 0.95, 1.0, 1.05, 1.1, 1.15, 1.1];

const plannedShips = []; // 先排好每張訂單的出貨，最後依日期編號
// 從 2025 年 12 月開始下單，2026 年 1 月才會有正常的出貨量
for (let m = -1; m < 12; m++) {
  const first = m < 0 ? d2n("2025-12-01") : d2n(`2026-${String(m + 1).padStart(2, "0")}-01`);
  const last = Math.min(eom(first), TODAY_N);
  for (const c of customers) {
    const n = Math.max(0, Math.round(c._size * season[(m + 12) % 12] * between(0.7, 1.3)));
    for (let k = 0; k < n; k++) {
      const od = int(first, last);
      const due = od + int(14, 35);
      const o = { OrderId: 0, OrderNo: "", CustomerId: c.CustomerId, OrderDate: od, DueDate: due, Status: "" };
      const nLines = int(1, Math.min(4, c._prefs.length));
      const chosen = [...c._prefs].sort(() => rnd() - 0.5).slice(0, nLines);
      const lines = chosen.map((code, li) => {
        const it = itemByCode[code];
        const qty = roundQty(between(it._lot[0], it._lot[1]) * (0.6 + c._size / 5));
        const price = r1(it.ListPrice * (1 - c._disc) * between(0.97, 1.03));
        return { OrderId: 0, LineNum: li + 1, ItemId: it.ItemId, Qty: qty, UnitPrice: price, Amount: money(qty, price) };
      });
      // 停產或舊款的料，只在年初偶爾出現
      if (m >= 0 && m <= 2 && rnd() < 0.18) {
        const slow = pick(items.filter((i) => i._flag === "slow"));
        const qty = roundQty(between(slow._lot[0], slow._lot[1]) * 0.5) || 1;
        const price = r1(slow.ListPrice * (1 - c._disc));
        lines.push({ OrderId: 0, LineNum: lines.length + 1, ItemId: slow.ItemId, Qty: qty, UnitPrice: price, Amount: money(qty, price) });
      }
      o._lines = lines;
      orders.push(o);
      orderLines.push(...lines);
      // 出貨：大多在交期前後一週，少數拖很久；三成分兩批出
      let off = int(-6, 7);
      if (rnd() < 0.11) off = int(10, 28);
      let sd = Math.max(od + 3, due + off);
      const split = rnd() < 0.3;
      const parts = split ? [[sd, 0.6], [sd + int(7, 20), 1]] : [[sd, 1]];
      let doneRatio = 0;
      for (const [day, upto] of parts) {
        if (day > TODAY_N) break;
        plannedShips.push({ day, order: o, from: doneRatio, to: upto });
        doneRatio = upto;
      }
      o._shippedRatio = doneRatio;
    }
  }
}
function roundQty(q) {
  if (q >= 2000) return Math.round(q / 500) * 500;
  if (q >= 200) return Math.round(q / 50) * 50;
  if (q >= 20) return Math.round(q / 5) * 5;
  return Math.max(1, Math.round(q));
}

orders.sort((a, b) => a.OrderDate - b.OrderDate || a.CustomerId - b.CustomerId);
orders.forEach((o, i) => {
  o.OrderId = i + 1;
  o.OrderNo = nextNo("SO", o.OrderDate);
  o._lines.forEach((l) => (l.OrderId = o.OrderId));
  o.Status = o._shippedRatio >= 1 ? "已結案" : o._shippedRatio > 0 ? "部分出貨" : "未出貨";
});
orderLines.sort((a, b) => a.OrderId - b.OrderId || a.LineNum - b.LineNum);

plannedShips.sort((a, b) => a.day - b.day || a.order.OrderId - b.order.OrderId);
plannedShips.forEach((p, i) => {
  const s = { ShipmentId: i + 1, ShipmentNo: nextNo("SH", p.day), OrderId: p.order.OrderId, CustomerId: p.order.CustomerId, ShipDate: p.day };
  shipments.push(s);
  let ln = 0;
  for (const l of p.order._lines) {
    const it = items[l.ItemId - 1];
    const qty = Math.round(l.Qty * p.to) - Math.round(l.Qty * p.from);
    if (qty <= 0) continue;
    shipLines.push({ ShipmentId: s.ShipmentId, LineNum: ++ln, OrderId: l.OrderId, OrderLineNum: l.LineNum, ItemId: l.ItemId,
      Qty: qty, UnitPrice: l.UnitPrice, Amount: money(qty, l.UnitPrice), UnitCost: it.StdCost, CostAmount: money(qty, it.StdCost) });
  }
});

// ---------------------------------------------------------------- 庫存（每月月底 + 今天）
const snapDays = [d2n("2025-12-31")];
for (let m = 1; m <= 11; m++) snapDays.push(eom(d2n(`2026-${String(m).padStart(2, "0")}-01`)));
snapDays.push(TODAY_N);
const snapshots = [];
const shipDayOf = Object.fromEntries(shipments.map((s) => [s.ShipmentId, s.ShipDate]));
const shippedIn = (itemId, a, b) => shipLines.filter((l) => l.ItemId === itemId && shipDayOf[l.ShipmentId] > a && shipDayOf[l.ShipmentId] <= b).reduce((t, l) => t + l.Qty, 0);
for (const it of items) {
  const yearQty = shippedIn(it.ItemId, snapDays[0], TODAY_N);
  const avgMonth = yearQty / 12;
  let qty;
  if (it._flag === "slow") qty = it.ItemCode === "A-5005" ? 38 : roundQty(it.SafetyStock * between(5, 8));
  else qty = roundQty(it.SafetyStock + avgMonth * between(0.9, 1.2));
  snapshots.push({ SnapshotDate: snapDays[0], ItemId: it.ItemId, QtyOnHand: qty });
  for (let k = 1; k < snapDays.length; k++) {
    const out = shippedIn(it.ItemId, snapDays[k - 1], snapDays[k]);
    let target;
    if (it._flag === "slow") target = 0; // 不再生產
    else if (it._flag === "low" && k === snapDays.length - 1) target = Math.round(it.SafetyStock * between(0.35, 0.6));
    else target = it.SafetyStock + avgMonth * between(0.6, 1.1);
    // 月底庫存不夠目標量就補到目標量（生產入庫）
    qty = Math.max(0, qty - out);
    if (it._flag !== "slow" && qty < target) qty = Math.max(qty, roundQty(target));
    snapshots.push({ SnapshotDate: snapDays[k], ItemId: it.ItemId, QtyOnHand: qty });
  }
}

// ---------------------------------------------------------------- 應收（每次出貨開一張，月結）
const invoices = [], receipts = [];
for (const s of shipments) {
  const c = customers[s.CustomerId - 1];
  const amt = shipLines.filter((l) => l.ShipmentId === s.ShipmentId).reduce((t, l) => t + l.Amount, 0);
  const tax = r0(amt * 5 / 100);
  const inv = { InvoiceId: invoices.length + 1, InvoiceNo: nextNo("AR", s.ShipDate), CustomerId: s.CustomerId, ShipmentId: s.ShipmentId,
    InvoiceDate: s.ShipDate, DueDate: eom(s.ShipDate) + c.PaymentTermDays, Amount: amt, Tax: tax, Total: amt + tax };
  invoices.push(inv);
  let late = c._late === 0 ? int(-3, 2) : Math.max(0, Math.round(c._late + between(-8, 12)));
  const payDay = inv.DueDate + late;
  if (payDay > TODAY_N) continue;
  if (c._late >= 50 && rnd() < 0.35) { // 常拖款的客戶有時只付一半
    const half = Math.round(inv.Total / 2);
    receipts.push({ InvoiceId: inv.InvoiceId, ReceiptDate: payDay, Amount: half });
    if (payDay + 40 <= TODAY_N) receipts.push({ InvoiceId: inv.InvoiceId, ReceiptDate: payDay + 40, Amount: inv.Total - half });
  } else receipts.push({ InvoiceId: inv.InvoiceId, ReceiptDate: payDay, Amount: inv.Total });
}
receipts.sort((a, b) => a.ReceiptDate - b.ReceiptDate || a.InvoiceId - b.InvoiceId);
receipts.forEach((r, i) => (r.ReceiptId = i + 1));

// ---------------------------------------------------------------- 輸出
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith("_")));
const DATE_COLS = new Set(["OrderDate", "DueDate", "ShipDate", "SnapshotDate", "InvoiceDate", "ReceiptDate"]);
function table(rows, cols) {
  return { columns: cols, rows: rows.map((r) => cols.map((c) => (DATE_COLS.has(c) ? n2d(r[c]) : r[c]))) };
}
const T = {
  Customers: table(customers.map(strip), ["CustomerId", "CustomerCode", "CustomerName", "Region", "SalesRep", "PaymentTermDays", "CreditLimit"]),
  Items: table(items.map(strip), ["ItemId", "ItemCode", "ItemName", "Category", "Unit", "StdCost", "ListPrice", "SafetyStock"]),
  SalesOrders: table(orders.map(strip), ["OrderId", "OrderNo", "CustomerId", "OrderDate", "DueDate", "Status"]),
  SalesOrderLines: table(orderLines, ["OrderId", "LineNum", "ItemId", "Qty", "UnitPrice", "Amount"]),
  Shipments: table(shipments, ["ShipmentId", "ShipmentNo", "OrderId", "CustomerId", "ShipDate"]),
  ShipmentLines: table(shipLines, ["ShipmentId", "LineNum", "OrderId", "OrderLineNum", "ItemId", "Qty", "UnitPrice", "Amount", "UnitCost", "CostAmount"]),
  InventorySnapshots: table(snapshots, ["SnapshotDate", "ItemId", "QtyOnHand"]),
  ARInvoices: table(invoices, ["InvoiceId", "InvoiceNo", "CustomerId", "ShipmentId", "InvoiceDate", "DueDate", "Amount", "Tax", "Total"]),
  ARReceipts: table(receipts, ["ReceiptId", "InvoiceId", "ReceiptDate", "Amount"]),
};

const root = path.join(__dirname, "..");
const js = "// 由 tools/gen_data.js 產生，請不要手改。示範資料，公司、客戶、品項和金額都是虛構的。\n" +
  "(function (g) {\n  var ERP_DATA = " + JSON.stringify({ today: TODAY, company: "晟禾精密五金（虛構）", tables: T }) + ";\n" +
  "  if (typeof module !== \"undefined\" && module.exports) module.exports = ERP_DATA; else g.ERP_DATA = ERP_DATA;\n" +
  "})(typeof window !== \"undefined\" ? window : globalThis);\n";
fs.writeFileSync(path.join(root, "js", "data.js"), js);

const sqlVal = (v, col) => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  if (DATE_COLS.has(col)) return `'${v}'`;
  return "N'" + String(v).replace(/'/g, "''") + "'";
};
let sql = "-- 由 tools/gen_data.js 產生，請不要手改。示範資料，公司、客戶、品項和金額都是虛構的。\n" +
  "-- 先跑 01_schema.sql 建表，再跑這支。資料的「今天」是 " + TODAY + "。\nSET NOCOUNT ON;\n";
for (const [name, t] of Object.entries(T)) {
  sql += `\n-- ${name}：${t.rows.length} 筆\n`;
  for (let i = 0; i < t.rows.length; i += 500) {
    const chunk = t.rows.slice(i, i + 500);
    sql += `INSERT INTO dbo.${name} (${t.columns.join(", ")}) VALUES\n` +
      chunk.map((r) => "(" + r.map((v, j) => sqlVal(v, t.columns[j])).join(", ") + ")").join(",\n") + ";\n";
  }
}
fs.writeFileSync(path.join(root, "sql", "02_sample_data.sql"), sql);

for (const [name, t] of Object.entries(T)) console.log(name.padEnd(20), t.rows.length);
