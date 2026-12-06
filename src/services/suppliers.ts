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
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { Product, Purchase, PurchaseItem, Supplier } from '@/src/types/database';

export interface SupplierSummary extends Supplier {
  total_orders: number;
  total_purchase_amount: number;
  outstanding_payable: number;
}

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapSupplierDoc(id: string, x: Record<string, unknown>): Supplier {
  return {
    id,
    business_id: x.businessId as string,
    supplier_code: x.supplierCode as string,
    name: x.name as string,
    company_name: (x.companyName as string) ?? null,
    contact_person: (x.contactPerson as string) ?? null,
    phone: x.phone as string,
    email: (x.email as string) ?? null,
    address: (x.address as string) ?? null,
    city: (x.city as string) ?? null,
    state: (x.state as string) ?? null,
    postal_code: (x.postalCode as string) ?? null,
    is_demo: Boolean(x.isDemo),
    created_at: tsToIso(x.createdAt),
    updated_at: tsToIso(x.updatedAt),
  };
}

export async function fetchSuppliersWithSummary(businessId: string): Promise<SupplierSummary[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const supPath = `businesses/${businessId}/suppliers`;
  const poPath = `businesses/${businessId}/purchases`;

  try {
    const [supSnap, poSnap] = await Promise.all([
      getDocs(query(collection(db, supPath), where('ownerId', '==', uid), limit(300))),
      getDocs(query(collection(db, poPath), where('ownerId', '==', uid), limit(500))),
    ]);

    const stats = new Map<string, { orders: number; total: number; due: number }>();
    for (const pDoc of poSnap.docs) {
      const p = pDoc.data();
      if (p.status === 'cancelled') continue;
      const supplierId = p.supplierId as string | null;
      if (!supplierId) continue;
      const prev = stats.get(supplierId) ?? { orders: 0, total: 0, due: 0 };
      stats.set(supplierId, {
        orders: prev.orders + 1,
        total: prev.total + Number(p.totalAmount ?? 0),
        due: prev.due + Number(p.dueAmount ?? 0),
      });
    }

    return supSnap.docs
      .map((d) => {
        const mapped = mapSupplierDoc(d.id, d.data());
        const agg = stats.get(d.id) ?? { orders: 0, total: 0, due: 0 };
        return {
          ...mapped,
          total_orders: agg.orders,
          total_purchase_amount: agg.total,
          outstanding_payable: agg.due,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, supPath);
  }
}

export async function createSupplier(
  businessId: string,
  payload: Omit<Supplier, 'id' | 'business_id' | 'is_demo' | 'created_at' | 'updated_at'>
): Promise<Supplier> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/suppliers`;
  const id = crypto.randomUUID().replace(/-/g, '');
  const docData = {
    businessId,
    ownerId: uid,
    supplierCode: payload.supplier_code.trim().slice(0, 32),
    name: payload.name.trim().slice(0, 120),
    companyName: payload.company_name?.trim().slice(0, 140) || null,
    contactPerson: payload.contact_person?.trim().slice(0, 120) || null,
    phone: payload.phone.trim().slice(0, 32),
    email: payload.email?.trim().slice(0, 180) || null,
    address: payload.address?.trim().slice(0, 300) || null,
    city: payload.city?.trim().slice(0, 80) || null,
    state: payload.state?.trim().slice(0, 80) || null,
    postalCode: payload.postal_code?.trim().slice(0, 20) || null,
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path, id), docData);
    return mapSupplierDoc(id, docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function updateSupplier(
  businessId: string,
  supplierId: string,
  payload: Partial<Omit<Supplier, 'id' | 'business_id' | 'is_demo' | 'created_at' | 'updated_at'>>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/suppliers/${supplierId}`;
  try {
    await updateDoc(doc(db, path), {
      supplierCode: payload.supplier_code?.trim().slice(0, 32),
      name: payload.name?.trim().slice(0, 120),
      companyName: payload.company_name?.trim().slice(0, 140) || null,
      contactPerson: payload.contact_person?.trim().slice(0, 120) || null,
      phone: payload.phone?.trim().slice(0, 32),
      email: payload.email?.trim().slice(0, 180) || null,
      address: payload.address?.trim().slice(0, 300) || null,
      city: payload.city?.trim().slice(0, 80) || null,
      state: payload.state?.trim().slice(0, 80) || null,
      postalCode: payload.postal_code?.trim().slice(0, 20) || null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSupplier(businessId: string, supplierId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const [poRef, payRef, prodRef] = await Promise.all([
    getDocs(
      query(
        collection(db, `businesses/${businessId}/purchases`),
        where('ownerId', '==', uid),
        where('supplierId', '==', supplierId),
        limit(1)
      )
    ),
    getDocs(
      query(
        collection(db, `businesses/${businessId}/payments`),
        where('ownerId', '==', uid),
        where('supplierId', '==', supplierId),
        limit(1)
      )
    ),
    getDocs(
      query(
        collection(db, `businesses/${businessId}/products`),
        where('ownerId', '==', uid),
        where('supplierId', '==', supplierId),
        limit(1)
      )
    ),
  ]);

  if (!poRef.empty || !payRef.empty || !prodRef.empty) {
    throw new Error(
      'Cannot delete this supplier because they are linked to existing products, purchase orders, or payments.'
    );
  }

  const path = `businesses/${businessId}/suppliers/${supplierId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchSupplierDetails(
  businessId: string,
  supplierId: string
): Promise<{ products: Product[]; purchases: Purchase[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { products: [], purchases: [] };

  const prodPath = `businesses/${businessId}/products`;
  const poPath = `businesses/${businessId}/purchases`;
  const itemPath = `businesses/${businessId}/purchaseItems`;

  try {
    const [prodSnap, poSnap, itemSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, prodPath),
          where('ownerId', '==', uid),
          where('supplierId', '==', supplierId),
          limit(100)
        )
      ),
      getDocs(
        query(
          collection(db, poPath),
          where('ownerId', '==', uid),
          where('supplierId', '==', supplierId),
          limit(100)
        )
      ),
      getDocs(query(collection(db, itemPath), where('ownerId', '==', uid), limit(500))),
    ]);

    const itemsByPo = new Map<string, PurchaseItem[]>();
    for (const d of itemSnap.docs) {
      const x = d.data();
      const poId = x.purchaseId as string;
      const list = itemsByPo.get(poId) ?? [];
      list.push({
        id: d.id,
        business_id: x.businessId as string,
        purchase_id: poId,
        product_id: x.productId as string,
        product_name: x.productName as string,
        sku: x.sku as string,
        quantity: Number(x.quantity),
        purchase_price: Number(x.purchasePrice),
        line_total: Number(x.lineTotal),
      });
      itemsByPo.set(poId, list);
    }

    const products: Product[] = prodSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        business_id: x.businessId as string,
        product_code: x.productCode as string,
        name: x.name as string,
        sku: x.sku as string,
        barcode: (x.barcode as string) ?? null,
        image_url: (x.imageUrl as string) ?? null,
        category_id: (x.categoryId as string) ?? null,
        brand: (x.brand as string) ?? null,
        description: (x.description as string) ?? null,
        purchase_price: Number(x.purchasePrice),
        selling_price: Number(x.sellingPrice),
        opening_stock: Number(x.openingStock),
        current_stock: Number(x.currentStock),
        min_stock_level: Number(x.minStockLevel),
        supplier_id: (x.supplierId as string) ?? null,
        status: (x.status as Product['status']) || 'active',
        is_demo: Boolean(x.isDemo),
        created_at: tsToIso(x.createdAt),
        updated_at: tsToIso(x.updatedAt),
      };
    });

    const purchases: Purchase[] = poSnap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          business_id: x.businessId as string,
          po_number: x.poNumber as string,
          supplier_id: (x.supplierId as string) ?? null,
          purchase_date: x.purchaseDate as string,
          status: x.status as Purchase['status'],
          subtotal: Number(x.subtotal),
          discount: Number(x.discount),
          tax: Number(x.tax),
          total_amount: Number(x.totalAmount),
          amount_paid: Number(x.amountPaid),
          due_amount: Number(x.dueAmount),
          payment_method: x.paymentMethod as Purchase['payment_method'],
          payment_status: x.paymentStatus as Purchase['payment_status'],
          notes: (x.notes as string) ?? null,
          is_demo: Boolean(x.isDemo),
          created_at: tsToIso(x.createdAt),
          updated_at: tsToIso(x.updatedAt),
          purchase_items: itemsByPo.get(d.id) ?? [],
        };
      })
      .sort((a, b) => b.purchase_date.localeCompare(a.purchase_date));

    return { products, purchases };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, poPath);
  }
}
