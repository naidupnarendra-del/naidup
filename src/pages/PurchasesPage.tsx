import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  PackageCheck,
  XCircle,
  Edit2,
  Trash2,
  CreditCard,
  Printer,
} from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { StatusLabel } from '@/src/components/common/StatusLabel';
import {
  cancelPurchaseOrder,
  createPurchase,
  fetchPurchases,
  receivePurchaseOrder,
  updateDraftPurchase,
  type PurchaseItemInput,
} from '@/src/services/purchases';
import { fetchProducts } from '@/src/services/products';
import { fetchSuppliersWithSummary, type SupplierSummary } from '@/src/services/suppliers';
import { recordPaymentTransaction } from '@/src/services/payments';
import { extractErrorMessage } from '@/src/services/firebase';
import type { PaymentMethod, Product, Purchase } from '@/src/types/database';
import { formatDateDDMMYYYY, formatINR, formatIndianNumber, todayISODate } from '@/src/utils/formatters';

const PAYMENT_METHODS: PaymentMethod[] = ['Bank Transfer', 'UPI', 'Cash', 'Card', 'Other'];

export default function PurchasesPage() {
  const { business, settings, refreshNotificationCount } = useAuth();
  const { showToast } = useToast();

  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [poNumber, setPoNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayISODate());
  const [items, setItems] = useState<PurchaseItemInput[]>([]);
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(0);
  const [amountPaid, setAmountPaid] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank Transfer');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [viewPo, setViewPo] = useState<Purchase | null>(null);
  const [payPo, setPayPo] = useState<Purchase | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Bank Transfer');
  const [payNote, setPayNote] = useState('');

  const loadData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const [poList, pList, sList] = await Promise.all([
        fetchPurchases(business.id),
        fetchProducts(business.id),
        fetchSuppliersWithSummary(business.id),
      ]);
      setPurchases(poList);
      setProducts(pList);
      setSuppliers(sList);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load purchases.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + Number(i.quantity) * Number(i.purchase_price), 0),
    [items]
  );
  const totalAmount = Math.max(0, subtotal - Number(discount || 0) + Number(tax || 0));

  const openNewPurchase = () => {
    const prefix = settings?.po_prefix || 'PO';
    setEditingId(null);
    setPoNumber(`${prefix}-${new Date().getFullYear()}-${String(purchases.length + 1).padStart(3, '0')}`);
    setSupplierId(suppliers[0]?.id ?? '');
    setPurchaseDate(todayISODate());
    setDiscount(0);
    setTax(0);
    setAmountPaid(0);
    setPaymentMethod('Bank Transfer');
    setNotes('');
    if (products.length > 0) {
      const first = products[0];
      setItems([
        {
          product_id: first.id,
          product_name: first.name,
          sku: first.sku,
          quantity: 5,
          purchase_price: Number(first.purchase_price),
        },
      ]);
    } else {
      setItems([]);
    }
    setFormOpen(true);
  };

  const openEditPO = (po: Purchase) => {
    setEditingId(po.id);
    setPoNumber(po.po_number);
    setSupplierId(po.supplier_id ?? '');
    setPurchaseDate(po.purchase_date);
    setDiscount(Number(po.discount));
    setTax(Number(po.tax));
    setAmountPaid(Number(po.amount_paid));
    setPaymentMethod(po.payment_method);
    setNotes(po.notes ?? '');
    setItems(
      (po.purchase_items ?? []).map((i) => ({
        product_id: i.product_id,
        product_name: i.product_name,
        sku: i.sku,
        quantity: Number(i.quantity),
        purchase_price: Number(i.purchase_price),
      }))
    );
    setFormOpen(true);
  };

  const addLineItem = () => {
    if (products.length === 0) return;
    const p = products[0];
    setItems((prev) => [
      ...prev,
      {
        product_id: p.id,
        product_name: p.name,
        sku: p.sku,
        quantity: 1,
        purchase_price: Number(p.purchase_price),
      },
    ]);
  };

  const savePO = async (targetStatus: 'draft' | 'ordered' | 'received') => {
    if (!business?.id) return;
    if (items.length === 0) {
      showToast('error', 'Add at least one product to the purchase order.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await updateDraftPurchase(business.id, editingId, {
          po_number: poNumber,
          supplier_id: supplierId || null,
          purchase_date: purchaseDate,
          discount: Number(discount || 0),
          tax: Number(tax || 0),
          amount_paid: Number(amountPaid || 0),
          payment_method: paymentMethod,
          notes,
          items,
          receiveNow: targetStatus === 'received',
        });
        showToast(
          'success',
          targetStatus === 'received' ? 'PO updated and stock received into inventory.' : 'PO updated.'
        );
      } else {
        await createPurchase(business.id, {
          po_number: poNumber,
          supplier_id: supplierId || null,
          purchase_date: purchaseDate,
          discount: Number(discount || 0),
          tax: Number(tax || 0),
          amount_paid: Number(amountPaid || 0),
          payment_method: paymentMethod,
          notes,
          items,
          initialStatus: targetStatus,
        });
        showToast(
          'success',
          targetStatus === 'received'
            ? 'Purchase received and stock increased.'
            : 'Purchase order saved (inventory unchanged until received).'
        );
      }
      setFormOpen(false);
      await Promise.all([loadData(), refreshNotificationCount()]);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to save purchase order.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceive = async (po: Purchase) => {
    if (!business?.id) return;
    try {
      await receivePurchaseOrder(business.id, po.id);
      showToast('success', `PO ${po.po_number} received and stock increased.`);
      await Promise.all([loadData(), refreshNotificationCount()]);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not receive purchase.'));
    }
  };

  const handleCancel = async (po: Purchase) => {
    if (!business?.id) return;
    try {
      await cancelPurchaseOrder(business.id, po.id, 'Purchase order cancelled by user');
      showToast('success', `PO ${po.po_number} cancelled.`);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Cannot cancel purchase.'));
    }
  };

  const handleSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !payPo) return;
    try {
      await recordPaymentTransaction({
        businessId: business.id,
        partyType: 'supplier',
        amount: Number(payAmount),
        paymentMethod: payMethod,
        paymentDate: todayISODate(),
        purchaseId: payPo.id,
        supplierId: payPo.supplier_id,
        referenceNote: payNote || `Payment for ${payPo.po_number}`,
      });
      showToast('success', 'Supplier payment recorded.');
      setPayPo(null);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Payment failed.'));
    }
  };

  const overview = useMemo(() => {
    const today = todayISODate();
    const active = purchases.filter((p) => p.status !== 'cancelled');
    return {
      totalCount: active.length,
      todayAmount: active
        .filter((p) => p.purchase_date === today)
        .reduce((s, x) => s + Number(x.total_amount), 0),
      pendingCount: active.filter((p) => p.status === 'draft' || p.status === 'ordered').length,
      totalAmount: purchases
        .filter((p) => p.status === 'received')
        .reduce((s, x) => s + Number(x.total_amount), 0),
    };
  }, [purchases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchases.filter((p) => {
      if (q && !`${p.po_number} ${p.supplier?.name ?? ''}`.toLowerCase().includes(q)) return false;
      if (supplierFilter !== 'all' && p.supplier_id !== supplierFilter) return false;
      if (dateFilter && p.purchase_date !== dateFilter) return false;
      return true;
    });
  }, [purchases, search, supplierFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Purchases &amp; Restocking</h1>
          <p className="text-sm text-[#64748B]">
            Only received purchase orders increase stock and update purchase cost
          </p>
        </div>
        <button
          type="button"
          onClick={openNewPurchase}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Create Purchase Order
        </button>
      </div>

      {/* Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Total Purchase Orders</p>
          <p className="font-mono text-xl font-bold text-[#14213D] mt-1.5 tabular-nums">
            {overview.totalCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Today&apos;s Purchases</p>
          <p className="font-mono text-xl font-bold text-[#2563EB] mt-1.5 tabular-nums">
            {formatINR(overview.todayAmount)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Pending Receipt</p>
          <p className="font-mono text-xl font-bold text-[#D97706] mt-1.5 tabular-nums">
            {overview.pendingCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Received Purchase Spend</p>
          <p className="font-mono text-xl font-bold text-[#14213D] mt-1.5 tabular-nums">
            {formatINR(overview.totalAmount)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO # or supplier..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="all">All Suppliers</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-[#64748B]">
              <tr>
                <th className="py-3 px-4 font-medium">PO #</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Supplier</th>
                <th className="py-3 px-4 font-medium text-right">Total Amount</th>
                <th className="py-3 px-4 font-medium text-right">Paid</th>
                <th className="py-3 px-4 font-medium text-right">Payable</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#64748B]">
                    Loading purchases...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#64748B]">
                    No purchase orders found.
                  </td>
                </tr>
              ) : (
                filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#14213D]">
                      {po.po_number}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B] tabular-nums">
                      {formatDateDDMMYYYY(po.purchase_date)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#14213D]">
                      {po.supplier?.name ?? 'General Supplier'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatINR(po.total_amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#16A34A] tabular-nums">
                      {formatINR(po.amount_paid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#DC2626] tabular-nums">
                      {formatINR(po.due_amount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        label={po.status.charAt(0).toUpperCase() + po.status.slice(1)}
                        tone={
                          po.status === 'received'
                            ? 'success'
                            : po.status === 'ordered'
                            ? 'warning'
                            : po.status === 'draft'
                            ? 'neutral'
                            : 'danger'
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewPo(po)}
                          className="p-1.5 rounded hover:bg-slate-100 text-[#64748B]"
                          title="View / Print PO"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {(po.status === 'draft' || po.status === 'ordered') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditPO(po)}
                              className="p-1.5 rounded hover:bg-slate-100 text-[#64748B] hover:text-[#2563EB]"
                              title="Edit PO"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReceive(po)}
                              className="p-1.5 rounded hover:bg-emerald-50 text-[#16A34A]"
                              title="Receive Stock"
                            >
                              <PackageCheck className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {po.status !== 'cancelled' && Number(po.due_amount) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayPo(po);
                              setPayAmount(Number(po.due_amount));
                              setPayMethod('Bank Transfer');
                              setPayNote('');
                            }}
                            className="p-1.5 rounded hover:bg-blue-50 text-[#2563EB]"
                            title="Record Supplier Payment"
                          >
                            <CreditCard className="w-4 h-4" />
                          </button>
                        )}
                        {po.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => void handleCancel(po)}
                            className="p-1.5 rounded hover:bg-red-50 text-[#DC2626]"
                            title="Cancel PO"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Purchase Order Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? `Edit Purchase Order — ${poNumber}` : 'Create Purchase Order'}
        subtitle="Only Received purchases increase product stock."
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">PO Number</label>
              <input
                type="text"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Purchase Date</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#F8FAFC] px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#14213D]">Purchase Items</span>
              <button
                type="button"
                onClick={addLineItem}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                + Add Product Row
              </button>
            </div>
            <div className="p-3 space-y-2">
              {items.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-12 sm:col-span-5">
                    <select
                      value={row.product_id}
                      onChange={(e) => {
                        const prod = products.find((p) => p.id === e.target.value);
                        if (!prod) return;
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  product_id: prod.id,
                                  product_name: prod.name,
                                  sku: prod.sku,
                                  purchase_price: Number(prod.purchase_price),
                                }
                              : r
                          )
                        );
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      value={row.quantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, quantity: val } : r))
                        );
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.purchase_price}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, purchase_price: val } : r))
                        );
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2 text-right font-mono text-xs font-semibold tabular-nums">
                    {formatINR(row.quantity * row.purchase_price)}
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-[#DC2626]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Discount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tax (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={tax}
                    onChange={(e) => setTax(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Amount Paid (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={totalAmount}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Discount</span>
                <span className="font-mono tabular-nums">- {formatINR(discount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Tax</span>
                <span className="font-mono tabular-nums">+ {formatINR(tax)}</span>
              </div>
              <div className="flex justify-between font-bold text-base text-[#14213D] border-t border-slate-200 pt-2">
                <span>Total Amount</span>
                <span className="font-mono tabular-nums">{formatINR(totalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void savePO('ordered')}
              className="rounded-lg border border-[#14213D] px-4 py-2 text-sm font-semibold text-[#14213D]"
            >
              Save Purchase Order
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void savePO('received')}
              className="rounded-lg bg-[#16A34A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#15803D]"
            >
              {submitting ? 'Processing...' : 'Save & Receive Stock'}
            </button>
          </div>
        </div>
      </Modal>

      {/* View PO Modal */}
      <Modal
        open={Boolean(viewPo)}
        onClose={() => setViewPo(null)}
        title={`Purchase Order ${viewPo?.po_number ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        {viewPo && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="font-semibold text-sm text-[#14213D]">{viewPo.supplier?.name ?? 'Supplier'}</p>
                <p className="text-[#64748B]">{viewPo.supplier?.company_name}</p>
              </div>
              <div className="text-right">
                <p className="font-mono font-bold text-[#14213D]">{viewPo.po_number}</p>
                <p className="text-[#64748B]">{formatDateDDMMYYYY(viewPo.purchase_date)}</p>
              </div>
            </div>
            <table className="w-full border border-slate-200">
              <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B]">
                <tr>
                  <th className="py-2 px-3 text-left">Product</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Unit Cost</th>
                  <th className="py-2 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(viewPo.purchase_items ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 px-3">{item.product_name}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatIndianNumber(item.quantity)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatINR(item.purchase_price)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                      {formatINR(item.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between items-center pt-2 no-print">
              <span className="font-mono font-bold text-sm">Total: {formatINR(viewPo.total_amount)}</span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                Print PO
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Supplier Payment Modal */}
      <Modal
        open={Boolean(payPo)}
        onClose={() => setPayPo(null)}
        title={`Pay Supplier — ${payPo?.po_number ?? ''}`}
        maxWidthClass="max-w-md"
      >
        {payPo && (
          <form onSubmit={handleSupplierPayment} className="space-y-4">
            <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-3 text-xs flex justify-between">
              <span className="text-[#64748B]">Outstanding Payable</span>
              <span className="font-mono font-bold text-[#DC2626]">{formatINR(payPo.due_amount)}</span>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={Number(payPo.due_amount)}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Reference Note</label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayPo(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white"
              >
                Record Payment
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
