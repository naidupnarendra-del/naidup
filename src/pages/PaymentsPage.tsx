import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Printer, CreditCard } from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { fetchPayments, recordPaymentTransaction } from '@/src/services/payments';
import { fetchSales } from '@/src/services/sales';
import { fetchPurchases } from '@/src/services/purchases';
import { extractErrorMessage } from '@/src/services/firebase';
import type { Payment, PaymentMethod, Purchase, Sale } from '@/src/types/database';
import { formatDateDDMMYYYY, formatINR, todayISODate } from '@/src/utils/formatters';

const METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Other'];

export default function PaymentsPage() {
  const { business } = useAuth();
  const { showToast } = useToast();

  const [payments, setPayments] = useState<Payment[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [partyType, setPartyType] = useState<'customer' | 'supplier'>('customer');
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [selectedPoId, setSelectedPoId] = useState('');
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [paymentDate, setPaymentDate] = useState(todayISODate());
  const [referenceNote, setReferenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [receipt, setReceipt] = useState<Payment | null>(null);

  const loadData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const [payList, saleList, poList] = await Promise.all([
        fetchPayments(business.id),
        fetchSales(business.id),
        fetchPurchases(business.id),
      ]);
      setPayments(payList);
      setSales(saleList);
      setPurchases(poList);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load payments.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openSalesWithDue = useMemo(
    () => sales.filter((s) => s.status === 'confirmed' && Number(s.due_amount) > 0),
    [sales]
  );

  const openPurchasesWithDue = useMemo(
    () => purchases.filter((p) => p.status !== 'cancelled' && Number(p.due_amount) > 0),
    [purchases]
  );

  const openRecordModal = (type: 'customer' | 'supplier') => {
    setPartyType(type);
    setPaymentDate(todayISODate());
    setMethod(type === 'customer' ? 'UPI' : 'Bank Transfer');
    setReferenceNote('');
    if (type === 'customer') {
      const first = openSalesWithDue[0];
      setSelectedSaleId(first?.id ?? '');
      setAmount(first ? Number(first.due_amount) : 0);
    } else {
      const first = openPurchasesWithDue[0];
      setSelectedPoId(first?.id ?? '');
      setAmount(first ? Number(first.due_amount) : 0);
    }
    setModalOpen(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id) return;
    setSubmitting(true);
    try {
      const sale = openSalesWithDue.find((s) => s.id === selectedSaleId);
      const po = openPurchasesWithDue.find((p) => p.id === selectedPoId);

      await recordPaymentTransaction({
        businessId: business.id,
        partyType,
        amount: Number(amount),
        paymentMethod: method,
        paymentDate,
        saleId: partyType === 'customer' ? selectedSaleId || null : null,
        customerId: partyType === 'customer' ? sale?.customer_id ?? null : null,
        purchaseId: partyType === 'supplier' ? selectedPoId || null : null,
        supplierId: partyType === 'supplier' ? po?.supplier_id ?? null : null,
        referenceNote,
      });

      showToast('success', 'Payment recorded and balance updated.');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Payment failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const summary = useMemo(() => {
    const received = payments
      .filter((p) => p.party_type === 'customer')
      .reduce((s, x) => s + Number(x.amount), 0);
    const customerDue = openSalesWithDue.reduce((s, x) => s + Number(x.due_amount), 0);
    const supplierDue = openPurchasesWithDue.reduce((s, x) => s + Number(x.due_amount), 0);
    return { received, customerDue, supplierDue };
  }, [payments, openSalesWithDue, openPurchasesWithDue]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      const partyName = p.customer?.full_name || p.supplier?.name || '';
      const docRef = p.sale?.invoice_number || p.purchase?.po_number || '';
      if (q && !`${p.payment_number} ${partyName} ${docRef}`.toLowerCase().includes(q)) {
        return false;
      }
      if (methodFilter !== 'all' && p.payment_method !== methodFilter) return false;
      if (dateFilter && p.payment_date !== dateFilter) return false;
      return true;
    });
  }, [payments, search, methodFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Payments &amp; Receipts</h1>
          <p className="text-sm text-[#64748B]">
            Record customer collections and supplier settlements with balance verification
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openRecordModal('customer')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D]"
          >
            <Plus className="w-4 h-4" />
            Record Customer Payment
          </button>
          <button
            type="button"
            onClick={() => openRecordModal('supplier')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14213D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2F56]"
          >
            <Plus className="w-4 h-4" />
            Record Supplier Payment
          </button>
        </div>
      </div>

      {/* Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-[#64748B]">Total Payments Received</p>
          <p className="font-mono text-2xl font-bold text-[#16A34A] mt-2 tabular-nums">
            {formatINR(summary.received)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-[#64748B]">Customer Outstanding Amount</p>
          <p className="font-mono text-2xl font-bold text-[#DC2626] mt-2 tabular-nums">
            {formatINR(summary.customerDue)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-[#64748B]">Supplier Outstanding Amount</p>
          <p className="font-mono text-2xl font-bold text-[#D97706] mt-2 tabular-nums">
            {formatINR(summary.supplierDue)}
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
            placeholder="Search payment #, party, invoice/PO..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="all">All Payment Methods</option>
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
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
                <th className="py-3 px-4 font-medium">Payment #</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Party</th>
                <th className="py-3 px-4 font-medium">Reference Doc</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#64748B]">
                    Loading payments...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#64748B]">
                    <CreditCard className="w-7 h-7 mx-auto mb-2 opacity-60" />
                    No payments recorded yet.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-mono text-xs text-[#14213D]">{p.payment_number}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B] tabular-nums">
                      {formatDateDDMMYYYY(p.payment_date)}
                    </td>
                    <td className="py-3 px-4 text-xs capitalize">
                      {p.party_type === 'customer' ? 'Customer In' : 'Supplier Out'}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#14213D]">
                      {p.customer?.full_name || p.supplier?.name || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#2563EB]">
                      {p.sale?.invoice_number || p.purchase?.po_number || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">{p.payment_method}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums ${
                        p.party_type === 'customer' ? 'text-[#16A34A]' : 'text-[#14213D]'
                      }`}
                    >
                      {formatINR(p.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setReceipt(p)}
                        className="p-1.5 rounded hover:bg-slate-100 text-[#64748B]"
                        title="Print Receipt"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={partyType === 'customer' ? 'Record Customer Payment' : 'Record Supplier Payment'}
        subtitle="Overpayment beyond outstanding document balance is automatically prevented."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          {partyType === 'customer' ? (
            <div>
              <label className="block text-xs font-medium mb-1">Pending Customer Invoice</label>
              {openSalesWithDue.length === 0 ? (
                <p className="text-xs text-[#64748B]">All confirmed sales invoices are fully paid.</p>
              ) : (
                <select
                  value={selectedSaleId}
                  onChange={(e) => {
                    setSelectedSaleId(e.target.value);
                    const found = openSalesWithDue.find((s) => s.id === e.target.value);
                    if (found) setAmount(Number(found.due_amount));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {openSalesWithDue.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.invoice_number} — {s.customer?.full_name ?? 'Walk-in'} (Due: {formatINR(s.due_amount)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium mb-1">Pending Supplier PO</label>
              {openPurchasesWithDue.length === 0 ? (
                <p className="text-xs text-[#64748B]">All supplier purchase orders are settled.</p>
              ) : (
                <select
                  value={selectedPoId}
                  onChange={(e) => {
                    setSelectedPoId(e.target.value);
                    const found = openPurchasesWithDue.find((p) => p.id === e.target.value);
                    if (found) setAmount(Number(found.due_amount));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {openPurchasesWithDue.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.po_number} — {p.supplier?.name ?? 'Supplier'} (Due: {formatINR(p.due_amount)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date</label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Payment Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {METHODS.map((m) => (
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
              value={referenceNote}
              onChange={(e) => setReferenceNote(e.target.value)}
              placeholder="Transaction ID / UTR / Cheque #"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                (partyType === 'customer' && openSalesWithDue.length === 0) ||
                (partyType === 'supplier' && openPurchasesWithDue.length === 0)
              }
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Receipt Modal */}
      <Modal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title="Payment Receipt"
        maxWidthClass="max-w-md"
      >
        {receipt && (
          <div className="space-y-4 text-sm">
            <div className="border-b border-slate-200 pb-3 flex justify-between">
              <div>
                <p className="font-display font-bold text-[#14213D]">{business?.name}</p>
                <p className="text-xs text-[#64748B]">Official Payment Receipt</p>
              </div>
              <p className="font-mono text-xs font-semibold">{receipt.payment_number}</p>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Date</span>
                <span className="tabular-nums">{formatDateDDMMYYYY(receipt.payment_date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Party</span>
                <span className="font-medium">
                  {receipt.customer?.full_name || receipt.supplier?.name || '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Method</span>
                <span>{receipt.payment_method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Reference</span>
                <span>{receipt.sale?.invoice_number || receipt.purchase?.po_number || '—'}</span>
              </div>
              <div className="flex justify-between font-bold text-base text-[#14213D] border-t border-slate-200 pt-2">
                <span>Amount</span>
                <span className="font-mono tabular-nums">{formatINR(receipt.amount)}</span>
              </div>
            </div>
            <div className="flex justify-end pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14213D] px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
