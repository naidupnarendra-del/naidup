import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, Edit2, Trash2, Eye, Upload, Package } from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { Modal } from '@/src/components/common/Modal';
import { StatusLabel } from '@/src/components/common/StatusLabel';
import { productSchema } from '@/src/validations/schemas';
import {
  createProduct,
  deleteProduct,
  fetchProductHistory,
  fetchProducts,
  updateProduct,
} from '@/src/services/products';
import { fetchCategories } from '@/src/services/categories';
import { fetchSuppliersWithSummary } from '@/src/services/suppliers';
import { deleteBusinessFileByUrl, uploadBusinessFile, validateBusinessFile } from '@/src/services/storage';
import { extractErrorMessage } from '@/src/services/firebase';
import type { Category, Product, StockMovement, Supplier } from '@/src/types/database';
import { formatDateDDMMYYYY, formatINR, formatIndianNumber } from '@/src/utils/formatters';

type ProductFormValues = {
  product_code: string;
  name: string;
  sku: string;
  barcode?: string;
  category_id?: string;
  brand?: string;
  description?: string;
  purchase_price: number;
  selling_price: number;
  opening_stock: number;
  min_stock_level: number;
  supplier_id?: string;
  status: 'active' | 'inactive';
};

export default function ProductsPage() {
  const { business, settings } = useAuth();
  const { showToast } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name' | 'stock' | 'price'>('name');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [productHistory, setProductHistory] = useState<StockMovement[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema) as never,
  });

  const loadAll = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const [prods, cats, sups] = await Promise.all([
        fetchProducts(business.id),
        fetchCategories(business.id),
        fetchSuppliersWithSummary(business.id),
      ]);
      setProducts(prods);
      setCategories(cats);
      setSuppliers(sups);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load products.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setImageFile(null);
    setImagePreview(null);
    setRemoveExistingImage(false);
    setUploadProgress(null);
    reset({
      product_code: `PRD-${String(products.length + 1).padStart(3, '0')}`,
      name: '',
      sku: '',
      barcode: '',
      category_id: '',
      brand: '',
      description: '',
      purchase_price: 0,
      selling_price: 0,
      opening_stock: 0,
      min_stock_level: settings?.default_min_stock ?? 5,
      supplier_id: '',
      status: 'active',
    });
    setFormOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setImageFile(null);
    setImagePreview(prod.image_url);
    setRemoveExistingImage(false);
    setUploadProgress(null);
    reset({
      product_code: prod.product_code,
      name: prod.name,
      sku: prod.sku,
      barcode: prod.barcode ?? '',
      category_id: prod.category_id ?? '',
      brand: prod.brand ?? '',
      description: prod.description ?? '',
      purchase_price: Number(prod.purchase_price),
      selling_price: Number(prod.selling_price),
      opening_stock: Number(prod.opening_stock),
      min_stock_level: Number(prod.min_stock_level),
      supplier_id: prod.supplier_id ?? '',
      status: prod.status,
    });
    setFormOpen(true);
  };

  const openDetails = async (prod: Product) => {
    if (!business?.id) return;
    setDetailProduct(prod);
    try {
      const hist = await fetchProductHistory(business.id, prod.id);
      setProductHistory(hist);
    } catch {
      setProductHistory([]);
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
    if (!business?.id) return;
    try {
      let imageUrl = removeExistingImage ? null : (editingProduct?.image_url ?? null);
      if (imageFile) {
        setUploadProgress(0);
        imageUrl = await uploadBusinessFile({
          bucket: 'product-images',
          businessId: business.id,
          file: imageFile,
          previousUrl: editingProduct?.image_url,
          onProgress: (pct) => setUploadProgress(pct),
        });
      }

      const selectedCat = categories.find((c) => c.id === values.category_id);
      const selectedSup = suppliers.find((s) => s.id === values.supplier_id);

      if (editingProduct) {
        await updateProduct(business.id, editingProduct.id, {
          ...values,
          barcode: values.barcode || null,
          brand: values.brand || null,
          description: values.description || null,
          category_id: values.category_id || null,
          categoryName: selectedCat?.name ?? null,
          supplier_id: values.supplier_id || null,
          supplierName: selectedSup?.name ?? null,
          image_url: imageUrl,
        });
        if (removeExistingImage && !imageFile && editingProduct.image_url) {
          await deleteBusinessFileByUrl(editingProduct.image_url);
        }
        showToast('success', 'Product updated.');
      } else {
        await createProduct(business.id, {
          ...values,
          barcode: values.barcode || null,
          brand: values.brand || null,
          description: values.description || null,
          category_id: values.category_id || null,
          categoryName: selectedCat?.name ?? null,
          supplier_id: values.supplier_id || null,
          supplierName: selectedSup?.name ?? null,
          image_url: imageUrl,
        });
        showToast('success', 'Product added to catalog.');
      }
      if (imagePreview && imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
      setUploadProgress(null);
      setFormOpen(false);
      await loadAll();
    } catch (err) {
      setUploadProgress(null);
      showToast('error', extractErrorMessage(err, 'Failed to save product.'));
    }
  };

  const handleDelete = async (prod: Product) => {
    if (!business?.id) return;
    try {
      await deleteProduct(business.id, prod.id);
      showToast('success', `Deleted ${prod.name}.`);
      await loadAll();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Cannot delete product.'));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (q && !`${p.name} ${p.sku} ${p.barcode ?? ''} ${p.brand ?? ''}`.toLowerCase().includes(q)) {
          return false;
        }
        if (categoryFilter !== 'all' && p.category_id !== categoryFilter) return false;
        if (statusFilter === 'active' && p.status !== 'active') return false;
        if (statusFilter === 'inactive' && p.status !== 'inactive') return false;
        if (statusFilter === 'low' && Number(p.current_stock) > Number(p.min_stock_level)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'stock') return Number(a.current_stock) - Number(b.current_stock);
        if (sortBy === 'price') return Number(b.selling_price) - Number(a.selling_price);
        return a.name.localeCompare(b.name);
      });
  }, [products, search, categoryFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Products</h1>
          <p className="text-sm text-[#64748B]">
            Manage SKUs, purchase &amp; selling prices, supplier links, and product photos
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, SKU, barcode..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#2563EB]"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#2563EB]"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
          <option value="low">Low / Out of Stock</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'name' | 'stock' | 'price')}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#2563EB]"
        >
          <option value="name">Sort: Name (A-Z)</option>
          <option value="stock">Sort: Lowest Stock First</option>
          <option value="price">Sort: Highest Selling Price</option>
        </select>
      </div>

      {/* Product Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]">Loading products...</div>
        ) : paginated.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Package className="w-8 h-8 text-[#64748B] mx-auto" />
            <p className="text-sm font-medium text-[#14213D]">No matching products found</p>
            <p className="text-xs text-[#64748B]">Add a new product or adjust your search filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs text-[#64748B]">
                <tr>
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">SKU</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Purchase Price</th>
                  <th className="py-3 px-4 font-medium text-right">Selling Price</th>
                  <th className="py-3 px-4 font-medium text-right">Stock</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((prod) => {
                  const isOut = Number(prod.current_stock) === 0;
                  const isLow = !isOut && Number(prod.current_stock) <= Number(prod.min_stock_level);
                  return (
                    <tr key={prod.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          {prod.image_url ? (
                            <img
                              src={prod.image_url}
                              alt={prod.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#64748B] flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[#14213D] truncate">{prod.name}</p>
                            <p className="text-xs text-[#64748B]">
                              {prod.brand || prod.product_code}
                              {prod.is_demo ? ' · Demo' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#1E293B] whitespace-nowrap">
                        {prod.sku}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64748B] whitespace-nowrap">
                        {prod.category?.name ?? '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatINR(prod.purchase_price)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#14213D] tabular-nums whitespace-nowrap">
                        {formatINR(prod.selling_price)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            isOut ? 'text-[#DC2626]' : isLow ? 'text-[#D97706]' : 'text-[#16A34A]'
                          }`}
                        >
                          {formatIndianNumber(prod.current_stock)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          label={
                            prod.status === 'inactive'
                              ? 'Inactive'
                              : isOut
                              ? 'Out of Stock'
                              : isLow
                              ? 'Low Stock'
                              : 'Active'
                          }
                          tone={
                            prod.status === 'inactive'
                              ? 'neutral'
                              : isOut
                              ? 'danger'
                              : isLow
                              ? 'warning'
                              : 'success'
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openDetails(prod)}
                            className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 hover:text-[#14213D]"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(prod)}
                            className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 hover:text-[#2563EB]"
                            title="Edit Product"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(prod)}
                            className="p-1.5 rounded-lg text-[#64748B] hover:bg-red-50 hover:text-[#DC2626]"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filtered.length > pageSize && (
          <div className="border-t border-slate-200 px-4 py-3 flex items-center justify-between text-xs text-[#64748B]">
            <span>
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-50"
              >
                Prev
              </button>
              <span className="font-mono">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProduct ? `Edit Product — ${editingProduct.name}` : 'Add New Product'}
        subtitle="Unique SKU enforced within your business"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Product ID</label>
              <input
                type="text"
                {...register('product_code')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {errors.product_code && <p className="text-xs text-[#DC2626] mt-1">{errors.product_code.message}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Product Name</label>
              <input
                type="text"
                {...register('name')}
                placeholder="e.g. ProBook 14 Laptop"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.name && <p className="text-xs text-[#DC2626] mt-1">{errors.name.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">SKU</label>
              <input
                type="text"
                {...register('sku')}
                placeholder="SKU-LAP-101"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
              {errors.sku && <p className="text-xs text-[#DC2626] mt-1">{errors.sku.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Barcode</label>
              <input
                type="text"
                {...register('barcode')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Brand</label>
              <input
                type="text"
                {...register('brand')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Category</label>
              <select
                {...register('category_id')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Supplier</label>
              <select
                {...register('supplier_id')}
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
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Status</label>
              <select
                {...register('status')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Purchase Price (₹)</label>
              <input
                type="number"
                step="0.01"
                {...register('purchase_price')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {errors.purchase_price && (
                <p className="text-xs text-[#DC2626] mt-1">{errors.purchase_price.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Selling Price (₹)</label>
              <input
                type="number"
                step="0.01"
                {...register('selling_price')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {errors.selling_price && (
                <p className="text-xs text-[#DC2626] mt-1">{errors.selling_price.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">
                {editingProduct ? 'Opening Stock' : 'Opening Stock'}
              </label>
              <input
                type="number"
                step="0.001"
                disabled={Boolean(editingProduct)}
                {...register('opening_stock')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Min Stock Alert</label>
              <input
                type="number"
                step="0.001"
                {...register('min_stock_level')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1">Product Image (Firebase Storage)</label>
            <div className="flex flex-wrap items-center gap-3">
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Preview"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200"
                />
              )}
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4 text-[#2563EB]" />
                <span>
                  {uploadProgress !== null
                    ? `Uploading ${uploadProgress}%...`
                    : imageFile
                    ? imageFile.name
                    : 'Choose JPG/PNG/WebP (max 5MB)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try {
                      validateBusinessFile('product-images', file);
                      if (imagePreview && imagePreview.startsWith('blob:')) {
                        URL.revokeObjectURL(imagePreview);
                      }
                      setImageFile(file);
                      setRemoveExistingImage(false);
                      setImagePreview(URL.createObjectURL(file));
                    } catch (err) {
                      showToast('error', extractErrorMessage(err, 'Invalid image file.'));
                    }
                  }}
                />
              </label>
              {imagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    if (imagePreview.startsWith('blob:')) {
                      URL.revokeObjectURL(imagePreview);
                    }
                    setImageFile(null);
                    setImagePreview(null);
                    setRemoveExistingImage(true);
                  }}
                  className="text-xs font-medium text-[#DC2626] hover:underline"
                >
                  Remove Image
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B] mb-1">Description</label>
            <textarea
              rows={2}
              {...register('description')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#1E293B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Product Detail & Stock History Modal */}
      <Modal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.name ?? 'Product Details'}
        subtitle={detailProduct ? `${detailProduct.sku} · ${detailProduct.product_code}` : undefined}
      >
        {detailProduct && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Current Stock</p>
                <p className="font-mono text-base font-bold text-[#14213D] mt-0.5 tabular-nums">
                  {formatIndianNumber(detailProduct.current_stock)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Purchase Price</p>
                <p className="font-mono text-base font-bold text-[#14213D] mt-0.5 tabular-nums">
                  {formatINR(detailProduct.purchase_price)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Selling Price</p>
                <p className="font-mono text-base font-bold text-[#2563EB] mt-0.5 tabular-nums">
                  {formatINR(detailProduct.selling_price)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[#64748B]">Min Level</p>
                <p className="font-mono text-base font-bold text-[#14213D] mt-0.5 tabular-nums">
                  {formatIndianNumber(detailProduct.min_stock_level)}
                </p>
              </div>
            </div>

            {detailProduct.description && (
              <p className="text-sm text-[#64748B]">{detailProduct.description}</p>
            )}

            <div>
              <h3 className="font-display text-sm font-semibold text-[#14213D] mb-2">
                Recent Stock Movement History
              </h3>
              {productHistory.length === 0 ? (
                <p className="text-xs text-[#64748B]">No stock movements recorded for this product yet.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B]">
                      <tr>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3 text-right">Delta</th>
                        <th className="py-2 px-3 text-right">New Stock</th>
                        <th className="py-2 px-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {productHistory.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 px-3 tabular-nums">{formatDateDDMMYYYY(m.movement_date)}</td>
                          <td className="py-2 px-3 capitalize">{m.movement_type.replace('_', ' ')}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {Number(m.quantity) > 0 ? `+${m.quantity}` : m.quantity}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                            {m.new_stock}
                          </td>
                          <td className="py-2 px-3 text-[#64748B]">{m.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
