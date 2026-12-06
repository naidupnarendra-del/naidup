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
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { Payment, PaymentMethod, PaymentStatus } from '@/src/types/database';

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function fetchPayments(businessId: string): Promise<Payment[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `businesses/${businessId}/payments`;

  try {
    const snap = await getDocs(query(collection(db, path), where('ownerId', '==', uid), limit(300)));
    return snap.docs
      .map((d) => {
        const x = d.data();
        const partyType = x.partyType as 'customer' | 'supplier';
        const partyName = (x.partyName as string) || null;
        const refDoc = (x.referenceDoc as string) || null;
        return {
          id: d.id,
          business_id: x.businessId as string,
          payment_number: x.paymentNumber as string,
          party_type: partyType,
          customer_id: (x.customerId as string) ?? null,
          supplier_id: (x.supplierId as string) ?? null,
          sale_id: (x.saleId as string) ?? null,
          purchase_id: (x.purchaseId as string) ?? null,
          payment_date: x.paymentDate as string,
          amount: Number(x.amount),
          payment_method: x.paymentMethod as PaymentMethod,
          reference_note: (x.referenceNote as string) ?? null,
          is_advance: Boolean(x.isAdvance),
          is_demo: Boolean(x.isDemo),
          created_at: tsToIso(x.createdAt),
          customer: partyType === 'customer' && partyName ? { full_name: partyName } : null,
          supplier: partyType === 'supplier' && partyName ? { name: partyName } : null,
          sale: x.saleId && refDoc ? { invoice_number: refDoc } : null,
          purchase: x.purchaseId && refDoc ? { po_number: refDoc } : null,
        };
      })
      .sort(
        (a, b) =>
          b.payment_date.localeCompare(a.payment_date) || b.created_at.localeCompare(a.created_at)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordPaymentTransaction(params: {
  businessId: string;
  partyType: 'customer' | 'supplier';
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  saleId?: string | null;
  purchaseId?: string | null;
  customerId?: string | null;
  supplierId?: string | null;
  referenceNote?: string;
  allowAdvance?: boolean;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const amount = Number(params.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  let resolvedPartyName = params.partyType === 'customer' ? 'Customer' : 'Supplier';
  if (params.partyType === 'customer' && params.customerId) {
    const cSnap = await getDoc(doc(db, `businesses/${params.businessId}/customers`, params.customerId));
    if (cSnap.exists()) resolvedPartyName = String(cSnap.data().fullName || resolvedPartyName);
  } else if (params.partyType === 'supplier' && params.supplierId) {
    const sSnap = await getDoc(doc(db, `businesses/${params.businessId}/suppliers`, params.supplierId));
    if (sSnap.exists()) resolvedPartyName = String(sSnap.data().name || resolvedPartyName);
  }

  const payId = crypto.randomUUID().replace(/-/g, '');
  const paymentNumber = `PAY-${Date.now().toString().slice(-6)}`;

  try {
    await runTransaction(db, async (tx) => {
      let refDoc: string | null = null;
      let partyName = resolvedPartyName;
      let customerId = params.customerId || null;
      let supplierId = params.supplierId || null;

      if (params.partyType === 'customer' && params.saleId) {
        const saleRef = doc(db, `businesses/${params.businessId}/sales`, params.saleId);
        const saleSnap = await tx.get(saleRef);
        if (!saleSnap.exists()) throw new Error('Linked invoice not found.');
        const sale = saleSnap.data();
        if (sale.status !== 'confirmed') {
          throw new Error('Payments can only be recorded against confirmed invoices.');
        }

        const currentDue = Number(sale.dueAmount ?? 0);
        if (!params.allowAdvance && amount > currentDue + 0.01) {
          throw new Error(
            `Payment (₹${amount.toFixed(2)}) exceeds outstanding invoice balance (₹${currentDue.toFixed(2)}).`
          );
        }

        const newPaid = Number((Number(sale.amountPaid ?? 0) + amount).toFixed(2));
        const grandTotal = Number(sale.grandTotal ?? 0);
        const newDue = Math.max(0, Number((grandTotal - newPaid).toFixed(2)));
        const nextPaymentStatus: PaymentStatus =
          newDue <= 0 ? 'paid' : newPaid > 0 ? 'partially_paid' : 'unpaid';

        refDoc = String(sale.invoiceNumber);
        partyName = (sale.customerName as string) || partyName;
        customerId = (sale.customerId as string) || customerId;

        tx.update(saleRef, {
          amountPaid: newPaid,
          dueAmount: newDue,
          paymentStatus: nextPaymentStatus,
          updatedAt: serverTimestamp(),
        });
      } else if (params.partyType === 'supplier' && params.purchaseId) {
        const poRef = doc(db, `businesses/${params.businessId}/purchases`, params.purchaseId);
        const poSnap = await tx.get(poRef);
        if (!poSnap.exists()) throw new Error('Linked purchase order not found.');
        const po = poSnap.data();
        if (po.status === 'cancelled') {
          throw new Error('Cannot record payment for a cancelled purchase order.');
        }

        const currentDue = Number(po.dueAmount ?? 0);
        if (!params.allowAdvance && amount > currentDue + 0.01) {
          throw new Error(
            `Payment (₹${amount.toFixed(2)}) exceeds outstanding PO payable (₹${currentDue.toFixed(2)}).`
          );
        }

        const newPaid = Number((Number(po.amountPaid ?? 0) + amount).toFixed(2));
        const totalAmount = Number(po.totalAmount ?? 0);
        const newDue = Math.max(0, Number((totalAmount - newPaid).toFixed(2)));
        const nextPaymentStatus: PaymentStatus =
          newDue <= 0 ? 'paid' : newPaid > 0 ? 'partially_paid' : 'unpaid';

        refDoc = String(po.poNumber);
        partyName = (po.supplierName as string) || partyName;
        supplierId = (po.supplierId as string) || supplierId;

        tx.update(poRef, {
          amountPaid: newPaid,
          dueAmount: newDue,
          paymentStatus: nextPaymentStatus,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, `businesses/${params.businessId}/payments`, payId), {
        businessId: params.businessId,
        ownerId: uid,
        paymentNumber,
        partyType: params.partyType,
        customerId: params.partyType === 'customer' ? customerId : null,
        supplierId: params.partyType === 'supplier' ? supplierId : null,
        partyName: partyName.slice(0, 120),
        saleId: params.partyType === 'customer' ? params.saleId || null : null,
        purchaseId: params.partyType === 'supplier' ? params.purchaseId || null : null,
        referenceDoc: refDoc?.slice(0, 64) || null,
        paymentDate: params.paymentDate.slice(0, 10),
        amount,
        paymentMethod: params.paymentMethod,
        referenceNote: params.referenceNote?.trim().slice(0, 240) || null,
        isAdvance: Boolean(params.allowAdvance),
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logId = crypto.randomUUID().replace(/-/g, '');
      tx.set(doc(db, `businesses/${params.businessId}/auditLogs`, logId), {
        businessId: params.businessId,
        ownerId: uid,
        action: 'payment_recorded',
        entityType: 'payments',
        entityId: payId,
        summary: `${params.partyType === 'customer' ? 'Customer receipt' : 'Supplier payment'} ${paymentNumber} of ₹${amount.toFixed(2)}`.slice(
          0,
          300
        ),
        createdAt: serverTimestamp(),
      });
    });

    return payId;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('exceeds') ||
        err.message.includes('confirmed') ||
        err.message.includes('cancelled') ||
        err.message.includes('not found'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `businesses/${params.businessId}/payments/${payId}`);
  }
}
