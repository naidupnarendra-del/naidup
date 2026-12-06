import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  RefreshCw,
  IndianRupee,
  TrendingUp,
  Warehouse,
  Users,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import {
  computeFinancialSummary,
  fetchBusinessDataset,
  type BusinessDataset,
} from '@/src/services/reports';
import { fetchCustomersWithSummary, type CustomerSummary } from '@/src/services/customers';
import { fetchSuppliersWithSummary, type SupplierSummary } from '@/src/services/suppliers';
import { extractErrorMessage } from '@/src/services/firebase';
import {
  exportRowsToCSV,
  exportTableToPDF,
  formatDateDDMMYYYY,
  formatINR,
  formatIndianNumber,
  todayISODate,
} from '@/src/utils/formatters';

type ReportCategory = 'sales' | 'inventory' | 'financial';

type ReportId =
  | 'sales_daily'
  | 'sales_weekly'
  | 'sales_monthly'
  | 'sales_yearly'
  | 'sales_register'
  | 'sales_product'
  | 'inv_valuation'
  | 'inv_low_stock'
  | 'inv_movements'
  | 'inv_velocity'
  | 'fin_customers'
  | 'fin_suppliers'
  | 'fin_payments'
  | 'fin_tax'
  | 'fin_profit';

interface ReportDefinition {
  id: ReportId;
  category: ReportCategory;
  title: string;
  description: string;
}

const REPORT_DEFINITIONS: ReportDefinition[] = [
  // Sales Reports (6)
  { id: 'sales_daily', category: 'sales', title: '1. Daily Sales Summary', description: 'Confirmed invoices grouped by date' },
  { id: 'sales_weekly', category: 'sales', title: '2. Weekly Sales Summary', description: 'Weekly revenue, tax & invoice volume' },
  { id: 'sales_monthly', category: 'sales', title: '3. Monthly Sales Summary', description: 'Month-by-month confirmed revenue & collections' },
  { id: 'sales_yearly', category: 'sales', title: '4. Yearly Sales Summary', description: 'Annual revenue & tax totals' },
  { id: 'sales_register', category: 'sales', title: '5. Invoice Register', description: 'Complete invoice-level sales ledger' },
  { id: 'sales_product', category: 'sales', title: '6. Product-wise Sales', description: 'Units sold, revenue & COGS per SKU' },
  // Inventory Reports (4)
  { id: 'inv_valuation', category: 'inventory', title: '7. Stock Valuation', description: 'On-hand cost value vs retail value per SKU' },
  { id: 'inv_low_stock', category: 'inventory', title: '8. Low & Out-of-Stock', description: 'SKUs at or below minimum stock alert level' },
  { id: 'inv_movements', category: 'inventory', title: '9. Stock Movement Ledger', description: 'Audited stock ins, outs, sales, and receipts' },
  { id: 'inv_velocity', category: 'inventory', title: '10. Fast vs Slow Moving', description: 'SKU sell-through velocity & stock days' },
  // Partner & Financial Reports (5)
  { id: 'fin_customers', category: 'financial', title: '11. Customer Balances & Spend', description: 'Orders, billed totals & receivables due' },
  { id: 'fin_suppliers', category: 'financial', title: '12. Supplier Payables', description: 'Purchase orders & pending supplier payables' },
  { id: 'fin_payments', category: 'financial', title: '13. Payment Register', description: 'Customer receipts & supplier payouts' },
  { id: 'fin_tax', category: 'financial', title: '14. Tax / GST Summary', description: 'Output GST on sales vs input tax on purchases' },
  { id: 'fin_profit', category: 'financial', title: '15. Profit Summary (COGS)', description: 'Net Sales Revenue − COGS = Gross Profit & Margin' },
];

function getWeekStart(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  return monday.toISOString().split('T')[0];
}

export default function ReportsPage() {
  const { business } = useAuth();
  const { showToast } = useToast();

  const [dataset, setDataset] = useState<BusinessDataset | null>(null);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState<ReportCategory>('sales');
  const [activeReport, setActiveReport] = useState<ReportId>('sales_monthly');

  const currentYearStart = `${new Date().getFullYear()}-01-01`;
  const [startDate, setStartDate] = useState(currentYearStart);
  const [endDate, setEndDate] = useState(todayISODate());

  const loadReportsData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const [ds, custList, supList] = await Promise.all([
        fetchBusinessDataset(business.id),
        fetchCustomersWithSummary(business.id),
        fetchSuppliersWithSummary(business.id),
      ]);
      setDataset(ds);
      setCustomers(custList);
      setSuppliers(supList);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load analytics data.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadReportsData();
  }, [loadReportsData]);

  const handleCategoryChange = (nextCat: ReportCategory) => {
    setCategory(nextCat);
    const first = REPORT_DEFINITIONS.find((r) => r.category === nextCat);
    if (first) setActiveReport(first.id);
  };

  const applyPreset = (preset: 'month' | '30d' | 'year' | 'all') => {
    const now = new Date();
    const today = todayISODate();
    if (preset === 'month') {
      setStartDate(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]);
      setEndDate(today);
    } else if (preset === '30d') {
      const d = new Date();
      d.setDate(d.getDate() - 29);
      setStartDate(d.toISOString().split('T')[0]);
      setEndDate(today);
    } else if (preset === 'year') {
      setStartDate(`${now.getFullYear()}-01-01`);
      setEndDate(today);
    } else {
      setStartDate('2020-01-01');
      setEndDate('2099-12-31');
    }
  };

  const filtered = useMemo(() => {
    if (!dataset) {
      return {
        sales: [],
        confirmedSales: [],
        purchases: [],
        receivedPurchases: [],
        payments: [],
        movements: [],
      };
    }
    const sales = dataset.sales.filter((s) => s.sale_date >= startDate && s.sale_date <= endDate);
    const confirmedSales = sales.filter((s) => s.status === 'confirmed');
    const purchases = dataset.purchases.filter(
      (p) => p.purchase_date >= startDate && p.purchase_date <= endDate
    );
    const receivedPurchases = purchases.filter((p) => p.status === 'received');
    const payments = dataset.payments.filter(
      (p) => p.payment_date >= startDate && p.payment_date <= endDate
    );
    const movements = dataset.movements.filter(
      (m) => m.movement_date >= startDate && m.movement_date <= endDate
    );
    return { sales, confirmedSales, purchases, receivedPurchases, payments, movements };
  }, [dataset, startDate, endDate]);

  const financialSummary = useMemo(
    () => computeFinancialSummary(filtered.sales, filtered.purchases),
    [filtered.sales, filtered.purchases]
  );

  const inventoryValuationTotal = useMemo(() => {
    if (!dataset) return { cost: 0, retail: 0, units: 0 };
    return dataset.products.reduce(
      (acc, p) => {
        const qty = Number(p.current_stock);
        return {
          cost: acc.cost + qty * Number(p.purchase_price),
          retail: acc.retail + qty * Number(p.selling_price),
          units: acc.units + qty,
        };
      },
      { cost: 0, retail: 0, units: 0 }
    );
  }, [dataset]);

  // Chart data: monthly revenue vs COGS vs purchases
  const chartSeries = useMemo(() => {
    const map = new Map<string, { period: string; revenue: number; cogs: number; purchases: number }>();
    for (const s of filtered.confirmedSales) {
      const key = s.sale_date.slice(0, 7);
      const prev = map.get(key) ?? { period: key, revenue: 0, cogs: 0, purchases: 0 };
      const cogs = (s.sale_items ?? []).reduce(
        (sum, it) => sum + Number(it.quantity) * Number(it.unit_cost),
        0
      );
      prev.revenue += Math.max(0, Number(s.subtotal) - Number(s.discount));
      prev.cogs += cogs;
      map.set(key, prev);
    }
    for (const p of filtered.receivedPurchases) {
      const key = p.purchase_date.slice(0, 7);
      const prev = map.get(key) ?? { period: key, revenue: 0, cogs: 0, purchases: 0 };
      prev.purchases += Number(p.total_amount);
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [filtered.confirmedSales, filtered.receivedPurchases]);

  // Build active report table { headers, rows }
  const activeTable = useMemo((): {
    headers: string[];
    rows: (string | number)[][];
  } => {
    if (!dataset) return { headers: [], rows: [] };

    const groupSalesByKey = (keyFn: (date: string) => string, labelFn: (k: string) => string) => {
      const map = new Map<
        string,
        { count: number; subtotal: number; discount: number; tax: number; total: number; paid: number; due: number }
      >();
      for (const s of filtered.confirmedSales) {
        const k = keyFn(s.sale_date);
        const prev = map.get(k) ?? { count: 0, subtotal: 0, discount: 0, tax: 0, total: 0, paid: 0, due: 0 };
        prev.count += 1;
        prev.subtotal += Number(s.subtotal);
        prev.discount += Number(s.discount);
        prev.tax += Number(s.tax);
        prev.total += Number(s.grand_total);
        prev.paid += Number(s.amount_paid);
        prev.due += Number(s.due_amount);
        map.set(k, prev);
      }
      return Array.from(map.entries())
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([k, v]) => [
          labelFn(k),
          v.count,
          formatINR(v.subtotal),
          formatINR(v.discount),
          formatINR(v.tax),
          formatINR(v.total),
          formatINR(v.paid),
          formatINR(v.due),
        ]);
    };

    switch (activeReport) {
      case 'sales_daily':
        return {
          headers: ['Date', 'Invoices', 'Subtotal', 'Discount', 'GST / Tax', 'Grand Total', 'Collected', 'Due'],
          rows: groupSalesByKey((d) => d, (k) => formatDateDDMMYYYY(k)),
        };

      case 'sales_weekly':
        return {
          headers: ['Week Starting', 'Invoices', 'Subtotal', 'Discount', 'GST / Tax', 'Grand Total', 'Collected', 'Due'],
          rows: groupSalesByKey(getWeekStart, (k) => `Week of ${formatDateDDMMYYYY(k)}`),
        };

      case 'sales_monthly':
        return {
          headers: ['Month', 'Invoices', 'Subtotal', 'Discount', 'GST / Tax', 'Grand Total', 'Collected', 'Due'],
          rows: groupSalesByKey((d) => d.slice(0, 7), (k) => k),
        };

      case 'sales_yearly':
        return {
          headers: ['Year', 'Invoices', 'Subtotal', 'Discount', 'GST / Tax', 'Grand Total', 'Collected', 'Due'],
          rows: groupSalesByKey((d) => d.slice(0, 4), (k) => k),
        };

      case 'sales_register':
        return {
          headers: ['Invoice #', 'Date', 'Customer', 'Status', 'Payment', 'Grand Total', 'Paid', 'Due'],
          rows: filtered.sales.map((s) => [
            s.invoice_number,
            formatDateDDMMYYYY(s.sale_date),
            s.customer?.full_name ?? 'Walk-in Customer',
            s.status.toUpperCase(),
            s.payment_status.replace('_', ' '),
            formatINR(s.grand_total),
            formatINR(s.amount_paid),
            formatINR(s.due_amount),
          ]),
        };

      case 'sales_product': {
        const prodMap = new Map<
          string,
          { sku: string; name: string; qty: number; revenue: number; cogs: number }
        >();
        for (const s of filtered.confirmedSales) {
          for (const item of s.sale_items ?? []) {
            const prev = prodMap.get(item.product_id) ?? {
              sku: item.sku,
              name: item.product_name,
              qty: 0,
              revenue: 0,
              cogs: 0,
            };
            prev.qty += Number(item.quantity);
            prev.revenue += Number(item.line_total);
            prev.cogs += Number(item.quantity) * Number(item.unit_cost);
            prodMap.set(item.product_id, prev);
          }
        }
        return {
          headers: ['SKU', 'Product', 'Units Sold', 'Sales Revenue', 'Est. COGS', 'Gross Profit'],
          rows: Array.from(prodMap.values())
            .sort((a, b) => b.revenue - a.revenue)
            .map((p) => [
              p.sku,
              p.name,
              formatIndianNumber(p.qty),
              formatINR(p.revenue),
              formatINR(p.cogs),
              formatINR(p.revenue - p.cogs),
            ]),
        };
      }

      case 'inv_valuation':
        return {
          headers: ['SKU', 'Product', 'Category', 'On Hand', 'Unit Cost', 'Selling Price', 'Stock Cost Value', 'Retail Value'],
          rows: dataset.products.map((p) => {
            const qty = Number(p.current_stock);
            return [
              p.sku,
              p.name,
              p.category?.name ?? 'Uncategorized',
              formatIndianNumber(qty),
              formatINR(p.purchase_price),
              formatINR(p.selling_price),
              formatINR(qty * Number(p.purchase_price)),
              formatINR(qty * Number(p.selling_price)),
            ];
          }),
        };

      case 'inv_low_stock':
        return {
          headers: ['SKU', 'Product', 'Supplier', 'Current Stock', 'Min Stock', 'Status', 'Reorder Cost Est.'],
          rows: dataset.products
            .filter((p) => Number(p.current_stock) <= Number(p.min_stock_level))
            .sort((a, b) => Number(a.current_stock) - Number(b.current_stock))
            .map((p) => {
              const deficit = Math.max(1, Number(p.min_stock_level) * 2 - Number(p.current_stock));
              return [
                p.sku,
                p.name,
                p.supplier?.name ?? '—',
                formatIndianNumber(p.current_stock),
                formatIndianNumber(p.min_stock_level),
                Number(p.current_stock) === 0 ? 'OUT OF STOCK' : 'LOW STOCK',
                formatINR(deficit * Number(p.purchase_price)),
              ];
            }),
        };

      case 'inv_movements':
        return {
          headers: ['Date', 'Product', 'SKU', 'Type', 'Delta', 'Prev -> New', 'Reason'],
          rows: filtered.movements.map((m) => [
            formatDateDDMMYYYY(m.movement_date),
            m.product?.name ?? 'Product',
            m.product?.sku ?? '—',
            m.movement_type.replace('_', ' '),
            `${m.quantity > 0 ? '+' : ''}${formatIndianNumber(m.quantity)}`,
            `${formatIndianNumber(m.previous_stock)} -> ${formatIndianNumber(m.new_stock)}`,
            m.reason,
          ]),
        };

      case 'inv_velocity': {
        const soldMap = new Map<string, number>();
        for (const s of filtered.confirmedSales) {
          for (const it of s.sale_items ?? []) {
            soldMap.set(it.product_id, (soldMap.get(it.product_id) ?? 0) + Number(it.quantity));
          }
        }
        return {
          headers: ['SKU', 'Product', 'Units Sold', 'Current Stock', 'Movement Tier'],
          rows: dataset.products
            .map((p) => {
              const sold = soldMap.get(p.id) ?? 0;
              const tier = sold >= 5 ? 'Fast Moving' : sold > 0 ? 'Steady' : 'Slow / No Movement';
              return { sku: p.sku, name: p.name, sold, stock: p.current_stock, tier };
            })
            .sort((a, b) => b.sold - a.sold)
            .map((x) => [
              x.sku,
              x.name,
              formatIndianNumber(x.sold),
              formatIndianNumber(x.stock),
              x.tier,
            ]),
        };
      }

      case 'fin_customers':
        return {
          headers: ['Customer ID', 'Customer Name', 'Phone', 'City', 'Orders', 'Total Billed', 'Outstanding Due'],
          rows: customers.map((c) => [
            c.customer_code,
            c.full_name,
            c.phone,
            c.city ?? '—',
            c.total_orders,
            formatINR(c.total_purchases_amount),
            formatINR(c.outstanding_balance),
          ]),
        };

      case 'fin_suppliers':
        return {
          headers: ['Supplier ID', 'Supplier Name', 'Company', 'Phone', 'PO Count', 'Total Purchased', 'Payable Due'],
          rows: suppliers.map((s) => [
            s.supplier_code,
            s.name,
            s.company_name ?? '—',
            s.phone,
            s.total_orders,
            formatINR(s.total_purchase_amount),
            formatINR(s.outstanding_payable),
          ]),
        };

      case 'fin_payments':
        return {
          headers: ['Payment #', 'Date', 'Party Type', 'Party Name', 'Reference', 'Method', 'Amount'],
          rows: filtered.payments.map((p) => [
            p.payment_number,
            formatDateDDMMYYYY(p.payment_date),
            p.party_type === 'customer' ? 'Customer Receipt' : 'Supplier Payout',
            p.customer?.full_name || p.supplier?.name || '—',
            p.sale?.invoice_number || p.purchase?.po_number || (p.is_advance ? 'Advance' : '—'),
            p.payment_method,
            formatINR(p.amount),
          ]),
        };

      case 'fin_tax':
        return {
          headers: ['Document Type', 'Count', 'Taxable Value (Net)', 'Tax / GST Amount', 'Gross Total'],
          rows: [
            [
              'Confirmed Sales (Output GST)',
              filtered.confirmedSales.length,
              formatINR(financialSummary.netSalesRevenue),
              formatINR(financialSummary.totalTaxCollected),
              formatINR(financialSummary.grossSalesRevenue),
            ],
            [
              'Received Purchases (Input Tax)',
              filtered.receivedPurchases.length,
              formatINR(
                filtered.receivedPurchases.reduce(
                  (sum, p) => sum + Math.max(0, Number(p.subtotal) - Number(p.discount)),
                  0
                )
              ),
              formatINR(filtered.receivedPurchases.reduce((sum, p) => sum + Number(p.tax), 0)),
              formatINR(financialSummary.totalPurchaseCost),
            ],
          ],
        };

      case 'fin_profit':
        return {
          headers: ['Financial Metric', 'Formula / Basis', 'Amount / Value'],
          rows: [
            ['Confirmed Invoices Count', 'Status = confirmed in selected period', filtered.confirmedSales.length],
            ['Gross Sales Revenue', 'Subtotal - Discounts + GST/Tax', formatINR(financialSummary.grossSalesRevenue)],
            ['Net Sales Revenue (Excl. Tax)', 'Subtotal - Discounts', formatINR(financialSummary.netSalesRevenue)],
            ['Cost of Goods Sold (COGS)', 'Sum(Sold Qty × Unit Cost)', formatINR(financialSummary.costOfGoodsSold)],
            ['Gross Profit', 'Net Sales Revenue - COGS', formatINR(financialSummary.grossProfit)],
            ['Gross Margin %', '(Gross Profit / Net Sales Revenue) × 100', `${financialSummary.grossMarginPct.toFixed(2)}%`],
            ['Total Received Purchases', 'POs with status = received', formatINR(financialSummary.totalPurchaseCost)],
            ['Customer Receivables Due', 'Confirmed invoices unpaid balance', formatINR(financialSummary.customerOutstanding)],
            ['Supplier Payables Due', 'Active POs unpaid balance', formatINR(financialSummary.supplierOutstanding)],
          ],
        };
    }
  }, [activeReport, dataset, filtered, customers, suppliers, financialSummary]);

  const activeDefinition = useMemo(
    () => REPORT_DEFINITIONS.find((r) => r.id === activeReport) ?? REPORT_DEFINITIONS[0],
    [activeReport]
  );

  const handleExportPDF = () => {
    exportTableToPDF(
      activeDefinition.title,
      `${business?.name ?? 'STOCKIFY'} | Period: ${formatDateDDMMYYYY(startDate)} to ${formatDateDDMMYYYY(endDate)}`,
      activeTable.headers,
      activeTable.rows,
      `stockify-${activeReport}-${todayISODate()}.pdf`
    );
    showToast('success', 'PDF report downloaded.');
  };

  const handleExportCSV = () => {
    exportRowsToCSV(
      `stockify-${activeReport}-${todayISODate()}.csv`,
      activeTable.headers,
      activeTable.rows
    );
    showToast('success', 'CSV/Excel report downloaded.');
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 rounded bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Reports &amp; Financial Analytics</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            15 real-time sales, inventory valuation, COGS profit, and partner balance reports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={activeTable.rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#14213D] hover:bg-slate-50 disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={activeTable.rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14213D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E2F56] disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => void loadReportsData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Top Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Net Sales Revenue</span>
            <IndianRupee className="w-4 h-4 text-[#2563EB]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#14213D] mt-2 tabular-nums">
            {formatINR(financialSummary.netSalesRevenue)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Gross incl. GST: {formatINR(financialSummary.grossSalesRevenue)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Gross Profit (Net − COGS)</span>
            <TrendingUp className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p
            className={`font-mono text-2xl font-bold mt-2 tabular-nums ${
              financialSummary.grossProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {formatINR(financialSummary.grossProfit)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Margin: {financialSummary.grossMarginPct.toFixed(1)}% · COGS: {formatINR(financialSummary.costOfGoodsSold)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Inventory Cost Valuation</span>
            <Warehouse className="w-4 h-4 text-[#14213D]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#14213D] mt-2 tabular-nums">
            {formatINR(inventoryValuationTotal.cost)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Retail: {formatINR(inventoryValuationTotal.retail)} ({formatIndianNumber(inventoryValuationTotal.units)} units)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Receivables vs Payables</span>
            <Users className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#14213D] mt-2 tabular-nums">
            {formatINR(financialSummary.customerOutstanding)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Customer Due · Supplier Due: {formatINR(financialSummary.supplierOutstanding)}
          </p>
        </div>
      </div>

      {/* Date Range & Category Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['sales', 'Sales Reports (6)'],
                ['inventory', 'Inventory Reports (4)'],
                ['financial', 'Partners & Financial (5)'],
              ] as [ReportCategory, string][]
            ).map(([catKey, label]) => (
              <button
                key={catKey}
                type="button"
                onClick={() => handleCategoryChange(catKey)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  category === catKey
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#F8FAFC] border border-slate-200 text-[#1E293B] hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['month', 'This Month'],
                  ['30d', '30 Days'],
                  ['year', 'This Year'],
                  ['all', 'All Time'],
                ] as ['month' | '30d' | 'year' | 'all', string][]
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="px-2.5 py-1 rounded text-xs font-medium text-[#1E293B] hover:bg-white transition-colors"
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <span className="text-xs text-[#64748B]">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        {/* 15 Report Selector Pills in Active Category */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          {REPORT_DEFINITIONS.filter((r) => r.category === category).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveReport(r.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                activeReport === r.id
                  ? 'border-[#14213D] bg-[#14213D] text-white'
                  : 'border-slate-200 bg-white text-[#1E293B] hover:bg-slate-50'
              }`}
            >
              {r.title}
            </button>
          ))}
        </div>
      </div>

      {/* Revenue vs COGS & Purchases Chart */}
      {chartSeries.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-[#2563EB]" />
            <h2 className="font-display text-base font-semibold text-[#14213D]">
              Period Trend: Net Sales Revenue vs COGS &amp; Purchases
            </h2>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Net Sales Revenue (₹)" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cogs" name="COGS (₹)" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchases" name="Purchases (₹)" fill="#14213D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Active Report Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14213D]">
              {activeDefinition.title}
            </h2>
            <p className="text-xs text-[#64748B]">{activeDefinition.description}</p>
          </div>
          <span className="text-xs font-mono text-[#64748B] tabular-nums">
            {activeTable.rows.length} row{activeTable.rows.length === 1 ? '' : 's'}
          </span>
        </div>

        {activeTable.rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No records match the selected date range for this report.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] border-b border-slate-200">
                <tr>
                  {activeTable.headers.map((h) => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold text-[#64748B] whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTable.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F8FAFC]">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-4 py-3 text-xs text-[#1E293B] whitespace-nowrap ${
                          cIdx > 0 && typeof cell === 'string' && cell.includes('₹')
                            ? 'font-mono font-medium tabular-nums'
                            : 'tabular-nums'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
