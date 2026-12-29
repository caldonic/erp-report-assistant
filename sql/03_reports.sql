-- 報表與資料查詢用到的查詢（SQL Server）。由 tools/build_sql.js 從 js/queries.js 產生，請不要手改。
-- 每一段都可以單獨選取執行。日期參數先填資料的日期（2026-12-28）；排程執行時把 @AsOf 換成 CAST(GETDATE() AS date)。
-- 前提：已執行 01_schema.sql 和 02_sample_data.sql。


-- =====================================================================
-- 客戶毛利排名
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

SELECT c.CustomerCode, c.CustomerName, c.SalesRep,
       SUM(sl.Amount)                     AS Revenue,      -- 銷貨收入（未稅）
       SUM(sl.CostAmount)                 AS Cost,         -- 銷貨成本
       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,
       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct
FROM dbo.ShipmentLines sl
JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
JOIN dbo.Customers c ON c.CustomerId = s.CustomerId
WHERE s.ShipDate BETWEEN @Start AND @End
GROUP BY c.CustomerCode, c.CustomerName, c.SalesRep
ORDER BY GrossProfit DESC, c.CustomerCode;
GO


-- =====================================================================
-- 出貨明細
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

SELECT s.ShipDate, s.ShipmentNo, o.OrderNo, c.CustomerName,
       COUNT(*)                            AS Lines,
       SUM(sl.Amount)                      AS Revenue,
       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit
FROM dbo.ShipmentLines sl
JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
JOIN dbo.SalesOrders o ON o.OrderId = s.OrderId
JOIN dbo.Customers c ON c.CustomerId = s.CustomerId
WHERE s.ShipDate BETWEEN @Start AND @End
GROUP BY s.ShipDate, s.ShipmentNo, o.OrderNo, c.CustomerName
ORDER BY s.ShipDate, s.ShipmentNo;
GO


-- =====================================================================
-- 應收帳齡（逾期應收）
DECLARE @AsOf date = '2026-12-28';

WITH paid AS (  -- 截至當天已收的錢
  SELECT InvoiceId, SUM(Amount) AS Paid
  FROM dbo.ARReceipts
  WHERE ReceiptDate <= @AsOf
  GROUP BY InvoiceId
),
open_inv AS (  -- 還沒收齊的應收
  SELECT i.CustomerId,
         i.Total - ISNULL(p.Paid, 0)      AS Balance,
         DATEDIFF(day, i.DueDate, @AsOf)  AS DaysOverdue
  FROM dbo.ARInvoices i
  LEFT JOIN paid p ON p.InvoiceId = i.InvoiceId
  WHERE i.InvoiceDate <= @AsOf
    AND i.Total - ISNULL(p.Paid, 0) > 0
)
SELECT c.CustomerCode, c.CustomerName,
       SUM(CASE WHEN DaysOverdue <= 0             THEN Balance ELSE 0 END) AS NotDue,
       SUM(CASE WHEN DaysOverdue BETWEEN 1 AND 30  THEN Balance ELSE 0 END) AS Days1_30,
       SUM(CASE WHEN DaysOverdue BETWEEN 31 AND 60 THEN Balance ELSE 0 END) AS Days31_60,
       SUM(CASE WHEN DaysOverdue BETWEEN 61 AND 90 THEN Balance ELSE 0 END) AS Days61_90,
       SUM(CASE WHEN DaysOverdue > 90             THEN Balance ELSE 0 END) AS Over90,
       SUM(Balance)                                                       AS Balance,
       SUM(CASE WHEN DaysOverdue > 0 THEN Balance ELSE 0 END)              AS Overdue,
       MAX(CASE WHEN DaysOverdue > 0 THEN DaysOverdue ELSE 0 END)          AS MaxDaysOverdue
FROM open_inv o
JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
GROUP BY c.CustomerCode, c.CustomerName
ORDER BY Overdue DESC, Balance DESC, c.CustomerCode;
GO


-- =====================================================================
-- 逾期超過 60 天的應收
DECLARE @AsOf date = '2026-12-28';

WITH paid AS (
  SELECT InvoiceId, SUM(Amount) AS Paid
  FROM dbo.ARReceipts
  WHERE ReceiptDate <= @AsOf
  GROUP BY InvoiceId
),
open_inv AS (
  SELECT i.CustomerId, i.InvoiceNo,
         i.Total - ISNULL(p.Paid, 0)      AS Balance,
         DATEDIFF(day, i.DueDate, @AsOf)  AS DaysOverdue
  FROM dbo.ARInvoices i
  LEFT JOIN paid p ON p.InvoiceId = i.InvoiceId
  WHERE i.InvoiceDate <= @AsOf
    AND i.Total - ISNULL(p.Paid, 0) > 0
)
SELECT c.CustomerName, c.SalesRep,
       COUNT(*)         AS Invoices,        -- 幾張
       SUM(o.Balance)   AS Over60Amount,    -- 逾期超過 60 天的金額（含稅）
       MAX(o.DaysOverdue) AS MaxDaysOverdue
FROM open_inv o
JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
WHERE o.DaysOverdue > 60
GROUP BY c.CustomerName, c.SalesRep
ORDER BY Over60Amount DESC;
GO


-- =====================================================================
-- 庫存週轉
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

-- 平均庫存 = 期間內月底快照（含期初前一個月底）的平均數量 × 標準成本
-- 週轉天數 = 平均庫存金額 ÷ 期間出貨成本 × 期間天數（這批庫存照現在的速度要賣幾天）
WITH snap AS (
  SELECT ItemId, AVG(CAST(QtyOnHand AS decimal(18,4))) AS AvgQty
  FROM dbo.InventorySnapshots
  WHERE SnapshotDate BETWEEN EOMONTH(@Start, -1) AND @End
  GROUP BY ItemId
),
latest AS (
  SELECT MAX(SnapshotDate) AS SnapshotDate FROM dbo.InventorySnapshots WHERE SnapshotDate <= @End
),
cur AS (
  SELECT s.ItemId, s.QtyOnHand
  FROM dbo.InventorySnapshots s
  JOIN latest l ON l.SnapshotDate = s.SnapshotDate
),
cogs AS (
  SELECT sl.ItemId, SUM(sl.CostAmount) AS Cogs
  FROM dbo.ShipmentLines sl
  JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
  WHERE s.ShipDate BETWEEN @Start AND @End
  GROUP BY sl.ItemId
)
SELECT i.ItemCode, i.ItemName, i.Category,
       ISNULL(cur.QtyOnHand, 0)                              AS QtyOnHand,
       ROUND(ISNULL(cur.QtyOnHand, 0) * i.StdCost, 0)        AS StockValue,
       ROUND(ISNULL(snap.AvgQty, 0) * i.StdCost, 0)          AS AvgStockValue,
       ISNULL(cogs.Cogs, 0)                                  AS Cogs,
       ROUND(ISNULL(snap.AvgQty, 0) * i.StdCost / NULLIF(cogs.Cogs, 0)
             * (DATEDIFF(day, @Start, @End) + 1), 0)         AS TurnoverDays,  -- NULL = 期間內沒出貨
       i.SafetyStock
FROM dbo.Items i
LEFT JOIN snap ON snap.ItemId = i.ItemId
LEFT JOIN cur  ON cur.ItemId  = i.ItemId
LEFT JOIN cogs ON cogs.ItemId = i.ItemId
ORDER BY CASE WHEN cogs.Cogs IS NULL THEN 1 ELSE 0 END DESC, TurnoverDays DESC, AvgStockValue DESC, i.ItemCode;
GO


-- =====================================================================
-- 每月營收與毛利率
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

SELECT YEAR(s.ShipDate)  AS Yr,
       MONTH(s.ShipDate) AS Mon,
       SUM(sl.Amount)                      AS Revenue,
       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,
       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct
FROM dbo.ShipmentLines sl
JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
WHERE s.ShipDate BETWEEN @Start AND @End
GROUP BY YEAR(s.ShipDate), MONTH(s.ShipDate)
ORDER BY Yr, Mon;
GO


-- =====================================================================
-- 本月和上個月同期的出貨
DECLARE @ThisStart date = '2026-12-01';
DECLARE @AsOf date = '2026-12-28';
DECLARE @LastStart date = '2026-11-01';
DECLARE @LastSameDay date = '2026-11-28';

SELECT CASE WHEN s.ShipDate >= @ThisStart THEN N'本月' ELSE N'上個月同期' END AS Period,
       COUNT(DISTINCT s.ShipmentId)        AS Shipments,
       SUM(sl.Amount)                      AS Revenue,
       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit
FROM dbo.ShipmentLines sl
JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
WHERE s.ShipDate BETWEEN @ThisStart AND @AsOf
   OR s.ShipDate BETWEEN @LastStart AND @LastSameDay
GROUP BY CASE WHEN s.ShipDate >= @ThisStart THEN N'本月' ELSE N'上個月同期' END
ORDER BY Period DESC;
GO


-- =====================================================================
-- 營收前五大客戶
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

SELECT TOP 5 c.CustomerName, c.SalesRep,
       SUM(sl.Amount) AS Revenue,
       CAST(ROUND(100.0 * SUM(sl.Amount) / (SELECT SUM(x.Amount)
                                             FROM dbo.ShipmentLines x
                                             JOIN dbo.Shipments y ON y.ShipmentId = x.ShipmentId
                                             WHERE y.ShipDate BETWEEN @Start AND @End), 1) AS decimal(5,1)) AS SharePct
FROM dbo.ShipmentLines sl
JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
JOIN dbo.Customers c ON c.CustomerId = s.CustomerId
WHERE s.ShipDate BETWEEN @Start AND @End
GROUP BY c.CustomerName, c.SalesRep
ORDER BY Revenue DESC;
GO


-- =====================================================================
-- 業務業績排名
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

SELECT c.SalesRep,
       SUM(sl.Amount)                      AS Revenue,
       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,
       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct
FROM dbo.ShipmentLines sl
JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
JOIN dbo.Customers c ON c.CustomerId = s.CustomerId
WHERE s.ShipDate BETWEEN @Start AND @End
GROUP BY c.SalesRep
ORDER BY Revenue DESC;
GO


-- =====================================================================
-- 各類產品毛利率
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

SELECT i.Category,
       SUM(sl.Amount)                      AS Revenue,
       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,
       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct
FROM dbo.ShipmentLines sl
JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
JOIN dbo.Items i ON i.ItemId = sl.ItemId
WHERE s.ShipDate BETWEEN @Start AND @End
GROUP BY i.Category
ORDER BY 1.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0) DESC, i.Category;
GO


-- =====================================================================
-- 過了交期還沒出完的訂單
DECLARE @AsOf date = '2026-12-28';

WITH shipped AS (  -- 每一行訂單到目前出了多少
  SELECT sl.OrderId, sl.OrderLineNum, SUM(sl.Qty) AS ShippedQty
  FROM dbo.ShipmentLines sl
  JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
  WHERE s.ShipDate <= @AsOf
  GROUP BY sl.OrderId, sl.OrderLineNum
)
SELECT o.OrderNo, c.CustomerName, o.OrderDate, o.DueDate,
       DATEDIFF(day, o.DueDate, @AsOf) AS DaysLate,
       COUNT(*)                        AS OpenLines,
       SUM(ROUND((ol.Qty - ISNULL(sh.ShippedQty, 0)) * ol.UnitPrice, 0)) AS OpenAmount  -- 還沒出的金額（未稅）
FROM dbo.SalesOrders o
JOIN dbo.SalesOrderLines ol ON ol.OrderId = o.OrderId
LEFT JOIN shipped sh ON sh.OrderId = ol.OrderId AND sh.OrderLineNum = ol.LineNum
JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
WHERE o.OrderDate <= @AsOf
  AND o.DueDate < @AsOf
  AND ol.Qty - ISNULL(sh.ShippedQty, 0) > 0
GROUP BY o.OrderNo, c.CustomerName, o.OrderDate, o.DueDate
ORDER BY DaysLate DESC, o.OrderNo;
GO


-- =====================================================================
-- 低於安全庫存的品項
DECLARE @AsOf date = '2026-12-28';

WITH latest AS (
  SELECT MAX(SnapshotDate) AS SnapshotDate FROM dbo.InventorySnapshots WHERE SnapshotDate <= @AsOf
),
cur AS (
  SELECT s.ItemId, s.QtyOnHand
  FROM dbo.InventorySnapshots s
  JOIN latest l ON l.SnapshotDate = s.SnapshotDate
),
shipped AS (  -- 每一行訂單到目前出了多少
  SELECT sl.OrderId, sl.OrderLineNum, SUM(sl.Qty) AS ShippedQty
  FROM dbo.ShipmentLines sl
  JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId
  WHERE s.ShipDate <= @AsOf
  GROUP BY sl.OrderId, sl.OrderLineNum
),
demand AS (  -- 還沒出貨的訂單需求
  SELECT ol.ItemId, SUM(ol.Qty - ISNULL(sh.ShippedQty, 0)) AS OpenDemand
  FROM dbo.SalesOrderLines ol
  JOIN dbo.SalesOrders o ON o.OrderId = ol.OrderId
  LEFT JOIN shipped sh ON sh.OrderId = ol.OrderId AND sh.OrderLineNum = ol.LineNum
  WHERE o.OrderDate <= @AsOf AND ol.Qty - ISNULL(sh.ShippedQty, 0) > 0
  GROUP BY ol.ItemId
)
SELECT i.ItemCode, i.ItemName, i.Unit,
       ISNULL(cur.QtyOnHand, 0)                 AS QtyOnHand,
       i.SafetyStock,
       i.SafetyStock - ISNULL(cur.QtyOnHand, 0) AS Shortage,
       ISNULL(d.OpenDemand, 0)                  AS OpenDemand
FROM dbo.Items i
LEFT JOIN cur ON cur.ItemId = i.ItemId
LEFT JOIN demand d ON d.ItemId = i.ItemId
WHERE ISNULL(cur.QtyOnHand, 0) < i.SafetyStock
ORDER BY 1.0 * ISNULL(cur.QtyOnHand, 0) / i.SafetyStock;
GO


-- =====================================================================
-- 客戶平均收款天數
DECLARE @Start date = '2026-12-01';
DECLARE @End date = '2026-12-28';

SELECT c.CustomerCode, c.CustomerName, c.PaymentTermDays,
       SUM(r.Amount) AS Received,
       ROUND(SUM(r.Amount * DATEDIFF(day, i.InvoiceDate, r.ReceiptDate)) * 1.0 / SUM(r.Amount), 0) AS AvgDays,      -- 出貨開帳後平均幾天收到
       ROUND(SUM(r.Amount * DATEDIFF(day, i.DueDate,     r.ReceiptDate)) * 1.0 / SUM(r.Amount), 0) AS AvgLateDays   -- 比到期日平均晚幾天
FROM dbo.ARReceipts r
JOIN dbo.ARInvoices i ON i.InvoiceId = r.InvoiceId
JOIN dbo.Customers c ON c.CustomerId = i.CustomerId
WHERE r.ReceiptDate BETWEEN @Start AND @End
GROUP BY c.CustomerCode, c.CustomerName, c.PaymentTermDays
ORDER BY AvgLateDays DESC, c.CustomerCode;
GO


-- =====================================================================
-- 目前庫存金額
DECLARE @AsOf date = '2026-12-28';

WITH latest AS (
  SELECT MAX(SnapshotDate) AS SnapshotDate FROM dbo.InventorySnapshots WHERE SnapshotDate <= @AsOf
),
cur AS (
  SELECT s.ItemId, s.QtyOnHand
  FROM dbo.InventorySnapshots s
  JOIN latest l ON l.SnapshotDate = s.SnapshotDate
)
SELECT i.ItemCode, i.ItemName, i.Category,
       cur.QtyOnHand,
       ROUND(cur.QtyOnHand * i.StdCost, 0) AS StockValue
FROM cur
JOIN dbo.Items i ON i.ItemId = cur.ItemId
WHERE cur.QtyOnHand > 0
ORDER BY StockValue DESC, i.ItemCode;
GO
