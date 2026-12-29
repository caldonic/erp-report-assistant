-- 模擬小工廠 ERP 的資料表（SQL Server 2016 以上）。
-- 示範用的結構：實際導入時，報表查詢會改接客戶 ERP 的原始資料表或檢視表（鼎新、正航、SAP B1…欄位名稱不同，但概念一樣）。
--
--   CREATE DATABASE ErpDemo;  -- 先建一個空資料庫
--   USE ErpDemo;
--   然後依序執行 01_schema.sql → 02_sample_data.sql → 03_reports.sql
SET NOCOUNT ON;

IF OBJECT_ID('dbo.ARReceipts') IS NOT NULL DROP TABLE dbo.ARReceipts;
IF OBJECT_ID('dbo.ARInvoices') IS NOT NULL DROP TABLE dbo.ARInvoices;
IF OBJECT_ID('dbo.InventorySnapshots') IS NOT NULL DROP TABLE dbo.InventorySnapshots;
IF OBJECT_ID('dbo.ShipmentLines') IS NOT NULL DROP TABLE dbo.ShipmentLines;
IF OBJECT_ID('dbo.Shipments') IS NOT NULL DROP TABLE dbo.Shipments;
IF OBJECT_ID('dbo.SalesOrderLines') IS NOT NULL DROP TABLE dbo.SalesOrderLines;
IF OBJECT_ID('dbo.SalesOrders') IS NOT NULL DROP TABLE dbo.SalesOrders;
IF OBJECT_ID('dbo.Items') IS NOT NULL DROP TABLE dbo.Items;
IF OBJECT_ID('dbo.Customers') IS NOT NULL DROP TABLE dbo.Customers;

-- 客戶
CREATE TABLE dbo.Customers (
  CustomerId      int            NOT NULL PRIMARY KEY,
  CustomerCode    nvarchar(10)   NOT NULL UNIQUE,
  CustomerName    nvarchar(50)   NOT NULL,
  Region          nvarchar(10)   NOT NULL,      -- 北部／中部／南部
  SalesRep        nvarchar(20)   NOT NULL,      -- 負責業務
  PaymentTermDays int            NOT NULL,      -- 月結天數（月底結帳後幾天付款）
  CreditLimit     decimal(18,0)  NOT NULL       -- 信用額度
);

-- 品項
CREATE TABLE dbo.Items (
  ItemId      int            NOT NULL PRIMARY KEY,
  ItemCode    nvarchar(20)   NOT NULL UNIQUE,
  ItemName    nvarchar(50)   NOT NULL,
  Category    nvarchar(10)   NOT NULL,          -- 車削件／沖壓件／鈑金件／扣件／組立件
  Unit        nvarchar(4)    NOT NULL,
  StdCost     decimal(18,2)  NOT NULL,          -- 標準成本
  ListPrice   decimal(18,2)  NOT NULL,          -- 牌價
  SafetyStock int            NOT NULL           -- 安全庫存
);

-- 訂單
CREATE TABLE dbo.SalesOrders (
  OrderId    int           NOT NULL PRIMARY KEY,
  OrderNo    nvarchar(20)  NOT NULL UNIQUE,
  CustomerId int           NOT NULL REFERENCES dbo.Customers(CustomerId),
  OrderDate  date          NOT NULL,
  DueDate    date          NOT NULL,            -- 客戶要的交期
  Status     nvarchar(10)  NOT NULL             -- 未出貨／部分出貨／已結案
);

CREATE TABLE dbo.SalesOrderLines (
  OrderId   int            NOT NULL REFERENCES dbo.SalesOrders(OrderId),
  LineNum   int            NOT NULL,
  ItemId    int            NOT NULL REFERENCES dbo.Items(ItemId),
  Qty       int            NOT NULL,
  UnitPrice decimal(18,2)  NOT NULL,
  Amount    decimal(18,0)  NOT NULL,            -- 未稅金額
  PRIMARY KEY (OrderId, LineNum)
);

-- 出貨（銷貨）
CREATE TABLE dbo.Shipments (
  ShipmentId int           NOT NULL PRIMARY KEY,
  ShipmentNo nvarchar(20)  NOT NULL UNIQUE,
  OrderId    int           NOT NULL REFERENCES dbo.SalesOrders(OrderId),
  CustomerId int           NOT NULL REFERENCES dbo.Customers(CustomerId),
  ShipDate   date          NOT NULL
);

CREATE TABLE dbo.ShipmentLines (
  ShipmentId   int            NOT NULL REFERENCES dbo.Shipments(ShipmentId),
  LineNum      int            NOT NULL,
  OrderId      int            NOT NULL,
  OrderLineNum int            NOT NULL,
  ItemId       int            NOT NULL REFERENCES dbo.Items(ItemId),
  Qty          int            NOT NULL,
  UnitPrice    decimal(18,2)  NOT NULL,
  Amount       decimal(18,0)  NOT NULL,         -- 銷貨收入（未稅）
  UnitCost     decimal(18,2)  NOT NULL,         -- 出貨當時的單位成本
  CostAmount   decimal(18,0)  NOT NULL,         -- 銷貨成本
  PRIMARY KEY (ShipmentId, LineNum),
  FOREIGN KEY (OrderId, OrderLineNum) REFERENCES dbo.SalesOrderLines(OrderId, LineNum)
);

-- 庫存快照：每月月底各一次，加上「今天」一次（很多 ERP 的月結庫存就是這種表）
CREATE TABLE dbo.InventorySnapshots (
  SnapshotDate date NOT NULL,
  ItemId       int  NOT NULL REFERENCES dbo.Items(ItemId),
  QtyOnHand    int  NOT NULL,
  PRIMARY KEY (SnapshotDate, ItemId)
);

-- 應收帳款：每次出貨開一張，到期日 = 出貨當月月底 + 月結天數
CREATE TABLE dbo.ARInvoices (
  InvoiceId   int            NOT NULL PRIMARY KEY,
  InvoiceNo   nvarchar(20)   NOT NULL UNIQUE,
  CustomerId  int            NOT NULL REFERENCES dbo.Customers(CustomerId),
  ShipmentId  int            NOT NULL REFERENCES dbo.Shipments(ShipmentId),
  InvoiceDate date           NOT NULL,
  DueDate     date           NOT NULL,
  Amount      decimal(18,0)  NOT NULL,          -- 未稅
  Tax         decimal(18,0)  NOT NULL,          -- 營業稅 5%
  Total       decimal(18,0)  NOT NULL           -- 含稅，應收的金額
);

-- 收款：一張應收可以分幾次收
CREATE TABLE dbo.ARReceipts (
  ReceiptId   int            NOT NULL PRIMARY KEY,
  InvoiceId   int            NOT NULL REFERENCES dbo.ARInvoices(InvoiceId),
  ReceiptDate date           NOT NULL,
  Amount      decimal(18,0)  NOT NULL
);

CREATE INDEX IX_Shipments_ShipDate   ON dbo.Shipments(ShipDate) INCLUDE (CustomerId, OrderId);
CREATE INDEX IX_ARReceipts_Invoice   ON dbo.ARReceipts(InvoiceId, ReceiptDate);
CREATE INDEX IX_ARInvoices_Customer  ON dbo.ARInvoices(CustomerId, InvoiceDate);
