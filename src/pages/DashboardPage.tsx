import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Boxes,
  ShoppingCart,
  IndianRupee,
  Truck,
  AlertTriangle,
  Users,
  Clock,
  RefreshCw,
  Database,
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
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAuth } from '@/src/hooks/useAuth';
import { fetchBusinessDataset, type BusinessDataset } from '@/src/services/reports';
import { loadDemoDataForBusiness } from '@/src/services/settings';
import { useToast } from '@/src/components/common/ToastProvider';
import { extractErrorMessage } from '@/src/services/firebase';
import { formatDateDDMMYYYY, formatINR, formatIndianNumber } from '@/src/utils/formatters';

type DateRangeKey = 'today' | '7d' | '30d' | 'month' | 'year' | 'custom';

const PIE_COLORS = ['#14213D', '#2563EB', '#16A34A', '#F59E0B', '#64748B', '#0EA5E9'];

function getRangeBounds(key: DateRangeKey, customStart: string, customEnd: string) {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  let start = new Date(end);

  if (key === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (key === '7d') {
    start.setDate(start.getDate() - 6);
  } else if (key === '30d') {
    start.setDate(start.getDate() - 29);
  } else if (key === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (key === 'year') {
    start = new Date(now.getFullYear(), 0, 1);
  } else if (key === 'custom') {
    start = customStart ? new Date(customStart) : new Date(now.getFullYear(), now.getMonth(), 1);
    const parsedEnd = customEnd ? new Date(customEnd) : end;
    return {
      startStr: start.toISOString().split('T')[0],
      endStr: parsedEnd.toISOString().split('T')[0],
    };
  }

  return {
    startStr: start.toISOString().split('T')[0],
    endStr: end.toISOString().split('T')[0],
  };
}

export default function DashboardPage() {
  const { business } = useAuth();
  const { showToast } = useToast();
  const [dataset, setDataset] = useState<BusinessDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [rangeKey, setRangeKey] = useState<DateRangeKey>('year');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const loadData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const data = await fetchBusinessDataset(business.id);
      setDataset(data);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLoadDemo = async () => {
    if (!business?.id) return;
    setSeeding(true);
    try {
      await loadDemoDataForBusiness(business.id);
      showToast('success', 'Sample Indian business inventory & transactions loaded.');
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not load sample data.'));
    } finally {
      setSeeding(false);
    }
  };

  const bounds = useMemo(
    () => getRangeBounds(rangeKey, customStart, customEnd),
    [rangeKey, customStart, customEnd]
  );

  const analytics = useMemo(() => {
    if (!dataset) return null;

    const { startStr, endStr } = bounds;
    const confirmedSales = dataset.sales.filter(
      (s) => s.status === 'confirmed' && s.sale_date >= startStr && s.sale_date <= endStr
    );
    const receivedPurchases = dataset.purchases.filter(
      (p) => p.status === 'received' && p.purchase_date >= startStr && p.purchase_date <= endStr
    );

    const totalProducts = dataset.products.length;
    const totalStockQty = dataset.products.reduce((sum, p) => sum + Number(p.current_stock), 0);
    const lowStockProducts = dataset.products.filter(
      (p) => Number(p.current_stock) > 0 && Number(p.current_stock) <= Number(p.min_stock_level)
    ).length;
    const outOfStockProducts = dataset.products.filter((p) => Number(p.current_stock) === 0).length;
    const availableStockProducts = Math.max(0, totalProducts - lowStockProducts - outOfStockProducts);

    const totalSalesCount = confirmedSales.length;
    const totalRevenue = confirmedSales.reduce((sum, s) => sum + Number(s.grand_total), 0);
    const totalPurchasesAmount = receivedPurchases.reduce((sum, p) => sum + Number(p.total_amount), 0);
    const pendingPayments = dataset.sales
      .filter((s) => s.status === 'confirmed')
      .reduce((sum, s) => sum + Number(s.due_amount), 0);

    // Previous period comparison
    const startMs = new Date(startStr).getTime();
    const endMs = new Date(endStr).getTime();
    const spanMs = Math.max(86400000, endMs - startMs + 86400000);
    const prevEndStr = new Date(startMs - 86400000).toISOString().split('T')[0];
    const prevStartStr = new Date(startMs - spanMs).toISOString().split('T')[0];

    const prevSales = dataset.sales.filter(
      (s) => s.status === 'confirmed' && s.sale_date >= prevStartStr && s.sale_date <= prevEndStr
    );
    const prevRevenue = prevSales.reduce((sum, s) => sum + Number(s.grand_total), 0);
    const revenueDeltaPct =
      prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : null;

    // Monthly Sales vs Purchases chart (last 6 months + active data months)
    const monthMap = new Map<string, { month: string; sales: number; purchases: number; transactions: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
      monthMap.set(key, { month: label, sales: 0, purchases: 0, transactions: 0 });
    }

    for (const s of dataset.sales.filter((x) => x.status === 'confirmed')) {
      const key = s.sale_date.slice(0, 7);
      if (monthMap.has(key)) {
        const entry = monthMap.get(key)!;
        entry.sales += Number(s.grand_total);
        entry.transactions += 1;
      }
    }
    for (const p of dataset.purchases.filter((x) => x.status === 'received')) {
      const key = p.purchase_date.slice(0, 7);
      if (monthMap.has(key)) {
        const entry = monthMap.get(key)!;
        entry.purchases += Number(p.total_amount);
      }
    }

    // Category stock distribution
    const catMap = new Map<string, number>();
    for (const p of dataset.products) {
      const catName = p.category?.name ?? 'Uncategorized';
      catMap.set(catName, (catMap.get(catName) ?? 0) + Number(p.current_stock));
    }
    const categoryStock = Array.from(catMap.entries()).map(([name, value]) => ({ name, value }));

    // Top-selling products
    const prodSales = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();
    for (const s of confirmedSales) {
      for (const item of s.sale_items ?? []) {
        const prev = prodSales.get(item.product_id) ?? {
          name: item.product_name,
          sku: item.sku,
          qty: 0,
          revenue: 0,
        };
        prev.qty += Number(item.quantity);
        prev.revenue += Number(item.line_total);
        prodSales.set(item.product_id, prev);
      }
    }
    const topProducts = Array.from(prodSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // Recent combined activity
    const recentTx = [
      ...dataset.sales.slice(0, 4).map((s) => ({
        id: `sale-${s.id}`,
        date: s.sale_date,
        type: 'Sale',
        ref: s.invoice_number,
        party: s.customer?.full_name ?? 'Walk-in Customer',
        amount: formatINR(s.grand_total),
        status: s.status,
      })),
      ...dataset.purchases.slice(0, 3).map((p) => ({
        id: `po-${p.id}`,
        date: p.purchase_date,
        type: 'Purchase',
        ref: p.po_number,
        party: p.supplier?.name ?? 'Supplier',
        amount: formatINR(p.total_amount),
        status: p.status,
      })),
      ...dataset.payments.slice(0, 3).map((pay) => ({
        id: `pay-${pay.id}`,
        date: pay.payment_date,
        type: 'Payment',
        ref: pay.payment_number,
        party: pay.customer?.full_name || pay.supplier?.name || pay.party_type,
        amount: formatINR(pay.amount),
        status: pay.payment_method,
      })),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);

    return {
      totalProducts,
      totalStockQty,
      totalSalesCount,
      totalRevenue,
      totalPurchasesAmount,
      lowStockCount: lowStockProducts + outOfStockProducts,
      outOfStockProducts,
      availableStockProducts,
      lowStockProducts,
      customerCount: dataset.customerCount,
      pendingPayments,
      revenueDeltaPct,
      monthlySeries: Array.from(monthMap.values()),
      categoryStock,
      topProducts,
      recentTx,
    };
  }, [dataset, bounds]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 rounded bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-28 rounded-xl border border-slate-200 bg-white p-5 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Business Dashboard</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Live overview of inventory, confirmed sales, purchases, and pending receivables
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['today', 'Today'],
                ['7d', 'Last 7d'],
                ['30d', 'Last 30d'],
                ['month', 'This Month'],
                ['year', 'This Year'],
                ['custom', 'Custom'],
              ] as [DateRangeKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRangeKey(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  rangeKey === key
                    ? 'bg-white text-[#14213D] shadow-sm'
                    : 'text-[#64748B] hover:text-[#14213D]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {rangeKey === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <span className="text-xs text-[#64748B]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Empty business prompt with explicit optional demo seeding */}
      {dataset && dataset.products.length === 0 && (
        <div className="rounded-xl border border-[#2563EB]/25 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#14213D]">
                Your business ledger is ready
              </h2>
              <p className="text-sm text-[#64748B] mt-0.5">
                Start by adding your real categories and products, or load 15 Indian business sample
                products (clearly tagged as demo data) to explore charts and invoicing immediately.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/products"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:bg-slate-50"
            >
              Add First Product
            </Link>
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={seeding}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {seeding ? 'Loading Sample Data...' : 'Load Sample Data'}
            </button>
          </div>
        </div>
      )}

      {/* 8 Summary KPI Cards */}
      {analytics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              title: 'Total Products',
              value: formatIndianNumber(analytics.totalProducts),
              sub: `${analytics.availableStockProducts} healthy stock SKUs`,
              icon: Package,
              tone: 'text-[#2563EB] bg-[#2563EB]/10',
            },
            {
              title: 'Total Stock Quantity',
              value: formatIndianNumber(analytics.totalStockQty),
              sub: 'Units currently in warehouse',
              icon: Boxes,
              tone: 'text-[#14213D] bg-slate-100',
            },
            {
              title: 'Total Sales',
              value: formatIndianNumber(analytics.totalSalesCount),
              sub: 'Confirmed invoices in period',
              icon: ShoppingCart,
              tone: 'text-[#16A34A] bg-emerald-50',
            },
            {
              title: 'Total Revenue',
              value: formatINR(analytics.totalRevenue),
              sub:
                analytics.revenueDeltaPct !== null
                  ? `${analytics.revenueDeltaPct >= 0 ? '+' : ''}${analytics.revenueDeltaPct.toFixed(1)}% vs prior period`
                  : 'Confirmed sales total',
              icon: IndianRupee,
              tone: 'text-[#16A34A] bg-emerald-50',
            },
            {
              title: 'Total Purchases',
              value: formatINR(analytics.totalPurchasesAmount),
              sub: 'Received PO total in period',
              icon: Truck,
              tone: 'text-[#2563EB] bg-[#2563EB]/10',
            },
            {
              title: 'Low Stock Products',
              value: formatIndianNumber(analytics.lowStockCount),
              sub: `${analytics.outOfStockProducts} out of stock · ${analytics.lowStockProducts} low`,
              icon: AlertTriangle,
              tone: analytics.lowStockCount > 0 ? 'text-[#DC2626] bg-red-50' : 'text-[#16A34A] bg-emerald-50',
            },
            {
              title: 'Total Customers',
              value: formatIndianNumber(analytics.customerCount),
              sub: 'Registered business buyers',
              icon: Users,
              tone: 'text-[#14213D] bg-slate-100',
            },
            {
              title: 'Pending Payments',
              value: formatINR(analytics.pendingPayments),
              sub: 'Customer receivables due',
              icon: Clock,
              tone: analytics.pendingPayments > 0 ? 'text-[#D97706] bg-amber-50' : 'text-[#16A34A] bg-emerald-50',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#64748B]">{card.title}</span>
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.tone}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <p className="font-mono text-2xl font-bold text-[#14213D] mt-3 tabular-nums">
                  {card.value}
                </p>
                <p className="text-xs text-[#64748B] mt-1">{card.sub}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts Row */}
      {analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#14213D]">
                  Sales vs Purchases (6-Month Trend)
                </h2>
                <p className="text-xs text-[#64748B]">Confirmed sales revenue vs received purchase spend</p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val) => formatINR(Number(val ?? 0))}
                    contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="sales" name="Sales Revenue (₹)" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="purchases" name="Purchases (₹)" fill="#14213D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col">
            <h2 className="font-display text-base font-semibold text-[#14213D]">
              Stock Distribution by Category
            </h2>
            <p className="text-xs text-[#64748B] mb-3">Units on hand per product category</p>

            {analytics.categoryStock.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-[#64748B]">
                No product stock recorded yet.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.categoryStock}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {analytics.categoryStock.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => `${formatIndianNumber(Number(val ?? 0))} units`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="mt-2 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <p className="font-mono font-semibold text-[#16A34A] tabular-nums">
                  {analytics.availableStockProducts}
                </p>
                <p className="text-[#64748B]">Healthy</p>
              </div>
              <div>
                <p className="font-mono font-semibold text-[#D97706] tabular-nums">
                  {analytics.lowStockProducts}
                </p>
                <p className="text-[#64748B]">Low Stock</p>
              </div>
              <div>
                <p className="font-mono font-semibold text-[#DC2626] tabular-nums">
                  {analytics.outOfStockProducts}
                </p>
                <p className="text-[#64748B]">Out of Stock</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Selling & Recent Transactions */}
      {analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-[#14213D]">Top-Selling Products</h2>
              <Link to="/reports" className="text-xs font-medium text-[#2563EB] hover:underline">
                Full Report
              </Link>
            </div>
            {analytics.topProducts.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">
                No confirmed sales in the selected period.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {analytics.topProducts.map((item) => (
                  <div key={item.sku} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1E293B] truncate">{item.name}</p>
                      <p className="text-xs text-[#64748B] font-mono">
                        {item.sku} · {formatIndianNumber(item.qty)} sold
                      </p>
                    </div>
                    <p className="font-mono text-sm font-semibold text-[#14213D] tabular-nums shrink-0">
                      {formatINR(item.revenue)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-[#14213D]">Recent Transactions</h2>
              <Link to="/sales" className="text-xs font-medium text-[#2563EB] hover:underline">
                View Sales
              </Link>
            </div>
            {analytics.recentTx.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">No recent transactions yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-[#64748B]">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Type</th>
                      <th className="py-2 pr-3 font-medium">Reference</th>
                      <th className="py-2 pr-3 font-medium">Party</th>
                      <th className="py-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.recentTx.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 pr-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatDateDDMMYYYY(tx.date)}
                        </td>
                        <td className="py-2.5 pr-3 text-xs font-medium text-[#14213D]">{tx.type}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-[#2563EB] whitespace-nowrap">
                          {tx.ref}
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-[#1E293B] truncate max-w-[160px]">
                          {tx.party}
                        </td>
                        <td className="py-2.5 text-right font-mono text-xs font-semibold text-[#14213D] tabular-nums whitespace-nowrap">
                          {tx.amount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
