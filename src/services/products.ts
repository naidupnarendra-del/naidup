import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { Product, StockMovement } from '@/src/types/database';

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapProductDoc(id: string, d: Record<string, unknown>): Product {
  return {
    id,
    business_id: d.businessId as string,
    product_code: d.productCode as string,
    name: d.name as string,
    sku: d.sku as string,
    barcode: (d.barcode as string) ?? null,
    image_url: (d.imageUrl as string) ?? null,
    category_id: (d.categoryId as string) ?? null,
    brand: (d.brand as string) ?? null,
    description: (d.description as string) ?? null,
    purchase_price: Number(d.purchasePrice ?? 0),
    selling_price: Number(d.sellingPrice ?? 0),
    opening_stock: Number(d.openingStock ?? 0),
    current_stock: Number(d.currentStock ?? 0),
    min_stock_level: Number(d.minStockLevel ?? 5),
    supplier_id: (d.supplierId as string) ?? null,
    status: (d.status as 'active' | 'inactive') || 'active',
    is_demo: Boolean(d.isDemo),
    created_at: tsToIso(d.createdAt),
    updated_at: tsToIso(d.updatedAt),
    category: d.categoryId
      ? { id: d.categoryId as string, name: (d.categoryName as string) || 'Category' }
      : null,
    supplier: d.supplierId
      ? { id: d.supplierId as string, name: (d.supplierName as string) || 'Supplier' }
      : null,
  };
}

export async function fetchProducts(businessId: string): Promise<Product[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `businesses/${businessId}/products`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => mapProductDoc(docSnap.id, docSnap.data()))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createProduct(
  businessId: string,
  payload: Omit<
    Product,
    'id' | 'business_id' | 'created_at' | 'updated_at' | 'current_stock' | 'is_demo' | 'category' | 'supplier'
  > & { categoryName?: string | null; supplierName?: string | null }
): Promise<Product> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/products`;
  const cleanSku = payload.sku.trim().toUpperCase().slice(0, 64);

  // Enforce unique SKU per business
  try {
    const existing = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), where('sku', '==', cleanSku), limit(1))
    );
    if (!existing.empty) {
      throw new Error(`SKU "${cleanSku}" already exists in this business.`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already exists')) throw err;
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const productId = crypto.randomUUID().replace(/-/g, '');
  const prodRef = doc(db, path, productId);

  const docData = {
    businessId,
    ownerId: uid,
    productCode: payload.product_code.trim().slice(0, 32),
    name: payload.name.trim().slice(0, 160),
    sku: cleanSku,
    barcode: payload.barcode?.trim().slice(0, 64) || null,
    imageUrl: payload.image_url?.slice(0, 500) || null,
    categoryId: payload.category_id || null,
    categoryName: payload.categoryName || null,
    brand: payload.brand?.trim().slice(0, 80) || null,
    description: payload.description?.trim().slice(0, 500) || null,
    purchasePrice: Math.max(0, Number(payload.purchase_price)),
    sellingPrice: Math.max(0, Number(payload.selling_price)),
    openingStock: Math.max(0, Number(payload.opening_stock)),
    currentStock: Math.max(0, Number(payload.opening_stock)),
    minStockLevel: Math.max(0, Number(payload.min_stock_level)),
    supplierId: payload.supplier_id || null,
    supplierName: payload.supplierName || null,
    status: payload.status,
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(prodRef, docData);

    if (docData.openingStock > 0) {
      const movId = crypto.randomUUID().replace(/-/g, '');
      batch.set(doc(db, `businesses/${businessId}/stockMovements`, movId), {
        businessId,
        ownerId: uid,
        productId,
        productName: docData.name,
        sku: docData.sku,
        movementType: 'opening',
        quantity: docData.openingStock,
        previousStock: 0,
        newStock: docData.openingStock,
        referenceType: 'product',
        referenceId: productId,
        reason: 'Opening stock balance',
        notes: null,
        movementDate: new Date().toISOString().split('T')[0],
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return mapProductDoc(productId, docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${path}/${productId}`);
  }
}

export async function updateProduct(
  businessId: string,
  productId: string,
  payload: Partial<
    Omit<Product, 'id' | 'business_id' | 'created_at' | 'updated_at' | 'category' | 'supplier'>
  > & { categoryName?: string | null; supplierName?: string | null }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/products`;
  const cleanSku = payload.sku?.trim().toUpperCase().slice(0, 64);

  if (cleanSku) {
    const existing = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), where('sku', '==', cleanSku), limit(2))
    );
    if (existing.docs.some((d) => d.id !== productId)) {
      throw new Error(`Another product already uses SKU "${cleanSku}".`);
    }
  }

  try {
    await updateDoc(doc(db, path, productId), {
      productCode: payload.product_code?.trim().slice(0, 32),
      name: payload.name?.trim().slice(0, 160),
      sku: cleanSku,
      barcode: payload.barcode?.trim().slice(0, 64) || null,
      imageUrl: payload.image_url?.slice(0, 500) || null,
      categoryId: payload.category_id || null,
      categoryName: payload.categoryName ?? null,
      brand: payload.brand?.trim().slice(0, 80) || null,
      description: payload.description?.trim().slice(0, 500) || null,
      purchasePrice: Math.max(0, Number(payload.purchase_price ?? 0)),
      sellingPrice: Math.max(0, Number(payload.selling_price ?? 0)),
      minStockLevel: Math.max(0, Number(payload.min_stock_level ?? 0)),
      supplierId: payload.supplier_id || null,
      supplierName: payload.supplierName ?? null,
      status: payload.status || 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${path}/${productId}`);
  }
}

export async function deleteProduct(businessId: string, productId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  // Guard: check if product appears in any saleItems or purchaseItems
  const [saleRef, poRef] = await Promise.all([
    getDocs(
      query(
        collection(db, `businesses/${businessId}/saleItems`),
        where('ownerId', '==', uid),
        where('productId', '==', productId),
        limit(1)
      )
    ),
    getDocs(
      query(
        collection(db, `businesses/${businessId}/purchaseItems`),
        where('ownerId', '==', uid),
        where('productId', '==', productId),
        limit(1)
      )
    ),
  ]);

  if (!saleRef.empty || !poRef.empty) {
    throw new Error(
      'Cannot delete this product because it is referenced in sales or purchase transactions. Mark it inactive instead.'
    );
  }

  const path = `businesses/${businessId}/products/${productId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchProductHistory(businessId: string, productId: string): Promise<StockMovement[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `businesses/${businessId}/stockMovements`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('ownerId', '==', uid),
        where('productId', '==', productId),
        limit(50)
      )
    );
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          business_id: x.businessId as string,
          product_id: x.productId as string,
          movement_type: x.movementType as StockMovement['movement_type'],
          quantity: Number(x.quantity),
          previous_stock: Number(x.previousStock),
          new_stock: Number(x.newStock),
          reference_type: (x.referenceType as string) ?? null,
          reference_id: (x.referenceId as string) ?? null,
          reason: x.reason as string,
          notes: (x.notes as string) ?? null,
          movement_date: x.movementDate as string,
          is_demo: Boolean(x.isDemo),
          created_at: tsToIso(x.createdAt),
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
