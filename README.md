# ERP 經營報表

晟禾精密五金的經營報表。直接讀 ERP 資料庫（SQL Server），顯示出貨、毛利、應收帳齡和庫存週轉，可依期間篩選、匯出 Excel。

網址：https://caldonic.github.io/erp-report-assistant/

## 處理的問題

ERP 內建報表格式固定，客戶毛利排名、應收帳齡分組、庫存週轉天數這類報表要另外從 ERP 匯出資料，再用 Excel 整理。這套報表用唯讀帳號查 ERP，數字跟資料庫同步，每張報表附 SQL 供會計或 IT 核對。

## 報表

| 報表 | 內容 |
|---|---|
| 總覽 | 出貨金額、毛利率、逾期應收、庫存金額、低於安全庫存、過交期未出貨，以及待處理事項清單 |
| 客戶毛利 | 各客戶營收、成本、毛利、毛利率；低於全公司平均 5 個百分點以上標紅字 |
| 逾期應收 | 帳齡分組（未到期、1–30、31–60、61–90、90 天以上），各客戶未收金額、最久逾期天數，附逾期帳款明細 |
| 庫存週轉 | 各品項庫存金額、週轉天數，標示呆滯（超過 180 天）和低於安全庫存 |
| 出貨 | 每天或每月出貨金額、出貨明細，與前一段期間比較 |
| 資料查詢 | 輸入問題（例：「上個月哪個客戶毛利率最低？」），回覆答案、圖表、明細和 SQL |

資料查詢用關鍵字比對到 12 支預先定義的查詢（`js/questions.js`），同一個問題換個說法也能對到；對不到時列出相近的常用問題。

## 截圖

| 總覽 | 資料查詢 |
|---|---|
| ![總覽](screenshots/overview.jpg) | ![資料查詢](screenshots/ask.jpg) |

| 逾期應收 | 手機 |
|---|---|
| ![逾期應收](screenshots/ar-aging.jpg) | ![手機畫面](screenshots/mobile.jpg) |

## 功能

- 期間：本月、上個月、本季、今年，或自訂起訖日
- 每張報表可匯出 Excel（.xlsx，數字欄可直接加總）和 CSV
- 表格點表頭排序；手機上表格可左右捲動
- 「檢視 SQL」可複製，直接貼到 SSMS 執行
- 總覽的待處理事項點下去跳到對應報表
- 電腦和手機都能用

## 資料和 SQL

資料表：客戶 12 家、品項 24 項、訂單約 300 張、出貨單 372 張，以及對應的應收、收款和每月庫存快照。資料日期到 2026-12-28。

```
sql/01_schema.sql        建表（客戶、品項、訂單、出貨、庫存快照、應收、收款）
sql/02_sample_data.sql   資料
sql/03_reports.sql       報表和資料查詢用到的 14 支查詢
sql/04_readonly_user.sql 只能 SELECT 的報表帳號
```

在 SQL Server（2016 以上）建立：

```sql
CREATE DATABASE ErpReport;
GO
USE ErpReport;
-- 依序執行 01_schema.sql → 02_sample_data.sql，再打開 03_reports.sql 選一段執行
```

網頁和 SQL 用同一份資料：`tools/gen_data.js` 同時寫出 `js/data.js` 和 `sql/02_sample_data.sql`，網頁上的數字和 SQL Server 跑出來的一樣。

```bash
node tools/gen_data.js    # 重新產生 js/data.js、sql/02_sample_data.sql
node tools/build_sql.js   # 從 js/queries.js 重新產生 sql/03_reports.sql
```

## 權限

- 報表帳號只有 SELECT 權限，另外 DENY INSERT／UPDATE／DELETE／ALTER（`sql/04_readonly_user.sql`）。
- 報表程式放在公司內網，資料不傳到外部主機。
- 接其他 ERP（鼎新、正航、SAP Business One 或自建的 SQL Server 系統）時，改 `js/queries.js` 的資料表和欄位名稱。

## 測試

```bash
node --test                                # 報表規則：帳齡加總、毛利加總、12 個常用問題、Excel 檔格式
pip install sqlglot
node tests/sql_cases.js > /tmp/cases.json
python tests/sql_check.py /tmp/cases.json  # 14 支 SQL 轉到 SQLite 執行，和網頁版逐筆對數字（58 組）
```

## 技術

HTML／CSS／JavaScript（無框架）・SQL Server（T-SQL）・Node.js 測試・Python 對帳工具

```
index.html, styles.css
js/data.js        資料（由 tools/gen_data.js 產生）
js/reports.js     報表計算規則（與 SQL 相同）
js/queries.js     各報表和查詢的 SQL
js/questions.js   問題庫和比對
js/xlsx.js        產生 .xlsx（不用套件）
js/app.js         畫面
```
