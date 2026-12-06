import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, Edit2, Trash2, FolderTree } from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { categorySchema } from '@/src/validations/schemas';
import {
  createCategory,
  deleteCategory,
  fetchCategories,
  updateCategory,
} from '@/src/services/categories';
import { extractErrorMessage } from '@/src/services/firebase';
import type { Category } from '@/src/types/database';

type CategoryFormValues = {
  name: string;
  description?: string;
};

export default function CategoriesPage() {
  const { business } = useAuth();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
  });

  const loadCategories = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const data = await fetchCategories(business.id);
      setCategories(data);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load categories.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', description: '' });
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    reset({ name: cat.name, description: cat.description ?? '' });
    setModalOpen(true);
  };

  const onSubmit = async (values: CategoryFormValues) => {
    if (!business?.id) return;
    try {
      if (editing) {
        await updateCategory(business.id, editing.id, values);
        showToast('success', 'Category updated.');
      } else {
        await createCategory(business.id, values);
        showToast('success', 'Category created.');
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to save category.'));
    }
  };

  const handleDelete = async (cat: Category) => {
    if (!business?.id) return;
    try {
      await deleteCategory(business.id, cat.id);
      showToast('success', `Category "${cat.name}" deleted.`);
      await loadCategories();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Cannot delete category.'));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((c) => !q || `${c.name} ${c.description ?? ''}`.toLowerCase().includes(q));
  }, [categories, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Categories</h1>
          <p className="text-sm text-[#64748B]">
            Organize products into categories with product-count protection against accidental deletion
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-[#64748B] bg-white rounded-xl border border-slate-200">
          Loading categories...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-xl border border-slate-200 space-y-2">
          <FolderTree className="w-8 h-8 text-[#64748B] mx-auto" />
          <p className="text-sm font-medium text-[#14213D]">No categories found</p>
          <p className="text-xs text-[#64748B]">Create categories like Electronics, Grocery, Stationery, or Furniture.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((cat) => (
            <div key={cat.id} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#14213D]">{cat.name}</h3>
                  <span className="font-mono text-xs text-[#2563EB] tabular-nums shrink-0">
                    {cat.product_count ?? 0} products
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
                  {cat.description || 'No description provided.'}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(cat)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-slate-100 hover:text-[#14213D]"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(cat)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Category' : 'New Product Category'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1">Category Name</label>
            <input
              type="text"
              placeholder="e.g. Electronics"
              {...register('name')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.name && <p className="text-xs text-[#DC2626] mt-1">{errors.name.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1">Description</label>
            <textarea
              rows={3}
              {...register('description')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#1E293B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
