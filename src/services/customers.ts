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
import type { Customer, Sale, SaleItem } from '@/src/types/database';

export interface CustomerSummary extends Customer {
  total_orders: number;
  total_purchases_amount: number;
  outstanding_balance: number;
}

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapCustomerDoc(id: string, x: Record<string, unknown>): Customer {
  return {
    id,
    business_id: x.businessId as string,
    customer_code: x.customerCode as string,
    full_name: x.fullName as string,
    phone: x.phone as string,
    email: (x.email as string) ?? null,
    address: (x.address as string) ?? null,
    city: (x.city as string) ?? null,
    state: (x.state as string) ?? null,
    postal_code: (x.postalCode as string) ?? null,
    registration_date: x.registrationDate as string,
    is_demo: Boolean(x.isDemo),
    created_at: tsToIso(x.createdAt),
    updated_at: tsToIso(x.updatedAt),
  };
}

export async function fetchCustomersWithSummary(businessId: string): Promise<CustomerSummary[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const custPath = `businesses/${businessId}/customers`;
  const salePath = `businesses/${businessId}/sales`;

  try {
    const [custSnap, saleSnap] = await Promise.all([
      getDocs(query(collection(db, custPath), where('ownerId', '==', uid), limit(300))),
      getDocs(
        query(
          collection(db, salePath),
          where('ownerId', '==', uid),
          where('status', '==', 'confirmed'),
          limit(500)
        )
      ),
    ]);

    const stats = new Map<string, { orders: number; total: number; due: number }>();
    for (const sDoc of saleSnap.docs) {
      const s = sDoc.data();
      const customerId = s.customerId as string | null;
      if (!customerId) continue;
      const prev = stats.get(customerId) ?? { orders: 0, total: 0, due: 0 };
      stats.set(customerId, {
        orders: prev.orders + 1,
        total: prev.total + Number(s.grandTotal ?? 0),
        due: prev.due + Number(s.dueAmount ?? 0),
      });
    }

    return custSnap.docs
      .map((d) => {
        const mapped = mapCustomerDoc(d.id, d.data());
        const agg = stats.get(d.id) ?? { orders: 0, total: 0, due: 0 };
        return {
          ...mapped,
          total_orders: agg.orders,
          total_purchases_amount: agg.total,
          outstanding_balance: agg.due,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, custPath);
  }
}

export async function createCustomer(
  businessId: string,
  payload: Omit<Customer, 'id' | 'business_id' | 'is_demo' | 'created_at' | 'updated_at'>
): Promise<Customer> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/customers`;
  const id = crypto.randomUUID().replace(/-/g, '');
  const docData = {
    businessId,
    ownerId: uid,
    customerCode: payload.customer_code.trim().slice(0, 32),
    fullName: payload.full_name.trim().slice(0, 120),
    phone: payload.phone.trim().slice(0, 32),
    email: payload.email?.trim().slice(0, 180) || null,
    address: payload.address?.trim().slice(0, 300) || null,
    city: payload.city?.trim().slice(0, 80) || null,
    state: payload.state?.trim().slice(0, 80) || null,
    postalCode: payload.postal_code?.trim().slice(0, 20) || null,
    registrationDate: payload.registration_date.slice(0, 10),
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path, id), docData);
    return mapCustomerDoc(id, docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function updateCustomer(
  businessId: string,
  customerId: string,
  payload: Partial<Omit<Customer, 'id' | 'business_id' | 'is_demo' | 'created_at' | 'updated_at'>>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/customers/${customerId}`;
  try {
    await updateDoc(doc(db, path), {
      customerCode: payload.customer_code?.trim().slice(0, 32),
      fullName: payload.full_name?.trim().slice(0, 120),
      phone: payload.phone?.trim().slice(0, 32),
      email: payload.email?.trim().slice(0, 180) || null,
      address: payload.address?.trim().slice(0, 300) || null,
      city: payload.city?.trim().slice(0, 80) || null,
      state: payload.state?.trim().slice(0, 80) || null,
      postalCode: payload.postal_code?.trim().slice(0, 20) || null,
      registrationDate: payload.registration_date?.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCustomer(businessId: string, customerId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const [saleRef, payRef] = await Promise.all([
    getDocs(
      query(
        collection(db, `businesses/${businessId}/sales`),
        where('ownerId', '==', uid),
        where('customerId', '==', customerId),
        limit(1)
      )
    ),
    getDocs(
      query(
        collection(db, `businesses/${businessId}/payments`),
        where('ownerId', '==', uid),
        where('customerId', '==', customerId),
        limit(1)
      )
    ),
  ]);

  if (!saleRef.empty || !payRef.empty) {
    throw new Error('Cannot delete this customer because they have existing sales invoices or payments.');
  }

  const path = `businesses/${businessId}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCustomerSales(businessId: string, customerId: string): Promise<Sale[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const salePath = `businesses/${businessId}/sales`;
  const itemPath = `businesses/${businessId}/saleItems`;

  try {
    const [saleSnap, itemSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, salePath),
          where('ownerId', '==', uid),
          where('customerId', '==', customerId),
          limit(100)
        )
      ),
      getDocs(query(collection(db, itemPath), where('ownerId', '==', uid), limit(500))),
    ]);

    const itemsBySale = new Map<string, SaleItem[]>();
    for (const d of itemSnap.docs) {
      const x = d.data();
      const sId = x.saleId as string;
      const list = itemsBySale.get(sId) ?? [];
      list.push({
        id: d.id,
        business_id: x.businessId as string,
        sale_id: sId,
        product_id: x.productId as string,
        product_name: x.productName as string,
        sku: x.sku as string,
        quantity: Number(x.quantity),
        unit_price: Number(x.unitPrice),
        unit_cost: Number(x.unitCost),
        line_total: Number(x.lineTotal),
      });
      itemsBySale.set(sId, list);
    }

    return saleSnap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          business_id: x.businessId as string,
          invoice_number: x.invoiceNumber as string,
          customer_id: (x.customerId as string) ?? null,
          sale_date: x.saleDate as string,
          status: x.status as Sale['status'],
          subtotal: Number(x.subtotal),
          discount: Number(x.discount),
          tax: Number(x.tax),
          grand_total: Number(x.grandTotal),
          amount_paid: Number(x.amountPaid),
          due_amount: Number(x.dueAmount),
          payment_method: x.paymentMethod as Sale['payment_method'],
          payment_status: x.paymentStatus as Sale['payment_status'],
          notes: (x.notes as string) ?? null,
          is_demo: Boolean(x.isDemo),
          created_at: tsToIso(x.createdAt),
          updated_at: tsToIso(x.updatedAt),
          sale_items: itemsBySale.get(d.id) ?? [],
        };
      })
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, salePath);
  }
}
