import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, Edit2, Trash2, Eye, Building2 } from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { supplierSchema } from '@/src/validations/schemas';
import {
  createSupplier,
  deleteSupplier,
  fetchSupplierDetails,
  fetchSuppliersWithSummary,
  updateSupplier,
  type SupplierSummary,
} from '@/src/services/suppliers';
import { extractErrorMessage } from '@/src/services/firebase';
import type { Product, Purchase } from '@/src/types/database';
import { formatDateDDMMYYYY, formatINR } from '@/src/utils/formatters';

type SupplierFormValues = {
  supplier_code: string;
  name: string;
  company_name?: string;
  contact_person?: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  postal_code?: string;
};

export default function SuppliersPage() {
  const { business } = useAuth();
  const { showToast } = useToast();

  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierSummary | null>(null);
  const [detailSup, setDetailSup] = useState<SupplierSummary | null>(null);
  const [suppliedProducts, setSuppliedProducts] = useState<Product[]>([]);
  const [supPurchases, setSupPurchases] = useState<Purchase[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
  });

  const loadData = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const list = await fetchSuppliersWithSummary(business.id);
      setSuppliers(list);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load suppliers.'));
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
      supplier_code: `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
      name: '',
      company_name: '',
      contact_person: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      state: '',
      postal_code: '',
    });
    setFormOpen(true);
  };

  const openEdit = (s: SupplierSummary) => {
    setEditing(s);
    reset({
      supplier_code: s.supplier_code,
      name: s.name,
      company_name: s.company_name ?? '',
      contact_person: s.contact_person ?? '',
      phone: s.phone,
      email: s.email ?? '',
      address: s.address ?? '',
      city: s.city ?? '',
      state: s.state ?? '',
      postal_code: s.postal_code ?? '',
    });
    setFormOpen(true);
  };

  const openDetail = async (s: SupplierSummary) => {
    if (!business?.id) return;
    setDetailSup(s);
    try {
      const details = await fetchSupplierDetails(business.id, s.id);
      setSuppliedProducts(details.products);
      setSupPurchases(details.purchases);
    } catch {
      setSuppliedProducts([]);
      setSupPurchases([]);
    }
  };

  const onSubmit = async (values: SupplierFormValues) => {
    if (!business?.id) return;
    try {
      const payload = {
        ...values,
        company_name: values.company_name || null,
        contact_person: values.contact_person || null,
        email: values.email || null,
        address: values.address || null,
        city: values.city || null,
        state: values.state || null,
        postal_code: values.postal_code || null,
      };
      if (editing) {
        await updateSupplier(business.id, editing.id, payload);
        showToast('success', 'Supplier updated.');
      } else {
        await createSupplier(business.id, payload);
        showToast('success', 'Supplier added.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to save supplier.'));
    }
  };

  const handleDelete = async (s: SupplierSummary) => {
    if (!business?.id) return;
    try {
      await deleteSupplier(business.id, s.id);
      showToast('success', `Supplier "${s.name}" removed.`);
      await loadData();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Cannot delete supplier.'));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        `${s.name} ${s.company_name ?? ''} ${s.supplier_code} ${s.city ?? ''}`.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Suppliers</h1>
          <p className="text-sm text-[#64748B]">
            Manage vendors, supplied products, purchase spend, and payables
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Supplier
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, company, city..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-[#64748B]">
              <tr>
                <th className="py-3 px-4 font-medium">Supplier ID</th>
                <th className="py-3 px-4 font-medium">Supplier &amp; Company</th>
                <th className="py-3 px-4 font-medium">Contact</th>
                <th className="py-3 px-4 font-medium">City</th>
                <th className="py-3 px-4 font-medium text-right">Total Purchases</th>
                <th className="py-3 px-4 font-medium text-right">Outstanding Payable</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#64748B]">
                    Loading suppliers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#64748B]">
                    <Building2 className="w-7 h-7 mx-auto mb-2 opacity-60" />
                    No suppliers found.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B]">{s.supplier_code}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#14213D]">
                        {s.name}
                        {s.is_demo && <span className="text-xs text-[#64748B] ml-1.5">· Demo</span>}
                      </p>
                      <p className="text-xs text-[#64748B]">{s.company_name || '—'}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p>{s.contact_person || s.phone}</p>
                      <p className="text-[#64748B]">{s.phone}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      {[s.city, s.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatINR(s.total_purchase_amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#D97706]">
                      {formatINR(s.outstanding_payable)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openDetail(s)}
                          className="p-1.5 rounded hover:bg-slate-100 text-[#64748B]"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="p-1.5 rounded hover:bg-slate-100 text-[#2563EB]"
                          title="Edit Supplier"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(s)}
                          className="p-1.5 rounded hover:bg-red-50 text-[#DC2626]"
                          title="Delete Supplier"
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

      {/* Add / Edit Supplier Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add New Supplier'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Supplier ID</label>
              <input
                type="text"
                {...register('supplier_code')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Supplier Name</label>
              <input
                type="text"
                {...register('name')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.name && <p className="text-xs text-[#DC2626] mt-1">{errors.name.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Company Name</label>
              <input
                type="text"
                {...register('company_name')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contact Person</label>
              <input
                type="text"
                {...register('contact_person')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              {isSubmitting ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Supplier Detail Modal */}
      <Modal
        open={Boolean(detailSup)}
        onClose={() => setDetailSup(null)}
        title={detailSup?.name ?? 'Supplier Details'}
        subtitle={detailSup ? `${detailSup.supplier_code} · ${detailSup.company_name ?? ''}` : undefined}
      >
        {detailSup && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Purchase Orders</p>
                <p className="font-mono text-base font-bold mt-0.5">{detailSup.total_orders}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Total Purchase Spend</p>
                <p className="font-mono text-base font-bold mt-0.5">
                  {formatINR(detailSup.total_purchase_amount)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Outstanding Payable</p>
                <p className="font-mono text-base font-bold mt-0.5 text-[#D97706]">
                  {formatINR(detailSup.outstanding_payable)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-[#14213D] mb-2">Supplied Products</h3>
              {suppliedProducts.length === 0 ? (
                <p className="text-[#64748B]">No products linked to this supplier.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {suppliedProducts.map((p) => (
                    <span
                      key={p.id}
                      className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs"
                    >
                      {p.name} ({p.sku})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-[#14213D] mb-2">Purchase History</h3>
              {supPurchases.length === 0 ? (
                <p className="text-[#64748B]">No purchase orders found.</p>
              ) : (
                <table className="w-full border border-slate-200">
                  <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B]">
                    <tr>
                      <th className="py-2 px-3 text-left">PO #</th>
                      <th className="py-2 px-3 text-left">Date</th>
                      <th className="py-2 px-3 text-right">Total</th>
                      <th className="py-2 px-3 text-right">Payable</th>
                      <th className="py-2 px-3 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {supPurchases.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-mono">{p.po_number}</td>
                        <td className="py-2 px-3 tabular-nums">{formatDateDDMMYYYY(p.purchase_date)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatINR(p.total_amount)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#D97706]">
                          {formatINR(p.due_amount)}
                        </td>
                        <td className="py-2 px-3 capitalize">{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
