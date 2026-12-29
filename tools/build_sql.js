// 從 js/queries.js 產生 sql/03_reports.sql（網頁上看到的 SQL 和這個檔案一模一樣）。
//   node tools/build_sql.js
"use strict";
const fs = require("fs");
const path = require("path");
const { Q, render } = require("../js/queries.js");
const TODAY = "2026-12-28";
const defaults = {
  Start: "2026-12-01", End: TODAY, AsOf: TODAY,
  ThisStart: "2026-12-01", LastStart: "2026-11-01", LastSameDay: "2026-11-28",
};
let out = "-- 報表與資料查詢用到的查詢（SQL Server）。由 tools/build_sql.js 從 js/queries.js 產生，請不要手改。\n" +
  "-- 每一段都可以單獨選取執行。日期參數先填資料的日期（2026-12-28）；排程執行時把 @AsOf 換成 CAST(GETDATE() AS date)。\n" +
  "-- 前提：已執行 01_schema.sql 和 02_sample_data.sql。\n";
for (const id of Object.keys(Q)) {
  const params = Object.fromEntries(Q[id].params.map((p) => [p, defaults[p]]));
  out += "\n\n-- =====================================================================\n" + render(id, params) + "\nGO\n";
}
fs.writeFileSync(path.join(__dirname, "..", "sql", "03_reports.sql"), out);
console.log("sql/03_reports.sql:", Object.keys(Q).length, "支查詢");
