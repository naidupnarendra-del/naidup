import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SlidersHorizontal, Search, AlertTriangle, CheckCircle2, XCircle, Boxes } from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { StatusLabel } from '@/src/components/common/StatusLabel';
import { stockAdjustmentSchema } from '@/src/validations/schemas';
import { fetchProducts } from '@/src/services/products';
import { adjustProductStock, fetchStockMovements } from '@/src/services/inventory';
import { extractErrorMessage } from '@/src/services/firebase';
import type { AdjustmentType, Product, StockMovement } from '@/src/types/database';
import { formatDateDDMMYYYY, formatINR, formatIndianNumber, todayISODate } from '@/src/utils/formatters';

type AdjustmentFormValues = {
  product_id: string;
  adjustment_type: AdjustmentType;
  quantity: number;
  reason: string;
  movement_date: string;
  notes?: string;
};

export default function InventoryPage() {
  const { business, refreshNotificationCount } = useAuth();
  const { showToast } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'available' | 'low' | 'out'>('all');
  const [adjustOpen, setAdjustOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AdjustmentFormValues>({
    resolver: zodResolver(stockAdjustmentSchema) as never,
    defaultValues: {
      adjustment_type: 'Stock In',
      quantity: 1,
      movement_date: todayISODate(),
      reason: 'Stock replenishment',
    },
  });

  const selectedAdjType = watch('adjustment_type');

  const loadData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const [prods, movs] = await Promise.all([
        fetchProducts(business.id),
        fetchStockMovements(business.id, 100),
      ]);
      setProducts(prods);
      setMovements(movs);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load inventory.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openAdjustModal = (productId?: string, type: AdjustmentType = 'Stock In') => {
    reset({
      product_id: productId ?? products[0]?.id ?? '',
      adjustment_type: type,
      quantity: 1,
      reason: type === 'Stock In' ? 'Manual stock receipt' : type === 'Stock Out' ? 'Damaged / Expired' : 'Physical count correction',
      movement_date: todayISODate(),
      notes: '',
    });
    setAdjustOpen(true);
  };

  const onSubmitAdjustment = async (values: AdjustmentFormValues) => {
    if (!business?.id) return;
    try {
      await adjustProductStock({
        businessId: business.id,
        productId: values.product_id,
        adjustmentType: values.adjustment_type,
        quantity: Number(values.quantity),
        reason: values.reason,
        notes: values.notes,
        movementDate: values.movement_date,
      });
      showToast('success', 'Inventory adjusted and movement recorded.');
      setAdjustOpen(false);
      await Promise.all([loadData(), refreshNotificationCount()]);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Stock adjustment failed.'));
    }
  };

  const overview = useMemo(() => {
    const totalUnits = products.reduce((sum, p) => sum + Number(p.current_stock), 0);
    const availableCount = products.filter(
      (p) => Number(p.current_stock) > Number(p.min_stock_level)
    ).length;
    const lowCount = products.filter(
      (p) => Number(p.current_stock) > 0 && Number(p.current_stock) <= Number(p.min_stock_level)
    ).length;
    const outCount = products.filter((p) => Number(p.current_stock) === 0).length;
    const valuation = products.reduce(
      (sum, p) => sum + Number(p.current_stock) * Number(p.purchase_price),
      0
    );
    return { totalUnits, availableCount, lowCount, outCount, valuation };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !`${p.name} ${p.sku}`.toLowerCase().includes(q)) return false;
      const stock = Number(p.current_stock);
      const min = Number(p.min_stock_level);
      if (stockFilter === 'available' && stock <= min) return false;
      if (stockFilter === 'low' && (stock === 0 || stock > min)) return false;
      if (stockFilter === 'out' && stock !== 0) return false;
      return true;
    });
  }, [products, search, stockFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Inventory Control</h1>
          <p className="text-sm text-[#64748B]">
            Real-time stock balances, valuation, low-stock alerts, and immutable movement audit trail
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAdjustModal()}
          disabled={products.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 self-start sm:self-auto"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Adjust Stock
        </button>
      </div>

      {/* Overview KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Total Stock Units</span>
            <Boxes className="w-4 h-4 text-[#2563EB]" />
          </div>
          <p className="font-mono text-xl font-bold text-[#14213D] mt-2 tabular-nums">
            {formatIndianNumber(overview.totalUnits)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Available SKUs</span>
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="font-mono text-xl font-bold text-[#16A34A] mt-2 tabular-nums">
            {overview.availableCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Low Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="font-mono text-xl font-bold text-[#D97706] mt-2 tabular-nums">
            {overview.lowCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Out of Stock</span>
            <XCircle className="w-4 h-4 text-[#DC2626]" />
          </div>
          <p className="font-mono text-xl font-bold text-[#DC2626] mt-2 tabular-nums">
            {overview.outCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs text-[#64748B]">Stock Valuation (Cost)</span>
          <p className="font-mono text-xl font-bold text-[#14213D] mt-2 tabular-nums">
            {formatINR(overview.valuation)}
          </p>
        </div>
      </div>

      {/* Stock Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inventory by product or SKU..."
              className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['all', 'All'],
                ['available', 'Healthy'],
                ['low', 'Low Stock'],
                ['out', 'Out of Stock'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStockFilter(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                  stockFilter === key ? 'bg-white text-[#14213D] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-[#64748B]">
              <tr>
                <th className="py-3 px-4 font-medium">Product</th>
                <th className="py-3 px-4 font-medium">SKU</th>
                <th className="py-3 px-4 font-medium text-right">Current Stock</th>
                <th className="py-3 px-4 font-medium text-right">Min Level</th>
                <th className="py-3 px-4 font-medium text-right">Valuation (Cost)</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Quick Operations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#64748B]">
                    Loading inventory...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#64748B]">
                    No matching inventory items.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const stock = Number(p.current_stock);
                  const min = Number(p.min_stock_level);
                  const tone = stock === 0 ? 'danger' : stock <= min ? 'warning' : 'success';
                  const label = stock === 0 ? 'Out of Stock' : stock <= min ? 'Low Stock' : 'In Stock';
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-medium text-[#14213D]">{p.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#64748B]">{p.sku}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                        {formatIndianNumber(stock)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#64748B] tabular-nums">
                        {formatIndianNumber(min)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        {formatINR(stock * Number(p.purchase_price))}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel label={label} tone={tone} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openAdjustModal(p.id, 'Stock In')}
                          className="text-xs font-medium text-[#16A34A] hover:underline"
                        >
                          + Stock In
                        </button>
                        <button
                          type="button"
                          onClick={() => openAdjustModal(p.id, 'Stock Out')}
                          className="text-xs font-medium text-[#DC2626] hover:underline"
                        >
                          - Stock Out
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Movement History */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-[#14213D]">
            Stock Movement History
          </h2>
          <p className="text-xs text-[#64748B]">
            Every stock receipt, confirmed sale, return, and manual correction
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-4 font-medium">Product</th>
                <th className="py-2.5 px-4 font-medium">Movement Type</th>
                <th className="py-2.5 px-4 font-medium text-right">Change</th>
                <th className="py-2.5 px-4 font-medium text-right">Previous</th>
                <th className="py-2.5 px-4 font-medium text-right">New Stock</th>
                <th className="py-2.5 px-4 font-medium">Reason / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[#64748B]">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">
                      {formatDateDDMMYYYY(m.movement_date)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#14213D]">
                      {m.product?.name ?? 'Product'}{' '}
                      <span className="font-mono text-[#64748B]">({m.product?.sku})</span>
                    </td>
                    <td className="py-2.5 px-4 capitalize">{m.movement_type.replace('_', ' ')}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                        Number(m.quantity) >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {Number(m.quantity) > 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#64748B]">
                      {m.previous_stock}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                      {m.new_stock}
                    </td>
                    <td className="py-2.5 px-4 text-[#64748B]">
                      {m.reason}
                      {m.notes ? ` — ${m.notes}` : ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Adjustment Modal */}
      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Adjust Product Stock"
        subtitle="Negative stock is automatically prevented by database transaction locks"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit(onSubmitAdjustment)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1">Product</label>
            <select
              {...register('product_id')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Available: {p.current_stock}
                </option>
              ))}
            </select>
            {errors.product_id && <p className="text-xs text-[#DC2626] mt-1">{errors.product_id.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Adjustment Type</label>
              <select
                {...register('adjustment_type')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Stock In">Stock In</option>
                <option value="Stock Out">Stock Out</option>
                <option value="Correction">Correction</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                {selectedAdjType === 'Correction' ? 'New Exact Stock' : 'Quantity'}
              </label>
              <input
                type="number"
                step="0.001"
                {...register('quantity')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {errors.quantity && <p className="text-xs text-[#DC2626] mt-1">{errors.quantity.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Date</label>
              <input
                type="date"
                {...register('movement_date')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1">Reason</label>
            <input
              type="text"
              {...register('reason')}
              placeholder="e.g. Physical audit adjustment, Damaged item"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.reason && <p className="text-xs text-[#DC2626] mt-1">{errors.reason.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1">Notes</label>
            <textarea
              rows={2}
              {...register('notes')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {isSubmitting ? 'Applying...' : 'Apply Stock Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
