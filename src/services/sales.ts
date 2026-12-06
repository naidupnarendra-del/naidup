import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { PaymentMethod, PaymentStatus, Sale, SaleItem } from '@/src/types/database';

export interface SaleItemInput {
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
}

export interface CreateSaleInput {
  invoice_number: string;
  customer_id: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  sale_date: string;
  discount: number;
  tax: number;
  amount_paid: number;
  payment_method: PaymentMethod;
  notes?: string;
  items: SaleItemInput[];
  confirmImmediately: boolean;
}

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function computePaymentStatus(grandTotal: number, amountPaid: number): PaymentStatus {
  const due = Math.max(0, grandTotal - amountPaid);
  if (due <= 0 && grandTotal > 0) return 'paid';
  if (amountPaid > 0) return 'partially_paid';
  return 'unpaid';
}

function mapSaleItemDoc(id: string, x: Record<string, unknown>): SaleItem {
  return {
    id,
    business_id: x.businessId as string,
    sale_id: x.saleId as string,
    product_id: x.productId as string,
    product_name: x.productName as string,
    sku: x.sku as string,
    quantity: Number(x.quantity),
    unit_price: Number(x.unitPrice),
    unit_cost: Number(x.unitCost),
    line_total: Number(x.lineTotal),
  };
}

function mapSaleDoc(
  id: string,
  x: Record<string, unknown>,
  items: SaleItem[]
): Sale {
  const customerId = (x.customerId as string) ?? null;
  const customerName = (x.customerName as string) ?? null;
  const customerPhone = (x.customerPhone as string) ?? null;
  return {
    id,
    business_id: x.businessId as string,
    invoice_number: x.invoiceNumber as string,
    customer_id: customerId,
    sale_date: x.saleDate as string,
    status: x.status as Sale['status'],
    subtotal: Number(x.subtotal),
    discount: Number(x.discount),
    tax: Number(x.tax),
    grand_total: Number(x.grandTotal),
    amount_paid: Number(x.amountPaid),
    due_amount: Number(x.dueAmount),
    payment_method: x.paymentMethod as PaymentMethod,
    payment_status: x.paymentStatus as PaymentStatus,
    notes: (x.notes as string) ?? null,
    is_demo: Boolean(x.isDemo),
    created_at: tsToIso(x.createdAt),
    updated_at: tsToIso(x.updatedAt),
    customer: customerId
      ? {
          id: customerId,
          business_id: x.businessId as string,
          customer_code: '',
          full_name: customerName || 'Customer',
          phone: customerPhone || '',
          email: null,
          address: null,
          city: null,
          state: null,
          postal_code: null,
          registration_date: x.saleDate as string,
          is_demo: false,
          created_at: tsToIso(x.createdAt),
          updated_at: tsToIso(x.updatedAt),
        }
      : null,
    sale_items: items,
  };
}

export async function fetchSales(businessId: string): Promise<Sale[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const salePath = `businesses/${businessId}/sales`;
  const itemPath = `businesses/${businessId}/saleItems`;

  try {
    const [saleSnap, itemSnap] = await Promise.all([
      getDocs(query(collection(db, salePath), where('ownerId', '==', uid), limit(300))),
      getDocs(query(collection(db, itemPath), where('ownerId', '==', uid), limit(1000))),
    ]);

    const itemsBySale = new Map<string, SaleItem[]>();
    for (const d of itemSnap.docs) {
      const mapped = mapSaleItemDoc(d.id, d.data());
      const arr = itemsBySale.get(mapped.sale_id) ?? [];
      arr.push(mapped);
      itemsBySale.set(mapped.sale_id, arr);
    }

    return saleSnap.docs
      .map((d) => mapSaleDoc(d.id, d.data(), itemsBySale.get(d.id) ?? []))
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date) || b.created_at.localeCompare(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, salePath);
  }
}

export async function createSale(businessId: string, input: CreateSaleInput): Promise<Sale> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  if (input.items.length === 0) {
    throw new Error('Add at least one product to the sale.');
  }

  const cleanInvoice = input.invoice_number.trim().slice(0, 48);
  const existingInv = await getDocs(
    query(
      collection(db, `businesses/${businessId}/sales`),
      where('ownerId', '==', uid),
      where('invoiceNumber', '==', cleanInvoice),
      limit(1)
    )
  );
  if (!existingInv.empty) {
    throw new Error(`Invoice number "${cleanInvoice}" already exists.`);
  }

  let customerName = input.customer_name?.trim() || null;
  let customerPhone = input.customer_phone?.trim() || null;
  if (input.customer_id && !customerName) {
    const custSnap = await getDoc(doc(db, `businesses/${businessId}/customers`, input.customer_id));
    if (custSnap.exists()) {
      customerName = (custSnap.data().fullName as string) || null;
      customerPhone = (custSnap.data().phone as string) || null;
    }
  }

  const subtotal = input.items.reduce((sum, i) => sum + Number(i.quantity) * Number(i.unit_price), 0);
  const discount = Math.max(0, Number(input.discount || 0));
  const tax = Math.max(0, Number(input.tax || 0));
  const grandTotal = Math.max(0, Number((subtotal - discount + tax).toFixed(2)));
  const clampedPaid = Math.min(Math.max(0, Number(input.amount_paid || 0)), grandTotal);
  const dueAmount = Math.max(0, Number((grandTotal - clampedPaid).toFixed(2)));
  const paymentStatus = computePaymentStatus(grandTotal, clampedPaid);

  const saleId = crypto.randomUUID().replace(/-/g, '');
  const saleRef = doc(db, `businesses/${businessId}/sales`, saleId);
  const status: 'draft' | 'confirmed' = input.confirmImmediately ? 'confirmed' : 'draft';

  const salePayload = {
    businessId,
    ownerId: uid,
    invoiceNumber: cleanInvoice,
    customerId: input.customer_id || null,
    customerName: customerName?.slice(0, 120) || null,
    customerPhone: customerPhone?.slice(0, 32) || null,
    saleDate: input.sale_date.slice(0, 10),
    status,
    subtotal,
    discount,
    tax,
    grandTotal,
    amountPaid: clampedPaid,
    dueAmount,
    paymentMethod: input.payment_method,
    paymentStatus,
    notes: input.notes?.trim().slice(0, 400) || null,
    itemCount: input.items.length,
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (!input.confirmImmediately) {
    try {
      const batch = writeBatch(db);
      batch.set(saleRef, salePayload);

      const createdItems: SaleItem[] = [];
      for (const item of input.items) {
        const itemId = crypto.randomUUID().replace(/-/g, '');
        const itemData = {
          businessId,
          ownerId: uid,
          saleId,
          productId: item.product_id,
          productName: item.product_name.slice(0, 160),
          sku: item.sku.slice(0, 64),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unit_price),
          unitCost: Number(item.unit_cost),
          lineTotal: Number((Number(item.quantity) * Number(item.unit_price)).toFixed(2)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, `businesses/${businessId}/saleItems`, itemId), itemData);
        createdItems.push(mapSaleItemDoc(itemId, itemData));
      }

      await batch.commit();
      return mapSaleDoc(saleId, salePayload, createdItems);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/sales/${saleId}`);
    }
  }

  // Confirmed sale: atomic transaction validating & deducting stock
  const qtyByProduct = new Map<string, number>();
  for (const item of input.items) {
    qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) ?? 0) + Number(item.quantity));
  }
  const uniqueProductIds = Array.from(qtyByProduct.keys());

  try {
    return await runTransaction(db, async (tx) => {
      // 1. ALL READS FIRST
      const prodSnaps = await Promise.all(
        uniqueProductIds.map((pid) => tx.get(doc(db, `businesses/${businessId}/products`, pid)))
      );

      const prodMap = new Map<
        string,
        { name: string; sku: string; currentStock: number; minStock: number; purchasePrice: number }
      >();

      for (let idx = 0; idx < uniqueProductIds.length; idx++) {
        const pid = uniqueProductIds[idx];
        const snap = prodSnaps[idx];
        if (!snap.exists()) {
          throw new Error('Selected product no longer exists.');
        }
        const d = snap.data();
        const needed = qtyByProduct.get(pid) ?? 0;
        const available = Number(d.currentStock ?? 0);
        if (available < needed) {
          throw new Error(
            `Insufficient stock for ${d.name} (${d.sku}). Available: ${available}, requested: ${needed}.`
          );
        }
        prodMap.set(pid, {
          name: String(d.name),
          sku: String(d.sku),
          currentStock: available,
          minStock: Number(d.minStockLevel ?? 0),
          purchasePrice: Number(d.purchasePrice ?? 0),
        });
      }

      // 2. ALL WRITES AFTER READS
      tx.set(saleRef, salePayload);

      const createdItems: SaleItem[] = [];
      for (const item of input.items) {
        const pInfo = prodMap.get(item.product_id)!;
        const itemId = crypto.randomUUID().replace(/-/g, '');
        const unitCost = pInfo.purchasePrice;
        const itemData = {
          businessId,
          ownerId: uid,
          saleId,
          productId: item.product_id,
          productName: item.product_name.slice(0, 160),
          sku: item.sku.slice(0, 64),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unit_price),
          unitCost,
          lineTotal: Number((Number(item.quantity) * Number(item.unit_price)).toFixed(2)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(doc(db, `businesses/${businessId}/saleItems`, itemId), itemData);
        createdItems.push(mapSaleItemDoc(itemId, itemData));
      }

      for (const pid of uniqueProductIds) {
        const pInfo = prodMap.get(pid)!;
        const deducted = qtyByProduct.get(pid)!;
        const newStock = Number((pInfo.currentStock - deducted).toFixed(3));
        tx.update(doc(db, `businesses/${businessId}/products`, pid), {
          currentStock: newStock,
          updatedAt: serverTimestamp(),
        });

        const movId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${businessId}/stockMovements`, movId), {
          businessId,
          ownerId: uid,
          productId: pid,
          productName: pInfo.name.slice(0, 160),
          sku: pInfo.sku.slice(0, 64),
          movementType: 'sale',
          quantity: -deducted,
          previousStock: pInfo.currentStock,
          newStock,
          referenceType: 'sale',
          referenceId: saleId,
          reason: `Sale confirmed (${cleanInvoice})`.slice(0, 200),
          notes: null,
          movementDate: input.sale_date.slice(0, 10),
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (newStock === 0 || newStock <= pInfo.minStock) {
          const notifId = crypto.randomUUID().replace(/-/g, '');
          tx.set(doc(db, `businesses/${businessId}/notifications`, notifId), {
            businessId,
            ownerId: uid,
            type: newStock === 0 ? 'out_of_stock' : 'low_stock',
            title: newStock === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
            message:
              newStock === 0
                ? `${pInfo.name} (${pInfo.sku}) is now out of stock.`
                : `${pInfo.name} (${pInfo.sku}) fell to ${newStock} units (min: ${pInfo.minStock}).`,
            severity: newStock === 0 ? 'danger' : 'warning',
            isRead: false,
            referenceType: 'product',
            referenceId: pid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (clampedPaid > 0) {
        const payId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${businessId}/payments`, payId), {
          businessId,
          ownerId: uid,
          paymentNumber: `PAY-${cleanInvoice}`,
          partyType: 'customer',
          customerId: input.customer_id || null,
          supplierId: null,
          partyName: customerName?.slice(0, 120) || 'Walk-in Customer',
          saleId,
          purchaseId: null,
          referenceDoc: cleanInvoice,
          paymentDate: input.sale_date.slice(0, 10),
          amount: clampedPaid,
          paymentMethod: input.payment_method,
          referenceNote: `Initial receipt for ${cleanInvoice}`.slice(0, 240),
          isAdvance: false,
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const logId = crypto.randomUUID().replace(/-/g, '');
      tx.set(doc(db, `businesses/${businessId}/auditLogs`, logId), {
        businessId,
        ownerId: uid,
        action: 'sale_confirmed',
        entityType: 'sales',
        entityId: saleId,
        summary: `Sale ${cleanInvoice} confirmed for ₹${grandTotal.toFixed(2)}`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      return mapSaleDoc(saleId, salePayload, createdItems);
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Insufficient stock') || err.message.includes('no longer exists'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/sales/${saleId}`);
  }
}

export async function updateDraftSale(
  businessId: string,
  saleId: string,
  input: Omit<CreateSaleInput, 'confirmImmediately'> & { confirmAfterSave?: boolean }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  if (input.items.length === 0) throw new Error('Add at least one product to the sale.');

  let customerName = input.customer_name?.trim() || null;
  let customerPhone = input.customer_phone?.trim() || null;
  if (input.customer_id && !customerName) {
    const custSnap = await getDoc(doc(db, `businesses/${businessId}/customers`, input.customer_id));
    if (custSnap.exists()) {
      customerName = (custSnap.data().fullName as string) || null;
      customerPhone = (custSnap.data().phone as string) || null;
    }
  }

  const oldItemsSnap = await getDocs(
    query(
      collection(db, `businesses/${businessId}/saleItems`),
      where('ownerId', '==', uid),
      where('saleId', '==', saleId),
      limit(100)
    )
  );

  const subtotal = input.items.reduce((sum, i) => sum + Number(i.quantity) * Number(i.unit_price), 0);
  const discount = Math.max(0, Number(input.discount || 0));
  const tax = Math.max(0, Number(input.tax || 0));
  const grandTotal = Math.max(0, Number((subtotal - discount + tax).toFixed(2)));
  const clampedPaid = Math.min(Math.max(0, Number(input.amount_paid || 0)), grandTotal);
  const dueAmount = Math.max(0, Number((grandTotal - clampedPaid).toFixed(2)));
  const paymentStatus = computePaymentStatus(grandTotal, clampedPaid);
  const cleanInvoice = input.invoice_number.trim().slice(0, 48);

  const batch = writeBatch(db);
  batch.update(doc(db, `businesses/${businessId}/sales`, saleId), {
    invoiceNumber: cleanInvoice,
    customerId: input.customer_id || null,
    customerName: customerName?.slice(0, 120) || null,
    customerPhone: customerPhone?.slice(0, 32) || null,
    saleDate: input.sale_date.slice(0, 10),
    subtotal,
    discount,
    tax,
    grandTotal,
    amountPaid: clampedPaid,
    dueAmount,
    paymentMethod: input.payment_method,
    paymentStatus,
    notes: input.notes?.trim().slice(0, 400) || null,
    itemCount: input.items.length,
    updatedAt: serverTimestamp(),
  });

  for (const d of oldItemsSnap.docs) {
    batch.delete(d.ref);
  }
  for (const item of input.items) {
    const itemId = crypto.randomUUID().replace(/-/g, '');
    batch.set(doc(db, `businesses/${businessId}/saleItems`, itemId), {
      businessId,
      ownerId: uid,
      saleId,
      productId: item.product_id,
      productName: item.product_name.slice(0, 160),
      sku: item.sku.slice(0, 64),
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
      unitCost: Number(item.unit_cost),
      lineTotal: Number((Number(item.quantity) * Number(item.unit_price)).toFixed(2)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/sales/${saleId}`);
  }

  if (input.confirmAfterSave) {
    await confirmDraftSale(businessId, saleId);
  }
}

export async function confirmDraftSale(businessId: string, saleId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const itemsSnap = await getDocs(
    query(
      collection(db, `businesses/${businessId}/saleItems`),
      where('ownerId', '==', uid),
      where('saleId', '==', saleId),
      limit(100)
    )
  );
  if (itemsSnap.empty) throw new Error('Cannot confirm a sale without line items.');

  const qtyByProduct = new Map<string, number>();
  for (const d of itemsSnap.docs) {
    const x = d.data();
    const pid = x.productId as string;
    qtyByProduct.set(pid, (qtyByProduct.get(pid) ?? 0) + Number(x.quantity));
  }
  const uniqueProductIds = Array.from(qtyByProduct.keys());
  const saleRef = doc(db, `businesses/${businessId}/sales`, saleId);

  try {
    await runTransaction(db, async (tx) => {
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists()) throw new Error('Sale invoice not found.');
      const sale = saleSnap.data();
      if (sale.status !== 'draft') {
        throw new Error('Only draft invoices can be confirmed.');
      }

      const prodSnaps = await Promise.all(
        uniqueProductIds.map((pid) => tx.get(doc(db, `businesses/${businessId}/products`, pid)))
      );

      const prodMap = new Map<
        string,
        { name: string; sku: string; currentStock: number; minStock: number; purchasePrice: number }
      >();

      for (let i = 0; i < uniqueProductIds.length; i++) {
        const pid = uniqueProductIds[i];
        const pSnap = prodSnaps[i];
        if (!pSnap.exists()) throw new Error('Product in invoice no longer exists.');
        const p = pSnap.data();
        const needed = qtyByProduct.get(pid) ?? 0;
        const available = Number(p.currentStock ?? 0);
        if (available < needed) {
          throw new Error(
            `Insufficient stock for ${p.name} (${p.sku}). Available: ${available}, requested: ${needed}.`
          );
        }
        prodMap.set(pid, {
          name: String(p.name),
          sku: String(p.sku),
          currentStock: available,
          minStock: Number(p.minStockLevel ?? 0),
          purchasePrice: Number(p.purchasePrice ?? 0),
        });
      }

      // Update sale status
      tx.update(saleRef, {
        status: 'confirmed',
        updatedAt: serverTimestamp(),
      });

      // Refresh item unitCost at confirmation
      for (const itemDoc of itemsSnap.docs) {
        const pid = itemDoc.data().productId as string;
        const pInfo = prodMap.get(pid)!;
        tx.update(itemDoc.ref, {
          unitCost: pInfo.purchasePrice,
          updatedAt: serverTimestamp(),
        });
      }

      for (const pid of uniqueProductIds) {
        const pInfo = prodMap.get(pid)!;
        const deducted = qtyByProduct.get(pid)!;
        const newStock = Number((pInfo.currentStock - deducted).toFixed(3));
        tx.update(doc(db, `businesses/${businessId}/products`, pid), {
          currentStock: newStock,
          updatedAt: serverTimestamp(),
        });

        const movId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${businessId}/stockMovements`, movId), {
          businessId,
          ownerId: uid,
          productId: pid,
          productName: pInfo.name.slice(0, 160),
          sku: pInfo.sku.slice(0, 64),
          movementType: 'sale',
          quantity: -deducted,
          previousStock: pInfo.currentStock,
          newStock,
          referenceType: 'sale',
          referenceId: saleId,
          reason: `Sale confirmed (${sale.invoiceNumber})`.slice(0, 200),
          notes: null,
          movementDate: String(sale.saleDate),
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (newStock === 0 || newStock <= pInfo.minStock) {
          const notifId = crypto.randomUUID().replace(/-/g, '');
          tx.set(doc(db, `businesses/${businessId}/notifications`, notifId), {
            businessId,
            ownerId: uid,
            type: newStock === 0 ? 'out_of_stock' : 'low_stock',
            title: newStock === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
            message:
              newStock === 0
                ? `${pInfo.name} (${pInfo.sku}) is now out of stock.`
                : `${pInfo.name} (${pInfo.sku}) fell to ${newStock} units (min: ${pInfo.minStock}).`,
            severity: newStock === 0 ? 'danger' : 'warning',
            isRead: false,
            referenceType: 'product',
            referenceId: pid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const paid = Number(sale.amountPaid ?? 0);
      if (paid > 0) {
        const payId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${businessId}/payments`, payId), {
          businessId,
          ownerId: uid,
          paymentNumber: `PAY-${sale.invoiceNumber}`,
          partyType: 'customer',
          customerId: (sale.customerId as string) || null,
          supplierId: null,
          partyName: (sale.customerName as string) || 'Walk-in Customer',
          saleId,
          purchaseId: null,
          referenceDoc: String(sale.invoiceNumber),
          paymentDate: String(sale.saleDate),
          amount: paid,
          paymentMethod: sale.paymentMethod as PaymentMethod,
          referenceNote: `Initial receipt for ${sale.invoiceNumber}`.slice(0, 240),
          isAdvance: false,
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const logId = crypto.randomUUID().replace(/-/g, '');
      tx.set(doc(db, `businesses/${businessId}/auditLogs`, logId), {
        businessId,
        ownerId: uid,
        action: 'sale_confirmed',
        entityType: 'sales',
        entityId: saleId,
        summary: `Draft sale ${sale.invoiceNumber} confirmed`.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Insufficient stock') ||
        err.message.includes('Only draft') ||
        err.message.includes('not found'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/sales/${saleId}`);
  }
}

export async function cancelOrReturnSale(
  businessId: string,
  saleId: string,
  action: 'cancel' | 'return',
  reason: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const itemsSnap = await getDocs(
    query(
      collection(db, `businesses/${businessId}/saleItems`),
      where('ownerId', '==', uid),
      where('saleId', '==', saleId),
      limit(100)
    )
  );

  const qtyByProduct = new Map<string, number>();
  for (const d of itemsSnap.docs) {
    const x = d.data();
    const pid = x.productId as string;
    qtyByProduct.set(pid, (qtyByProduct.get(pid) ?? 0) + Number(x.quantity));
  }
  const uniqueProductIds = Array.from(qtyByProduct.keys());
  const saleRef = doc(db, `businesses/${businessId}/sales`, saleId);
  const nextStatus = action === 'return' ? 'returned' : 'cancelled';

  try {
    await runTransaction(db, async (tx) => {
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists()) throw new Error('Sale invoice not found.');
      const sale = saleSnap.data();

      if (sale.status === 'cancelled' || sale.status === 'returned') {
        throw new Error('This invoice is already cancelled or returned.');
      }
      if (action === 'return' && sale.status !== 'confirmed') {
        throw new Error('Only confirmed invoices can be returned.');
      }

      const wasConfirmed = sale.status === 'confirmed';
      const prodSnaps = wasConfirmed
        ? await Promise.all(
            uniqueProductIds.map((pid) => tx.get(doc(db, `businesses/${businessId}/products`, pid)))
          )
        : [];

      const existingNotes = sale.notes ? `${String(sale.notes)} · ` : '';
      const updatedNotes = `${existingNotes}${reason}`.trim().slice(0, 400);

      tx.update(saleRef, {
        status: nextStatus,
        notes: updatedNotes || null,
        updatedAt: serverTimestamp(),
      });

      if (wasConfirmed) {
        for (let i = 0; i < uniqueProductIds.length; i++) {
          const pid = uniqueProductIds[i];
          const pSnap = prodSnaps[i];
          if (!pSnap.exists()) continue;
          const p = pSnap.data();
          const prevStock = Number(p.currentStock ?? 0);
          const restored = qtyByProduct.get(pid) ?? 0;
          const newStock = Number((prevStock + restored).toFixed(3));

          tx.update(pSnap.ref, {
            currentStock: newStock,
            updatedAt: serverTimestamp(),
          });

          const movId = crypto.randomUUID().replace(/-/g, '');
          tx.set(doc(db, `businesses/${businessId}/stockMovements`, movId), {
            businessId,
            ownerId: uid,
            productId: pid,
            productName: String(p.name).slice(0, 160),
            sku: String(p.sku).slice(0, 64),
            movementType: action === 'return' ? 'sale_return' : 'sale_cancel',
            quantity: restored,
            previousStock: prevStock,
            newStock,
            referenceType: 'sale',
            referenceId: saleId,
            reason: `${action === 'return' ? 'Sale return' : 'Sale cancelled'} (${sale.invoiceNumber})`.slice(0, 200),
            notes: reason.slice(0, 300),
            movementDate: new Date().toISOString().split('T')[0],
            isDemo: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const logId = crypto.randomUUID().replace(/-/g, '');
      tx.set(doc(db, `businesses/${businessId}/auditLogs`, logId), {
        businessId,
        ownerId: uid,
        action: action === 'return' ? 'sale_returned' : 'sale_cancelled',
        entityType: 'sales',
        entityId: saleId,
        summary: `Invoice ${sale.invoiceNumber} ${nextStatus}: ${reason}`.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('already') || err.message.includes('Only confirmed'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/sales/${saleId}`);
  }
}
