import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, Edit2, Trash2, Eye, Users } from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { customerSchema } from '@/src/validations/schemas';
import {
  createCustomer,
  deleteCustomer,
  fetchCustomerSales,
  fetchCustomersWithSummary,
  updateCustomer,
  type CustomerSummary,
} from '@/src/services/customers';
import { extractErrorMessage } from '@/src/services/firebase';
import type { Sale } from '@/src/types/database';
import { formatDateDDMMYYYY, formatINR, todayISODate } from '@/src/utils/formatters';

type CustomerFormValues = {
  customer_code: string;
  full_name: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  registration_date: string;
};

export default function CustomersPage() {
  const { business } = useAuth();
  const { showToast } = useToast();

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerSummary | null>(null);
  const [detailCustomer, setDetailCustomer] = useState<CustomerSummary | null>(null);
  const [detailSales, setDetailSales] = useState<Sale[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
  });

  const loadData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const list = await fetchCustomersWithSummary(business.id);
      setCustomers(list);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load customers.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    reset({
      customer_code: `CUST-${String(customers.length + 1).padStart(3, '0')}`,
      full_name: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      state: '',
      postal_code: '',
      registration_date: todayISODate(),
    });
    setFormOpen(true);
  };

  const openEdit = (c: CustomerSummary) => {
    setEditing(c);
    reset({
      customer_code: c.customer_code,
      full_name: c.full_name,
      phone: c.phone,
      email: c.email ?? '',
      address: c.address ?? '',
      city: c.city ?? '',
      state: c.state ?? '',
      postal_code: c.postal_code ?? '',
      registration_date: c.registration_date,
    });
    setFormOpen(true);
  };

  const openDetail = async (c: CustomerSummary) => {
    if (!business?.id) return;
    setDetailCustomer(c);
    try {
      const sales = await fetchCustomerSales(business.id, c.id);
      setDetailSales(sales);
    } catch {
      setDetailSales([]);
    }
  };

  const onSubmit = async (values: CustomerFormValues) => {
    if (!business?.id) return;
    try {
      const payload = {
        ...values,
        email: values.email || null,
        address: values.address || null,
        city: values.city || null,
        state: values.state || null,
        postal_code: values.postal_code || null,
      };
      if (editing) {
        await updateCustomer(business.id, editing.id, payload);
        showToast('success', 'Customer updated.');
      } else {
        await createCustomer(business.id, payload);
        showToast('success', 'Customer added.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to save customer.'));
    }
  };

  const handleDelete = async (c: CustomerSummary) => {
    if (!business?.id) return;
    try {
      await deleteCustomer(business.id, c.id);
      showToast('success', `Customer "${c.full_name}" removed.`);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Cannot delete customer.'));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        `${c.full_name} ${c.customer_code} ${c.phone} ${c.city ?? ''}`.toLowerCase().includes(q)
    );
  }, [customers, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Customers</h1>
          <p className="text-sm text-[#64748B]">
            Track customer profiles, order history, and outstanding receivables
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, city..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-[#64748B]">
              <tr>
                <th className="py-3 px-4 font-medium">Customer ID</th>
                <th className="py-3 px-4 font-medium">Full Name</th>
                <th className="py-3 px-4 font-medium">Phone &amp; Email</th>
                <th className="py-3 px-4 font-medium">Location</th>
                <th className="py-3 px-4 font-medium text-right">Total Purchases</th>
                <th className="py-3 px-4 font-medium text-right">Outstanding</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#64748B]">
                    Loading customers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#64748B]">
                    <Users className="w-7 h-7 mx-auto mb-2 opacity-60" />
                    No customers found.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B]">{c.customer_code}</td>
                    <td className="py-3 px-4 font-medium text-[#14213D]">
                      {c.full_name}
                      {c.is_demo && <span className="text-xs text-[#64748B] ml-1.5">· Demo</span>}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="text-[#1E293B]">{c.phone}</p>
                      <p className="text-[#64748B]">{c.email || '—'}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      {[c.city, c.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatINR(c.total_purchases_amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#DC2626]">
                      {formatINR(c.outstanding_balance)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openDetail(c)}
                          className="p-1.5 rounded hover:bg-slate-100 text-[#64748B]"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 rounded hover:bg-slate-100 text-[#2563EB]"
                          title="Edit Customer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(c)}
                          className="p-1.5 rounded hover:bg-red-50 text-[#DC2626]"
                          title="Delete Customer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Customer' : 'Add New Customer'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Customer ID</label>
              <input
                type="text"
                {...register('customer_code')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {errors.customer_code && (
                <p className="text-xs text-[#DC2626] mt-1">{errors.customer_code.message}</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                {...register('full_name')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.full_name && <p className="text-xs text-[#DC2626] mt-1">{errors.full_name.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Phone Number</label>
              <input
                type="tel"
                {...register('phone')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.phone && <p className="text-xs text-[#DC2626] mt-1">{errors.phone.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email Address</label>
              <input
                type="email"
                {...register('email')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.email && <p className="text-xs text-[#DC2626] mt-1">{errors.email.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Registration Date</label>
              <input
                type="date"
                {...register('registration_date')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Address</label>
            <input
              type="text"
              {...register('address')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">City</label>
              <input
                type="text"
                {...register('city')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">State</label>
              <input
                type="text"
                {...register('state')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Postal Code</label>
              <input
                type="text"
                {...register('postal_code')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
            >
              {isSubmitting ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailCustomer)}
        onClose={() => setDetailCustomer(null)}
        title={detailCustomer?.full_name ?? 'Customer Details'}
        subtitle={detailCustomer ? `${detailCustomer.customer_code} · Registered ${formatDateDDMMYYYY(detailCustomer.registration_date)}` : undefined}
      >
        {detailCustomer && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Confirmed Orders</p>
                <p className="font-mono text-base font-bold mt-0.5">{detailCustomer.total_orders}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Total Purchases</p>
                <p className="font-mono text-base font-bold mt-0.5 text-[#14213D]">
                  {formatINR(detailCustomer.total_purchases_amount)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Outstanding Balance</p>
                <p className="font-mono text-base font-bold mt-0.5 text-[#DC2626]">
                  {formatINR(detailCustomer.outstanding_balance)}
                </p>
              </div>
            </div>

            <h3 className="font-display text-sm font-semibold text-[#14213D]">Purchase History</h3>
            {detailSales.length === 0 ? (
              <p className="text-xs text-[#64748B]">No invoices recorded for this customer yet.</p>
            ) : (
              <table className="w-full text-xs border border-slate-200">
                <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B]">
                  <tr>
                    <th className="py-2 px-3 text-left">Invoice #</th>
                    <th className="py-2 px-3 text-left">Date</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-3 text-right">Due</th>
                    <th className="py-2 px-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailSales.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 px-3 font-mono text-[#2563EB]">{s.invoice_number}</td>
                      <td className="py-2 px-3 tabular-nums">{formatDateDDMMYYYY(s.sale_date)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatINR(s.grand_total)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#DC2626]">
                        {formatINR(s.due_amount)}
                      </td>
                      <td className="py-2 px-3 capitalize">{s.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
