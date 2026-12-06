import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { AppNotification } from '@/src/types/database';

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function fetchNotifications(businessId: string): Promise<AppNotification[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `businesses/${businessId}/notifications`;

  try {
    const snap = await getDocs(query(collection(db, path), where('ownerId', '==', uid), limit(100)));
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          business_id: x.businessId as string,
          type: x.type as string,
          title: x.title as string,
          message: x.message as string,
          severity: x.severity as AppNotification['severity'],
          is_read: Boolean(x.isRead),
          reference_type: (x.referenceType as string) ?? null,
          reference_id: (x.referenceId as string) ?? null,
          created_at: tsToIso(x.createdAt),
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markNotificationRead(businessId: string, notificationId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const path = `businesses/${businessId}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, path), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(businessId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const path = `businesses/${businessId}/notifications`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), where('isRead', '==', false), limit(200))
    );
    if (snap.empty) return;
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.update(d.ref, {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(businessId: string, notificationId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const path = `businesses/${businessId}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function runLowStockScan(businessId: string): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const prodPath = `businesses/${businessId}/products`;
  const notifPath = `businesses/${businessId}/notifications`;

  try {
    const prodSnap = await getDocs(
      query(collection(db, prodPath), where('ownerId', '==', uid), where('status', '==', 'active'), limit(300))
    );
    const lowItems = prodSnap.docs.filter((d) => {
      const x = d.data();
      return Number(x.currentStock ?? 0) <= Number(x.minStockLevel ?? 0);
    });

    if (lowItems.length === 0) return 0;

    const batch = writeBatch(db);
    for (const d of lowItems) {
      const item = d.data();
      const stock = Number(item.currentStock ?? 0);
      const min = Number(item.minStockLevel ?? 0);
      const isOut = stock === 0;
      const notifId = crypto.randomUUID().replace(/-/g, '');
      batch.set(doc(db, notifPath, notifId), {
        businessId,
        ownerId: uid,
        type: isOut ? 'out_of_stock' : 'low_stock',
        title: isOut ? 'Out of Stock Alert' : 'Low Stock Alert',
        message: `${item.name} (${item.sku}) has ${stock} units remaining (min: ${min}).`.slice(0, 320),
        severity: isOut ? 'danger' : 'warning',
        isRead: false,
        referenceType: 'product',
        referenceId: d.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return lowItems.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, notifPath);
  }
}
