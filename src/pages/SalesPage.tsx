import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  Printer,
  Download,
  CheckCircle,
  XCircle,
  RotateCcw,
  Edit2,
  Trash2,
  CreditCard,
} from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { StatusLabel } from '@/src/components/common/StatusLabel';
import {
  cancelOrReturnSale,
  confirmDraftSale,
  createSale,
  fetchSales,
  updateDraftSale,
  type SaleItemInput,
} from '@/src/services/sales';
import { fetchProducts } from '@/src/services/products';
import { fetchCustomersWithSummary, type CustomerSummary } from '@/src/services/customers';
import { recordPaymentTransaction } from '@/src/services/payments';
import { extractErrorMessage } from '@/src/services/firebase';
import type { PaymentMethod, Product, Sale } from '@/src/types/database';
import {
  downloadSaleInvoicePDF,
  formatDateDDMMYYYY,
  formatINR,
  formatIndianNumber,
  todayISODate,
} from '@/src/utils/formatters';

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Other'];

export default function SalesPage() {
  const { business, settings, refreshNotificationCount } = useAuth();
  const { showToast } = useToast();

  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  // Sale Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [saleDate, setSaleDate] = useState(todayISODate());
  const [items, setItems] = useState<SaleItemInput[]>([]);
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(0);
  const [amountPaid, setAmountPaid] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Invoice Preview Modal
  const [viewSale, setViewSale] = useState<Sale | null>(null);

  // Additional Payment Modal
  const [paySale, setPaySale] = useState<Sale | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payNote, setPayNote] = useState('');

  const loadData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const [sList, pList, cList] = await Promise.all([
        fetchSales(business.id),
        fetchProducts(business.id),
        fetchCustomersWithSummary(business.id),
      ]);
      setSales(sList);
      setProducts(pList.filter((p) => p.status === 'active'));
      setCustomers(cList);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load sales.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + Number(i.quantity) * Number(i.unit_price), 0),
    [items]
  );
  const grandTotal = Math.max(0, subtotal - Number(discount || 0) + Number(tax || 0));
  const dueAmount = Math.max(0, grandTotal - Math.min(Number(amountPaid || 0), grandTotal));

  const openNewSale = () => {
    const prefix = settings?.invoice_prefix || 'INV';
    const nextNum = `${prefix}-${new Date().getFullYear()}-${String(sales.length + 1).padStart(3, '0')}`;
    setEditingSaleId(null);
    setInvoiceNumber(nextNum);
    setCustomerId(customers[0]?.id ?? '');
    setSaleDate(todayISODate());
    setDiscount(0);
    setTax(0);
    setAmountPaid(0);
    setPaymentMethod('UPI');
    setNotes('');
    if (products.length > 0) {
      const first = products[0];
      setItems([
        {
          product_id: first.id,
          product_name: first.name,
          sku: first.sku,
          quantity: 1,
          unit_price: Number(first.selling_price),
          unit_cost: Number(first.purchase_price),
        },
      ]);
    } else {
      setItems([]);
    }
    setFormOpen(true);
  };

  const openEditDraft = (sale: Sale) => {
    setEditingSaleId(sale.id);
    setInvoiceNumber(sale.invoice_number);
    setCustomerId(sale.customer_id ?? '');
    setSaleDate(sale.sale_date);
    setDiscount(Number(sale.discount));
    setTax(Number(sale.tax));
    setAmountPaid(Number(sale.amount_paid));
    setPaymentMethod(sale.payment_method);
    setNotes(sale.notes ?? '');
    setItems(
      (sale.sale_items ?? []).map((i) => ({
        product_id: i.product_id,
        product_name: i.product_name,
        sku: i.sku,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
        unit_cost: Number(i.unit_cost),
      }))
    );
    setFormOpen(true);
  };

  const addLineItem = () => {
    if (products.length === 0) return;
    const prod = products[0];
    setItems((prev) => [
      ...prev,
      {
        product_id: prod.id,
        product_name: prod.name,
        sku: prod.sku,
        quantity: 1,
        unit_price: Number(prod.selling_price),
        unit_cost: Number(prod.purchase_price),
      },
    ]);
  };

  const updateLineProduct = (idx: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              product_id: prod.id,
              product_name: prod.name,
              sku: prod.sku,
              unit_price: Number(prod.selling_price),
              unit_cost: Number(prod.purchase_price),
            }
          : row
      )
    );
  };

  const applyDefaultGST = () => {
    const rate = Number(settings?.default_tax_rate ?? 18);
    const taxable = Math.max(0, subtotal - Number(discount || 0));
    setTax(Number(((taxable * rate) / 100).toFixed(2)));
  };

  const saveSale = async (confirmImmediately: boolean) => {
    if (!business?.id) return;
    if (items.length === 0) {
      showToast('error', 'Add at least one product to the invoice.');
      return;
    }
    if (items.some((i) => i.quantity <= 0 || i.unit_price < 0)) {
      showToast('error', 'All line items must have positive quantities and non-negative prices.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingSaleId) {
        await updateDraftSale(business.id, editingSaleId, {
          invoice_number: invoiceNumber,
          customer_id: customerId || null,
          sale_date: saleDate,
          discount: Number(discount || 0),
          tax: Number(tax || 0),
          amount_paid: Number(amountPaid || 0),
          payment_method: paymentMethod,
          notes,
          items,
          confirmAfterSave: confirmImmediately,
        });
        showToast('success', confirmImmediately ? 'Sale updated and confirmed.' : 'Draft sale updated.');
      } else {
        await createSale(business.id, {
          invoice_number: invoiceNumber,
          customer_id: customerId || null,
          sale_date: saleDate,
          discount: Number(discount || 0),
          tax: Number(tax || 0),
          amount_paid: Number(amountPaid || 0),
          payment_method: paymentMethod,
          notes,
          items,
          confirmImmediately,
        });
        showToast(
          'success',
          confirmImmediately
            ? 'Sale confirmed and stock deducted.'
            : 'Sale saved as draft (stock unchanged).'
        );
      }
      setFormOpen(false);
      await Promise.all([loadData(), refreshNotificationCount()]);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to process sale.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDraft = async (sale: Sale) => {
    if (!business?.id) return;
    try {
      await confirmDraftSale(business.id, sale.id);
      showToast('success', `Invoice ${sale.invoice_number} confirmed and stock updated.`);
      await Promise.all([loadData(), refreshNotificationCount()]);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not confirm sale.'));
    }
  };

  const handleCancelOrReturn = async (sale: Sale, action: 'cancel' | 'return') => {
    if (!business?.id) return;
    try {
      await cancelOrReturnSale(
        business.id,
        sale.id,
        action,
        action === 'return' ? 'Customer return processed' : 'Invoice cancelled'
      );
      showToast(
        'success',
        action === 'return'
          ? `Return processed for ${sale.invoice_number} and stock restored.`
          : `Invoice ${sale.invoice_number} cancelled.`
      );
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Action failed.'));
    }
  };

  const handleAdditionalPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !paySale) return;
    try {
      await recordPaymentTransaction({
        businessId: business.id,
        partyType: 'customer',
        amount: Number(payAmount),
        paymentMethod: payMethod,
        paymentDate: todayISODate(),
        saleId: paySale.id,
        customerId: paySale.customer_id,
        referenceNote: payNote || `Payment for ${paySale.invoice_number}`,
      });
      showToast('success', 'Customer payment recorded.');
      setPaySale(null);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Payment failed.'));
    }
  };

  const overview = useMemo(() => {
    const today = todayISODate();
    const confirmed = sales.filter((s) => s.status === 'confirmed');
    return {
      totalSales: confirmed.length,
      totalRevenue: confirmed.reduce((s, x) => s + Number(x.grand_total), 0),
      todaySales: confirmed
        .filter((s) => s.sale_date === today)
        .reduce((s, x) => s + Number(x.grand_total), 0),
      pendingPayments: confirmed.reduce((s, x) => s + Number(x.due_amount), 0),
      completedCount: confirmed.filter((s) => s.payment_status === 'paid').length,
    };
  }, [sales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (
        q &&
        !`${s.invoice_number} ${s.customer?.full_name ?? ''}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (dateFilter && s.sale_date !== dateFilter) return false;
      return true;
    });
  }, [sales, search, statusFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Sales &amp; Invoicing</h1>
          <p className="text-sm text-[#64748B]">
            Draft quotes safely or confirm invoices to atomically deduct inventory
          </p>
        </div>
        <button
          type="button"
          onClick={openNewSale}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Create Sale
        </button>
      </div>

      {/* Overview KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Confirmed Sales</p>
          <p className="font-mono text-xl font-bold text-[#14213D] mt-1.5 tabular-nums">
            {overview.totalSales}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Total Revenue</p>
          <p className="font-mono text-xl font-bold text-[#16A34A] mt-1.5 tabular-nums">
            {formatINR(overview.totalRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Today&apos;s Sales</p>
          <p className="font-mono text-xl font-bold text-[#2563EB] mt-1.5 tabular-nums">
            {formatINR(overview.todaySales)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Pending Payments</p>
          <p className="font-mono text-xl font-bold text-[#D97706] mt-1.5 tabular-nums">
            {formatINR(overview.pendingPayments)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Fully Paid Invoices</p>
          <p className="font-mono text-xl font-bold text-[#14213D] mt-1.5 tabular-nums">
            {overview.completedCount}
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
            placeholder="Search invoice # or customer..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="draft">Draft</option>
          <option value="returned">Returned</option>
          <option value="cancelled">Cancelled</option>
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
                <th className="py-3 px-4 font-medium">Invoice #</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium text-right">Grand Total</th>
                <th className="py-3 px-4 font-medium text-right">Paid</th>
                <th className="py-3 px-4 font-medium text-right">Due</th>
                <th className="py-3 px-4 font-medium">Order Status</th>
                <th className="py-3 px-4 font-medium">Payment</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#64748B]">
                    Loading sales...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#64748B]">
                    No invoices found.
                  </td>
                </tr>
              ) : (
                filtered.map((sale) => (
                  <tr key={sale.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                      {sale.invoice_number}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                      {formatDateDDMMYYYY(sale.sale_date)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#14213D]">
                      {sale.customer?.full_name ?? 'Walk-in Customer'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {formatINR(sale.grand_total)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#16A34A] tabular-nums whitespace-nowrap">
                      {formatINR(sale.amount_paid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#DC2626] tabular-nums whitespace-nowrap">
                      {formatINR(sale.due_amount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        label={sale.status.charAt(0).toUpperCase() + sale.status.slice(1)}
                        tone={
                          sale.status === 'confirmed'
                            ? 'success'
                            : sale.status === 'draft'
                            ? 'neutral'
                            : sale.status === 'returned'
                            ? 'info'
                            : 'danger'
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B] capitalize">
                      {sale.payment_status.replace('_', ' ')} ({sale.payment_method})
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewSale(sale)}
                          className="p-1.5 rounded hover:bg-slate-100 text-[#64748B] hover:text-[#14213D]"
                          title="View / Print Invoice"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadSaleInvoicePDF(sale, business, settings)}
                          className="p-1.5 rounded hover:bg-slate-100 text-[#64748B] hover:text-[#2563EB]"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {sale.status === 'draft' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditDraft(sale)}
                              className="p-1.5 rounded hover:bg-slate-100 text-[#64748B] hover:text-[#2563EB]"
                              title="Edit Draft"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleConfirmDraft(sale)}
                              className="p-1.5 rounded hover:bg-emerald-50 text-[#16A34A]"
                              title="Confirm Sale"
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {sale.status === 'confirmed' && Number(sale.due_amount) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaySale(sale);
                              setPayAmount(Number(sale.due_amount));
                              setPayMethod('UPI');
                              setPayNote('');
                            }}
                            className="p-1.5 rounded hover:bg-blue-50 text-[#2563EB]"
                            title="Record Payment"
                          >
                            <CreditCard className="w-4 h-4" />
                          </button>
                        )}
                        {sale.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => void handleCancelOrReturn(sale, 'return')}
                            className="p-1.5 rounded hover:bg-amber-50 text-[#D97706]"
                            title="Return Sale (Restore Stock)"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                        {(sale.status === 'draft' || sale.status === 'confirmed') && (
                          <button
                            type="button"
                            onClick={() => void handleCancelOrReturn(sale, 'cancel')}
                            className="p-1.5 rounded hover:bg-red-50 text-[#DC2626]"
                            title="Cancel Sale"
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

      {/* Create / Edit Sale Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingSaleId ? `Edit Draft Sale — ${invoiceNumber}` : 'Create New Sale'}
        subtitle="Draft invoices do not deduct stock; Confirmed invoices atomically validate and deduct stock."
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Invoice Number</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Sale Date</label>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#F8FAFC] px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#14213D]">Invoice Line Items</span>
              <button
                type="button"
                onClick={addLineItem}
                disabled={products.length === 0}
                className="text-xs font-semibold text-[#2563EB] hover:underline disabled:opacity-50"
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
                      onChange={(e) => updateLineProduct(idx, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) — Stock: {p.current_stock}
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
                      placeholder="Qty"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.unit_price}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, unit_price: val } : r))
                        );
                      }}
                      placeholder="Price"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2 text-right font-mono text-xs font-semibold tabular-nums">
                    {formatINR(row.quantity * row.unit_price)}
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-[#DC2626] hover:bg-red-50 rounded"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Totals & Payment */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Discount (₹)</label>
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
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#1E293B]">Tax / GST (₹)</label>
                    <button
                      type="button"
                      onClick={applyDefaultGST}
                      className="text-[11px] font-medium text-[#2563EB] hover:underline"
                    >
                      Apply {settings?.default_tax_rate ?? 18}% GST
                    </button>
                  </div>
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
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Amount Paid (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={grandTotal}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Payment Method</label>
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
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery or billing instructions"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2.5 text-sm">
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
              <div className="border-t border-slate-200 pt-2.5 flex justify-between font-bold text-base text-[#14213D]">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatINR(grandTotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#16A34A]">
                <span>Amount Paid</span>
                <span className="font-mono tabular-nums">{formatINR(amountPaid)}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-[#DC2626]">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums">{formatINR(dueAmount)}</span>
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
              onClick={() => void saveSale(false)}
              className="rounded-lg border border-[#14213D] px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-slate-50 disabled:opacity-60"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void saveSale(true)}
              className="rounded-lg bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {submitting ? 'Processing...' : 'Confirm Sale & Deduct Stock'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={Boolean(viewSale)}
        onClose={() => setViewSale(null)}
        title={`Invoice ${viewSale?.invoice_number ?? ''}`}
        maxWidthClass="max-w-3xl"
      >
        {viewSale && (
          <div className="space-y-6">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#14213D]">
                  {business?.name ?? 'STOCKIFY Business'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {[business?.address, business?.city, business?.state, business?.postal_code]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {business?.gstin && (
                  <p className="text-xs font-mono text-[#1E293B] mt-1">GSTIN: {business.gstin}</p>
                )}
              </div>
              <div className="text-right text-xs">
                <p className="font-mono font-bold text-sm text-[#2563EB]">{viewSale.invoice_number}</p>
                <p className="text-[#64748B] mt-0.5">Date: {formatDateDDMMYYYY(viewSale.sale_date)}</p>
                <p className="uppercase font-semibold mt-0.5 text-[#14213D]">{viewSale.status}</p>
              </div>
            </div>

            <div className="text-xs">
              <p className="font-semibold text-[#14213D]">Bill To:</p>
              <p className="text-[#1E293B] mt-0.5">{viewSale.customer?.full_name ?? 'Walk-in Customer'}</p>
              {viewSale.customer?.phone && <p className="text-[#64748B]">{viewSale.customer.phone}</p>}
            </div>

            <table className="w-full text-xs text-left border border-slate-200">
              <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B]">
                <tr>
                  <th className="py-2 px-3">Product</th>
                  <th className="py-2 px-3">SKU</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Unit Price</th>
                  <th className="py-2 px-3 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(viewSale.sale_items ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 px-3 font-medium">{item.product_name}</td>
                    <td className="py-2 px-3 font-mono">{item.sku}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatIndianNumber(item.quantity)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatINR(item.unit_price)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                      {formatINR(item.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-64 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Subtotal</span>
                  <span className="font-mono tabular-nums">{formatINR(viewSale.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Discount</span>
                  <span className="font-mono tabular-nums">{formatINR(viewSale.discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Tax</span>
                  <span className="font-mono tabular-nums">{formatINR(viewSale.tax)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[#14213D] border-t border-slate-200 pt-1.5">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">{formatINR(viewSale.grand_total)}</span>
                </div>
                <div className="flex justify-between text-[#16A34A]">
                  <span>Paid</span>
                  <span className="font-mono tabular-nums">{formatINR(viewSale.amount_paid)}</span>
                </div>
                <div className="flex justify-between text-[#DC2626] font-semibold">
                  <span>Balance Due</span>
                  <span className="font-mono tabular-nums">{formatINR(viewSale.due_amount)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#14213D]"
              >
                <Printer className="w-4 h-4" />
                Print Invoice
              </button>
              <button
                type="button"
                onClick={() => downloadSaleInvoicePDF(viewSale, business, settings)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Record Additional Customer Payment Modal */}
      <Modal
        open={Boolean(paySale)}
        onClose={() => setPaySale(null)}
        title={`Record Payment — ${paySale?.invoice_number ?? ''}`}
        maxWidthClass="max-w-md"
      >
        {paySale && (
          <form onSubmit={handleAdditionalPayment} className="space-y-4">
            <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-3 text-xs flex justify-between">
              <span className="text-[#64748B]">Outstanding Balance Due</span>
              <span className="font-mono font-bold text-[#DC2626]">{formatINR(paySale.due_amount)}</span>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Payment Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={Number(paySale.due_amount)}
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
                placeholder="UPI Ref / Cheque # / NEFT"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaySale(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Payment
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
