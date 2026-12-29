// 用網頁版（js/reports.js）算出每支 SQL 應該得到的答案，給 tests/sql_check.py 對答案用。
//   node tests/sql_cases.js > /tmp/cases.json
"use strict";
const R = require("../js/reports.js");
const { Q } = require("../js/queries.js");
const db = R.load(require("../js/data.js"));
const pct = (x) => (x === null ? null : Math.round(x * 1000) / 10);

const ranges = [["2026-11-01", "2026-11-30"], ["2026-12-01", "2026-12-28"], ["2026-01-01", "2026-12-28"], ["2026-07-01", "2026-09-30"], ["2026-02-10", "2026-03-15"]];
const days = ["2026-12-28", "2026-09-30", "2026-06-15"];
const cases = [];
const add = (id, params, rows) => cases.push({ id, sql: Q[id].sql, params, rows });

for (const [Start, End] of ranges) {
  const p = { Start, End };
  add("customer_margin", p, R.customerMargin(db, Start, End).map((r) => [r.CustomerCode, r.CustomerName, r.SalesRep, r.Revenue, r.Cost, r.GrossProfit, pct(r.GpPct)]));
  add("shipments", p, R.shipmentList(db, Start, End).map((r) => [r.ShipDate, r.ShipmentNo, r.OrderNo, r.CustomerName, r.Lines, r.Revenue, r.GrossProfit]));
  add("inventory_turnover", p, R.inventoryTurnover(db, Start, End).map((r) => [r.ItemCode, r.ItemName, r.Category, r.QtyOnHand, r.StockValue, r.AvgStockValue, r.Cogs, r.TurnoverDays, r.SafetyStock]));
  add("monthly_trend", p, R.monthlyTrend(db, Start, End).map((r) => [+r.Month.slice(0, 4), +r.Month.slice(5, 7), r.Revenue, r.GrossProfit, pct(r.GpPct)]));
  add("top_customers", p, R.topCustomers(db, Start, End, 5).map((r) => [r.CustomerName, r.SalesRep, r.Revenue, pct(r.Share)]));
  add("rep_ranking", p, R.repRanking(db, Start, End).map((r) => [r.SalesRep, r.Revenue, r.GrossProfit, pct(r.GpPct)]));
  add("category_margin", p, R.categoryMargin(db, Start, End).map((r) => [r.Category, r.Revenue, r.GrossProfit, pct(r.GpPct)]));
  add("payment_days", p, R.paymentDays(db, Start, End).map((r) => [r.CustomerCode, r.CustomerName, r.PaymentTermDays, r.Amount, r.AvgDays, r.AvgLateDays]));
}
for (const AsOf of days) {
  const p = { AsOf };
  add("ar_aging", p, R.arAging(db, AsOf).map((r) => [r.CustomerCode, r.CustomerName, r.B0, r.B1, r.B2, r.B3, r.B4, r.Balance, r.Overdue, r.MaxDays]));
  add("ar_over60", p, R.arOver(db, AsOf, 60).map((r) => [r.CustomerName, r.SalesRep, r.Invoices, r.Amount, r.MaxDays]));
  add("overdue_orders", p, R.overdueOrders(db, AsOf).map((r) => [r.OrderNo, r.CustomerName, r.OrderDate, r.DueDate, r.DaysLate, r.OpenLines, r.OpenAmount]));
  add("low_stock", p, R.lowStock(db, AsOf).map((r) => [r.ItemCode, r.ItemName, r.Unit, r.QtyOnHand, r.SafetyStock, r.Shortage, r.OpenDemand]));
  add("stock_value", p, R.stockValue(db, AsOf).rows.map((r) => [r.ItemCode, r.ItemName, r.Category, r.QtyOnHand, r.StockValue]));
  const ThisStart = R.monthStart(AsOf), LastStart = R.monthStart(R.eomonth(AsOf, -1));
  const lsd = sameDayLastMonth(AsOf);
  const cur = R.shipmentTotal(db, ThisStart, AsOf), last = R.shipmentTotal(db, LastStart, lsd);
  const rows = [];
  if (cur.Shipments) rows.push(["本月", cur.Shipments, cur.Revenue, cur.GrossProfit]);
  if (last.Shipments) rows.push(["上個月同期", last.Shipments, last.Revenue, last.GrossProfit]);
  add("shipment_compare", { ThisStart, AsOf, LastStart, LastSameDay: lsd }, rows);
}
function sameDayLastMonth(d) { // 跟 SQL Server 的 DATEADD(month, -1, d) 一樣：月底不夠就取上個月最後一天
  const end = R.eomonth(d, -1);
  const cand = end.slice(0, 8) + d.slice(8);
  return cand <= end ? cand : end;
}
process.stdout.write(JSON.stringify(cases));
