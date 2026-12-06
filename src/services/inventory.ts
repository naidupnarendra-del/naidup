import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { AdjustmentType, StockMovement } from '@/src/types/database';

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function fetchStockMovements(businessId: string, maxRows = 150): Promise<StockMovement[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `businesses/${businessId}/stockMovements`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(maxRows))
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
          product: {
            id: x.productId as string,
            name: (x.productName as string) || 'Product',
            sku: (x.sku as string) || '',
          },
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adjustProductStock(params: {
  businessId: string;
  productId: string;
  adjustmentType: AdjustmentType;
  quantity: number;
  reason: string;
  notes?: string;
  movementDate?: string;
}) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const prodRef = doc(db, `businesses/${params.businessId}/products`, params.productId);

  try {
    return await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) throw new Error('Product not found');
      const prod = prodSnap.data();
      const prevStock = Number(prod.currentStock ?? 0);
      const minStock = Number(prod.minStockLevel ?? 0);

      let newStock = prevStock;
      let delta = 0;
      let movementType: StockMovement['movement_type'] = 'stock_in';

      if (params.adjustmentType === 'Stock In') {
        if (params.quantity <= 0) throw new Error('Stock In quantity must be greater than zero');
        newStock = prevStock + params.quantity;
        delta = params.quantity;
        movementType = 'stock_in';
      } else if (params.adjustmentType === 'Stock Out') {
        if (params.quantity <= 0) throw new Error('Stock Out quantity must be greater than zero');
        newStock = prevStock - params.quantity;
        if (newStock < 0) {
          throw new Error(`Insufficient stock for ${prod.name} (available: ${prevStock})`);
        }
        delta = -params.quantity;
        movementType = 'stock_out';
      } else {
        if (params.quantity < 0) throw new Error('Stock cannot be negative');
        newStock = params.quantity;
        delta = newStock - prevStock;
        movementType = 'correction';
      }

      tx.update(prodRef, {
        currentStock: newStock,
        updatedAt: serverTimestamp(),
      });

      const movId = crypto.randomUUID().replace(/-/g, '');
      tx.set(doc(db, `businesses/${params.businessId}/stockMovements`, movId), {
        businessId: params.businessId,
        ownerId: uid,
        productId: params.productId,
        productName: String(prod.name).slice(0, 160),
        sku: String(prod.sku).slice(0, 64),
        movementType,
        quantity: delta,
        previousStock: prevStock,
        newStock,
        referenceType: 'adjustment',
        referenceId: null,
        reason: params.reason.trim().slice(0, 200),
        notes: params.notes?.trim().slice(0, 300) || null,
        movementDate: params.movementDate || new Date().toISOString().split('T')[0],
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (newStock === 0 || newStock <= minStock) {
        const notifId = crypto.randomUUID().replace(/-/g, '');
        tx.set(doc(db, `businesses/${params.businessId}/notifications`, notifId), {
          businessId: params.businessId,
          ownerId: uid,
          type: newStock === 0 ? 'out_of_stock' : 'low_stock',
          title: newStock === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
          message:
            newStock === 0
              ? `${prod.name} (${prod.sku}) is now out of stock.`
              : `${prod.name} (${prod.sku}) fell to ${newStock} units (min: ${minStock}).`,
          severity: newStock === 0 ? 'danger' : 'warning',
          isRead: false,
          referenceType: 'product',
          referenceId: params.productId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const logId = crypto.randomUUID().replace(/-/g, '');
      tx.set(doc(db, `businesses/${params.businessId}/auditLogs`, logId), {
        businessId: params.businessId,
        ownerId: uid,
        action: 'stock_adjusted',
        entityType: 'products',
        entityId: params.productId,
        summary: `${params.adjustmentType} on ${prod.name}: ${prevStock} -> ${newStock} (${params.reason})`.slice(
          0,
          300
        ),
        createdAt: serverTimestamp(),
      });

      return { productId: params.productId, previousStock: prevStock, newStock };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Insufficient stock') ||
        err.message.includes('must be greater than zero') ||
        err.message.includes('cannot be negative'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `businesses/${params.businessId}/products/${params.productId}`);
  }
}
