// node --test tests/
// 檢查報表規則自己對得起來（例如帳齡各欄加起來 = 應收總額），以及 12 個示範問題都答得出來。
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
global.ERP_REPORTS = require("../js/reports.js");
const R = global.ERP_REPORTS;
const data = require("../js/data.js");
const QS = require("../js/questions.js");
const { Q } = require("../js/queries.js");
const X = require("../js/xlsx.js");
const db = R.load(data);
const T = data.today;

test("日期工具跟 SQL Server 一樣", () => {
  assert.equal(R.eomonth("2026-03-15", -1), "2026-02-28");
  assert.equal(R.eomonth("2026-01-01", -1), "2025-12-31");
  assert.equal(R.eomonth("2026-12-28", 0), "2026-12-31");
  assert.equal(R.daysBetween("2026-12-01", "2026-12-28"), 27);
  assert.equal(R.round(-2.5), -3);
  assert.equal(R.money(5, 12.3), 62); // 61.5 → 62，不受浮點誤差影響
});

test("出貨：客戶毛利加總 = 期間總額", () => {
  for (const [s, e] of [["2026-01-01", T], ["2026-11-01", "2026-11-30"], ["2026-12-01", T]]) {
    const t = R.shipmentTotal(db, s, e), rows = R.customerMargin(db, s, e);
    assert.equal(rows.reduce((a, r) => a + r.Revenue, 0), t.Revenue);
    assert.equal(rows.reduce((a, r) => a + r.Cost, 0), t.Cost);
    assert.equal(R.shipmentList(db, s, e).reduce((a, r) => a + r.Revenue, 0), t.Revenue);
    assert.equal(R.shipmentByDay(db, s, e).reduce((a, r) => a + r.Revenue, 0), t.Revenue);
    assert.equal(R.categoryMargin(db, s, e).reduce((a, r) => a + r.Revenue, 0), t.Revenue);
    assert.equal(R.repRanking(db, s, e).reduce((a, r) => a + r.Revenue, 0), t.Revenue);
  }
});

test("每月趨勢加起來 = 全年", () => {
  const y = R.monthlyTrend(db, "2026-01-01", T);
  assert.equal(y.length, 12);
  assert.equal(y.reduce((a, r) => a + r.Revenue, 0), R.shipmentTotal(db, "2026-01-01", T).Revenue);
});

test("應收帳齡：各欄加總 = 未收總額，且等於開立 − 已收", () => {
  for (const d of [T, "2026-09-30", "2026-06-15"]) {
    const rows = R.arAging(db, d);
    for (const r of rows) assert.equal(r.B0 + r.B1 + r.B2 + r.B3 + r.B4, r.Balance);
    const billed = db.ARInvoices.filter((i) => i.InvoiceDate <= d).reduce((a, i) => a + i.Total, 0);
    const paid = db.ARReceipts.filter((r) => r.ReceiptDate <= d).reduce((a, r) => a + r.Amount, 0);
    assert.equal(rows.reduce((a, r) => a + r.Balance, 0), billed - paid);
  }
});

test("收款不會超過應收", () => {
  const paid = {};
  db.ARReceipts.forEach((r) => (paid[r.InvoiceId] = (paid[r.InvoiceId] || 0) + r.Amount));
  for (const i of db.ARInvoices) assert.ok((paid[i.InvoiceId] || 0) <= i.Total, i.InvoiceNo);
});

test("出貨不會超過訂單數量", () => {
  const shipped = {};
  db.ShipmentLines.forEach((l) => { const k = l.OrderId + "-" + l.OrderLineNum; shipped[k] = (shipped[k] || 0) + l.Qty; });
  for (const ol of db.SalesOrderLines) assert.ok((shipped[ol.OrderId + "-" + ol.LineNum] || 0) <= ol.Qty);
});

test("庫存：沒有負數；呆滯和低庫存的示範情境存在", () => {
  for (const s of db.InventorySnapshots) assert.ok(s.QtyOnHand >= 0);
  const inv = R.inventoryTurnover(db, "2026-01-01", T);
  assert.ok(inv.filter((r) => r.Slow).length >= 2);
  assert.ok(R.lowStock(db, T).length >= 1);
});

test("12 個示範問題都認得、都答得出來，SQL 都存在", () => {
  assert.equal(QS.QUESTIONS.length, 12);
  for (const q of QS.QUESTIONS) {
    assert.equal(QS.match(q.text).best.id, q.id, q.text);
    const a = QS.answer(db, q);
    assert.ok(a.answer.length > 10, q.id);
    assert.ok(!/NaN|undefined|Infinity/.test(a.answer), q.id + "：" + a.answer);
    assert.ok(Q[a.query], q.id + " 的 SQL");
    for (const p of Q[a.query].params) assert.ok(a.params[p], q.id + " 少參數 " + p);
    assert.equal(a.chart.labels.length, a.chart.values.length);
  }
});

test("換個說法也認得，不相關的問題不會亂答", () => {
  const cases = {
    "上個月毛利最差的客戶": "low_margin_last_month", "哪家客戶拖款最久": "ar_over_60", "這個月出貨多少": "shipments_this_month",
    "哪些料快沒了": "low_stock", "今年哪些客戶買最多": "top5_customers", "呆滯庫存有哪些": "slow_stock", "每月營收趨勢": "monthly_trend",
    "哪些訂單延遲交貨": "overdue_orders", "業務誰業績最好": "rep_ranking", "哪個產品類別毛利最好": "category_margin",
    "誰付款最慢": "payment_days", "庫存值多少錢": "stock_value",
  };
  for (const [t, id] of Object.entries(cases)) assert.equal((QS.match(t).best || {}).id, id, t);
  for (const t of ["今天天氣如何", "幫我訂便當", ""]) assert.equal(QS.match(t).best, null, t);
});

test("Excel 檔是合法的 ZIP（CRC 正確）", () => {
  const bytes = X.build("測試", "標題", [{ label: "客戶", type: "text" }, { label: "金額", type: "money" }], [["A&B", 1234]]);
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b);
  assert.equal(X.crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("sql/03_reports.sql 跟 js/queries.js 一致", () => {
  const file = fs.readFileSync(path.join(__dirname, "..", "sql", "03_reports.sql"), "utf8");
  for (const id of Object.keys(Q)) assert.ok(file.includes(Q[id].sql), id + "：請跑 node tools/build_sql.js");
});
