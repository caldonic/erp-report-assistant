-- 實際導入時，報表和「用中文問資料」只用這個帳號連 ERP：
-- 只能 SELECT 指定的資料表，不能新增、修改、刪除，也看不到薪資、人事這類不相關的表。
-- 帳號名稱和密碼請客戶的 IT 自己設定，密碼不要寫進程式或 Git。

USE ErpDemo;  -- 換成客戶 ERP 的資料庫名稱

CREATE LOGIN report_reader WITH PASSWORD = N'請客戶的IT設定一組強密碼', CHECK_POLICY = ON;
CREATE USER report_reader FOR LOGIN report_reader;

-- 只開報表會用到的表（或客戶 IT 先建好的檢視表）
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

-- 用中文問資料時，AI 產生的 SQL 還會先經過程式檢查：只允許單一 SELECT 敘述、
-- 只能查上面這些表、加上 TOP 和逾時限制，才送到資料庫。
