-- 報表和資料查詢只用這個帳號連 ERP：
-- 只能 SELECT 指定的資料表，不能新增、修改、刪除，也看不到薪資、人事這類不相關的表。
-- 帳號名稱和密碼由 IT 設定，密碼不要寫進程式或 Git。

USE ErpReport;  -- 換成 ERP 的資料庫名稱

CREATE LOGIN report_reader WITH PASSWORD = N'由IT設定強密碼', CHECK_POLICY = ON;
CREATE USER report_reader FOR LOGIN report_reader;

-- 只開報表會用到的表（或 IT 先建好的檢視表）
GRANT SELECT ON dbo.Customers          TO report_reader;
GRANT SELECT ON dbo.Items              TO report_reader;
GRANT SELECT ON dbo.SalesOrders        TO report_reader;
GRANT SELECT ON dbo.SalesOrderLines    TO report_reader;
GRANT SELECT ON dbo.Shipments          TO report_reader;
GRANT SELECT ON dbo.ShipmentLines      TO report_reader;
GRANT SELECT ON dbo.InventorySnapshots TO report_reader;
GRANT SELECT ON dbo.ARInvoices         TO report_reader;
GRANT SELECT ON dbo.ARReceipts         TO report_reader;

-- 保險：就算之後有人誤加權限，這個帳號也不能寫入
DENY INSERT, UPDATE, DELETE, ALTER ON SCHEMA::dbo TO report_reader;
