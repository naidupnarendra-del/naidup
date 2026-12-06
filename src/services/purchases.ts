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
import type { PaymentMethod, PaymentStatus, Purchase, PurchaseItem } from '@/src/types/database';

export interface PurchaseItemInput {
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  purchase_price: number;
}

export interface CreatePurchaseInput {
  po_number: string;
  supplier_id: string | null;
  supplier_name?: string | null;
  purchase_date: string;
  discount: number;
  tax: number;
  amount_paid: number;
  payment_method: PaymentMethod;
  notes?: string;
  items: PurchaseItemInput[];
  initialStatus: 'draft' | 'ordered' | 'received';
}

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function computePaymentStatus(totalAmount: number, amountPaid: number): PaymentStatus {
  const due = Math.max(0, totalAmount - amountPaid);
  if (due <= 0 && totalAmount > 0) return 'paid';
  if (amountPaid > 0) return 'partially_paid';
  return 'unpaid';
}

function mapPurchaseItemDoc(id: string, x: Record<string, unknown>): PurchaseItem {
  return {
    id,
    business_id: x.businessId as string,
    purchase_id: x.purchaseId as string,
    product_id: x.productId as string,
    product_name: x.productName as string,
    sku: x.sku as string,
    quantity: Number(x.quantity),
    purchase_price: Number(x.purchasePrice),
    line_total: Number(x.lineTotal),
  };
}

function mapPurchaseDoc(
  id: string,
  x: Record<string, unknown>,
  items: PurchaseItem[]
): Purchase {
  const supplierId = (x.supplierId as string) ?? null;
  const supplierName = (x.supplierName as string) ?? null;
  return {
    id,
    business_id: x.businessId as string,
    po_number: x.poNumber as string,
    supplier_id: supplierId,
    purchase_date: x.purchaseDate as string,
    status: x.status as Purchase['status'],
    subtotal: Number(x.subtotal),
    discount: Number(x.discount),
    tax: Number(x.tax),
    total_amount: Number(x.totalAmount),
    amount_paid: Number(x.amountPaid),
    due_amount: Number(x.dueAmount),
    payment_method: x.paymentMethod as PaymentMethod,
    payment_status: x.paymentStatus as PaymentStatus,
    notes: (x.notes as string) ?? null,
    is_demo: Boolean(x.isDemo),
    created_at: tsToIso(x.createdAt),
    updated_at: tsToIso(x.updatedAt),
    supplier: supplierId
      ? {
          id: supplierId,
          business_id: x.businessId as string,
          supplier_code: '',
          name: supplierName || 'Supplier',
          company_name: null,
          contact_person: null,
          phone: '',
          email: null,
          address: null,
          city: null,
          state: null,
          postal_code: null,
          is_demo: false,
          created_at: tsToIso(x.createdAt),
          updated_at: tsToIso(x.updatedAt),
        }
      : null,
    purchase_items: items,
  };
}

export async function fetchPurchases(businessId: string): Promise<Purchase[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const poPath = `businesses/${businessId}/purchases`;
  const itemPath = `businesses/${businessId}/purchaseItems`;

  try {
    const [poSnap, itemSnap] = await Promise.all([
      getDocs(query(collection(db, poPath), where('ownerId', '==', uid), limit(300))),
      getDocs(query(collection(db, itemPath), where('ownerId', '==', uid), limit(1000))),
    ]);

    const itemsByPo = new Map<string, PurchaseItem[]>();
    for (const d of itemSnap.docs) {
      const mapped = mapPurchaseItemDoc(d.id, d.data());
      const arr = itemsByPo.get(mapped.purchase_id) ?? [];
      arr.push(mapped);
      itemsByPo.set(mapped.purchase_id, arr);
    }

    return poSnap.docs
      .map((d) => mapPurchaseDoc(d.id, d.data(), itemsByPo.get(d.id) ?? []))
      .sort(
        (a, b) =>
          b.purchase_date.localeCompare(a.purchase_date) || b.created_at.localeCompare(a.created_at)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, poPath);
  }
}

export async function createPurchase(
  businessId: string,
  input: CreatePurchaseInput
): Promise<Purchase> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  if (input.items.length === 0) {
    throw new Error('Add at least one product to the purchase order.');
  }

  const cleanPo = input.po_number.trim().slice(0, 48);
  const existingPo = await getDocs(
    query(
      collection(db, `businesses/${businessId}/purchases`),
      where('ownerId', '==', uid),
      where('poNumber', '==', cleanPo),
      limit(1)
    )
  );
  if (!existingPo.empty) {
    throw new Error(`Purchase Order "${cleanPo}" already exists.`);
  }

  let supplierName = input.supplier_name?.trim() || null;
  if (input.supplier_id && !supplierName) {
    const supSnap = await getDoc(doc(db, `businesses/${businessId}/suppliers`, input.supplier_id));
    if (supSnap.exists()) {
      supplierName = (supSnap.data().name as string) || null;
    }
  }

  const subtotal = input.items.reduce(
    (sum, i) => sum + Number(i.quantity) * Number(i.purchase_price),
    0
  );
  const discount = Math.max(0, Number(input.discount || 0));
  const tax = Math.max(0, Number(input.tax || 0));
  const totalAmount = Math.max(0, Number((subtotal - discount + tax).toFixed(2)));
  const clampedPaid = Math.min(Math.max(0, Number(input.amount_paid || 0)), totalAmount);
  const dueAmount = Math.max(0, Number((totalAmount - clampedPaid).toFixed(2)));
  const paymentStatus = computePaymentStatus(totalAmount, clampedPaid);

  const poId = crypto.randomUUID().replace(/-/g, '');
  const poRef = doc(db, `businesses/${businessId}/purchases`, poId);

  const poPayload = {
    businessId,
    ownerId: uid,
    poNumber: cleanPo,
    supplierId: input.supplier_id || null,
    supplierName: supplierName?.slice(0, 120) || null,
    purchaseDate: input.purchase_date.slice(0, 10),
    status: input.initialStatus,
    subtotal,
    discount,
    tax,
    totalAmount,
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

  if (input.initialStatus !== 'received') {
    try {
      const batch = writeBatch(db);
      batch.set(poRef, poPayload);
      const createdItems: PurchaseItem[] = [];
      for (const item of input.items) {
        const itemId = crypto.randomUUID().replace(/-/g, '');
        const itemData = {
          businessId,
          ownerId: uid,
          purchaseId: poId,
          productId: item.product_id,
          productName: item.product_name.slice(0, 160),
          sku: item.sku.slice(0, 64),
          quantity: Number(item.quantity),
          purchasePrice: Number(item.purchase_price),
          lineTotal: Number((Number(item.quantity) * Number(item.purchase_price)).toFixed(2)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, `businesses/${businessId}/purchaseItems`, itemId), itemData);
        createdItems.push(mapPurchaseItemDoc(itemId, itemData));
      }
      if (clampedPaid > 0) {
        const payId = crypto.randomUUID().replace(/-/g, '');
        batch.set(doc(db, `businesses/${businessId}/payments`, payId), {
          businessId,
          ownerId: uid,
          paymentNumber: `PAY-${cleanPo}`,
          partyType: 'supplier',
          customerId: null,
          supplierId: input.supplier_id || null,
          partyName: supplierName?.slice(0, 120) || 'Supplier',
          saleId: null,
          purchaseId: poId,
          referenceDoc: cleanPo,
          paymentDate: input.purchase_date.slice(0, 10),
          amount: clampedPaid,
          paymentMethod: input.payment_method,
          referenceNote: `Advance/Initial payment for ${cleanPo}`.slice(0, 240),
          isAdvance: false,
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return mapPurchaseDoc(poId, poPayload, createdItems);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/purchases/${poId}`);
    }
  }

  // Received immediately: atomic transaction increasing stock & updating purchasePrice
  const aggByProduct = new Map<string, { qty: number; price: number }>();
  for (const item of input.items) {
    const prev = aggByProduct.get(item.product_id);
    aggByProduct.set(item.product_id, {
      qty: (prev?.qty ?? 0) + Number(item.quantity),
      price: Number(item.purchase_price),
    });
  }
  const uniqueProductIds = Array.from(aggByProduct.keys());

  try {
    return await runTransaction(db, async (tx) => {
      const prodSnaps = await Promise.all(
        uniqueProductIds.map((pid) => tx.get(doc(db, `businesses/${businessId}/products`, pid)))
      );

      const prodMap = new Map<string, { name: string; sku: string; currentStock: number }>();
      for (let i = 0; i < uniqueProductIds.length; i++) {
        const pid = uniqueProductIds[i];
        const snap = prodSnaps[i];
        if (!snap.exists()) throw new Error('Selected product no longer exists.');
        const d = snap.data();
        prodMap.set(pid, {
          name: String(d.name),
          sku: String(d.sku),
          currentStock: Number(d.currentStock ?? 0),
        });
      }

      tx.set(poRef, poPayload);

      const createdItems: PurchaseItem[] = [];
      for (const item of input.items) {
        const itemId = crypto.randomUUID().replace(/-/g, '');
        const itemData = {
          businessId,
          ownerId: uid,
          purchaseId: poId,
          productId: item.product_id,
          productName: item.product_name.slice(0, 160),
          sku: item.sku.slice(0, 64),
          quantity: Number(item.quantity),
          purchasePrice: Number(item.purchase_price),
          lineTotal: Number((Number(item.quantity) * Number(item.purchase_price)).toFixed(2)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(doc(db, `businesses/${businessId}/purchaseItems`, itemId), itemData);
        createdItems.push(mapPurchaseItemDoc(itemId, itemData));
      }

      for (const pid of uniqueProductIds) {
        const pInfo = prodMap.get(pid)!;
        const agg = aggByProduct.get(pid)!;
        const newStock = Number((pInfo.currentStock + agg.qty).toFixed(3));
        tx.update(doc(db, `businesses/${businessId}/products`, pid), {
          currentStock: newStock,
          purchasePrice: agg.price,
          updatedAt: serverTimestamp(),
        });

        const movId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${businessId}/stockMovements`, movId), {
          businessId,
          ownerId: uid,
          productId: pid,
          productName: pInfo.name.slice(0, 160),
          sku: pInfo.sku.slice(0, 64),
          movementType: 'purchase_receive',
          quantity: agg.qty,
          previousStock: pInfo.currentStock,
          newStock,
          referenceType: 'purchase',
          referenceId: poId,
          reason: `Purchase received (${cleanPo})`.slice(0, 200),
          notes: null,
          movementDate: input.purchase_date.slice(0, 10),
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (clampedPaid > 0) {
        const payId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${businessId}/payments`, payId), {
          businessId,
          ownerId: uid,
          paymentNumber: `PAY-${cleanPo}`,
          partyType: 'supplier',
          customerId: null,
          supplierId: input.supplier_id || null,
          partyName: supplierName?.slice(0, 120) || 'Supplier',
          saleId: null,
          purchaseId: poId,
          referenceDoc: cleanPo,
          paymentDate: input.purchase_date.slice(0, 10),
          amount: clampedPaid,
          paymentMethod: input.payment_method,
          referenceNote: `Payment for ${cleanPo}`.slice(0, 240),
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
        action: 'purchase_received',
        entityType: 'purchases',
        entityId: poId,
        summary: `Purchase ${cleanPo} received for ₹${totalAmount.toFixed(2)}`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      return mapPurchaseDoc(poId, poPayload, createdItems);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/purchases/${poId}`);
  }
}

export async function updateDraftPurchase(
  businessId: string,
  purchaseId: string,
  input: Omit<CreatePurchaseInput, 'initialStatus'> & { receiveNow?: boolean }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  if (input.items.length === 0) throw new Error('Add at least one product to the purchase order.');

  let supplierName = input.supplier_name?.trim() || null;
  if (input.supplier_id && !supplierName) {
    const supSnap = await getDoc(doc(db, `businesses/${businessId}/suppliers`, input.supplier_id));
    if (supSnap.exists()) {
      supplierName = (supSnap.data().name as string) || null;
    }
  }

  const oldItemsSnap = await getDocs(
    query(
      collection(db, `businesses/${businessId}/purchaseItems`),
      where('ownerId', '==', uid),
      where('purchaseId', '==', purchaseId),
      limit(100)
    )
  );

  const subtotal = input.items.reduce(
    (sum, i) => sum + Number(i.quantity) * Number(i.purchase_price),
    0
  );
  const discount = Math.max(0, Number(input.discount || 0));
  const tax = Math.max(0, Number(input.tax || 0));
  const totalAmount = Math.max(0, Number((subtotal - discount + tax).toFixed(2)));
  const clampedPaid = Math.min(Math.max(0, Number(input.amount_paid || 0)), totalAmount);
  const dueAmount = Math.max(0, Number((totalAmount - clampedPaid).toFixed(2)));
  const paymentStatus = computePaymentStatus(totalAmount, clampedPaid);
  const cleanPo = input.po_number.trim().slice(0, 48);

  const batch = writeBatch(db);
  batch.update(doc(db, `businesses/${businessId}/purchases`, purchaseId), {
    poNumber: cleanPo,
    supplierId: input.supplier_id || null,
    supplierName: supplierName?.slice(0, 120) || null,
    purchaseDate: input.purchase_date.slice(0, 10),
    subtotal,
    discount,
    tax,
    totalAmount,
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
    batch.set(doc(db, `businesses/${businessId}/purchaseItems`, itemId), {
      businessId,
      ownerId: uid,
      purchaseId,
      productId: item.product_id,
      productName: item.product_name.slice(0, 160),
      sku: item.sku.slice(0, 64),
      quantity: Number(item.quantity),
      purchasePrice: Number(item.purchase_price),
      lineTotal: Number((Number(item.quantity) * Number(item.purchase_price)).toFixed(2)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/purchases/${purchaseId}`);
  }

  if (input.receiveNow) {
    await receivePurchaseOrder(businessId, purchaseId);
  }
}

export async function receivePurchaseOrder(businessId: string, purchaseId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const itemsSnap = await getDocs(
    query(
      collection(db, `businesses/${businessId}/purchaseItems`),
      where('ownerId', '==', uid),
      where('purchaseId', '==', purchaseId),
      limit(100)
    )
  );
  if (itemsSnap.empty) throw new Error('Purchase order has no items.');

  const aggByProduct = new Map<string, { qty: number; price: number }>();
  for (const d of itemsSnap.docs) {
    const x = d.data();
    const pid = x.productId as string;
    const prev = aggByProduct.get(pid);
    aggByProduct.set(pid, {
      qty: (prev?.qty ?? 0) + Number(x.quantity),
      price: Number(x.purchasePrice),
    });
  }
  const uniqueProductIds = Array.from(aggByProduct.keys());
  const poRef = doc(db, `businesses/${businessId}/purchases`, purchaseId);

  try {
    await runTransaction(db, async (tx) => {
      const poSnap = await tx.get(poRef);
      if (!poSnap.exists()) throw new Error('Purchase order not found.');
      const po = poSnap.data();
      if (po.status !== 'draft' && po.status !== 'ordered') {
        throw new Error('Only draft or ordered purchase orders can be received.');
      }

      const prodSnaps = await Promise.all(
        uniqueProductIds.map((pid) => tx.get(doc(db, `businesses/${businessId}/products`, pid)))
      );

      tx.update(poRef, {
        status: 'received',
        updatedAt: serverTimestamp(),
      });

      for (let i = 0; i < uniqueProductIds.length; i++) {
        const pid = uniqueProductIds[i];
        const pSnap = prodSnaps[i];
        if (!pSnap.exists()) throw new Error('Product in purchase order no longer exists.');
        const p = pSnap.data();
        const prevStock = Number(p.currentStock ?? 0);
        const agg = aggByProduct.get(pid)!;
        const newStock = Number((prevStock + agg.qty).toFixed(3));

        tx.update(pSnap.ref, {
          currentStock: newStock,
          purchasePrice: agg.price,
          updatedAt: serverTimestamp(),
        });

        const movId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${businessId}/stockMovements`, movId), {
          businessId,
          ownerId: uid,
          productId: pid,
          productName: String(p.name).slice(0, 160),
          sku: String(p.sku).slice(0, 64),
          movementType: 'purchase_receive',
          quantity: agg.qty,
          previousStock: prevStock,
          newStock,
          referenceType: 'purchase',
          referenceId: purchaseId,
          reason: `Purchase received (${po.poNumber})`.slice(0, 200),
          notes: null,
          movementDate: new Date().toISOString().split('T')[0],
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const logId = crypto.randomUUID().replace(/-/g, '');
      tx.set(doc(db, `businesses/${businessId}/auditLogs`, logId), {
        businessId,
        ownerId: uid,
        action: 'purchase_received',
        entityType: 'purchases',
        entityId: purchaseId,
        summary: `Purchase ${po.poNumber} received into inventory`.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Only draft') || err.message.includes('not found'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/purchases/${purchaseId}`);
  }
}

export async function cancelPurchaseOrder(
  businessId: string,
  purchaseId: string,
  reason: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const itemsSnap = await getDocs(
    query(
      collection(db, `businesses/${businessId}/purchaseItems`),
      where('ownerId', '==', uid),
      where('purchaseId', '==', purchaseId),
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
  const poRef = doc(db, `businesses/${businessId}/purchases`, purchaseId);

  try {
    await runTransaction(db, async (tx) => {
      const poSnap = await tx.get(poRef);
      if (!poSnap.exists()) throw new Error('Purchase order not found.');
      const po = poSnap.data();
      if (po.status === 'cancelled') {
        throw new Error('This purchase order is already cancelled.');
      }

      const wasReceived = po.status === 'received';
      const prodSnaps = wasReceived
        ? await Promise.all(
            uniqueProductIds.map((pid) => tx.get(doc(db, `businesses/${businessId}/products`, pid)))
          )
        : [];

      if (wasReceived) {
        for (let i = 0; i < uniqueProductIds.length; i++) {
          const pid = uniqueProductIds[i];
          const pSnap = prodSnaps[i];
          if (!pSnap.exists()) continue;
          const p = pSnap.data();
          const prevStock = Number(p.currentStock ?? 0);
          const reverseQty = qtyByProduct.get(pid) ?? 0;
          if (prevStock < reverseQty) {
            throw new Error(
              `Cannot cancel received PO: ${p.name} only has ${prevStock} units left (need ${reverseQty} to reverse).`
            );
          }
        }
      }

      const existingNotes = po.notes ? `${String(po.notes)} · ` : '';
      tx.update(poRef, {
        status: 'cancelled',
        notes: `${existingNotes}${reason}`.trim().slice(0, 400) || null,
        updatedAt: serverTimestamp(),
      });

      if (wasReceived) {
        for (let i = 0; i < uniqueProductIds.length; i++) {
          const pid = uniqueProductIds[i];
          const pSnap = prodSnaps[i];
          if (!pSnap.exists()) continue;
          const p = pSnap.data();
          const prevStock = Number(p.currentStock ?? 0);
          const reverseQty = qtyByProduct.get(pid) ?? 0;
          const newStock = Number((prevStock - reverseQty).toFixed(3));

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
            movementType: 'purchase_cancel',
            quantity: -reverseQty,
            previousStock: prevStock,
            newStock,
            referenceType: 'purchase',
            referenceId: purchaseId,
            reason: `Purchase cancelled (${po.poNumber})`.slice(0, 200),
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
        action: 'purchase_cancelled',
        entityType: 'purchases',
        entityId: purchaseId,
        summary: `Purchase ${po.poNumber} cancelled: ${reason}`.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Cannot cancel') || err.message.includes('already cancelled'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/purchases/${purchaseId}`);
  }
}
