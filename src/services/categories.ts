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
import type { Category } from '@/src/types/database';

function tsToIso(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function fetchCategories(businessId: string): Promise<Category[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const catPath = `businesses/${businessId}/categories`;
  const prodPath = `businesses/${businessId}/products`;

  try {
    const [catSnap, prodSnap] = await Promise.all([
      getDocs(query(collection(db, catPath), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, prodPath), where('ownerId', '==', uid), limit(300))),
    ]);

    const counts = new Map<string, number>();
    for (const p of prodSnap.docs) {
      const catId = p.data().categoryId as string | null;
      if (catId) counts.set(catId, (counts.get(catId) ?? 0) + 1);
    }

    return catSnap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          business_id: x.businessId as string,
          name: x.name as string,
          description: (x.description as string) ?? null,
          is_demo: Boolean(x.isDemo),
          created_at: tsToIso(x.createdAt),
          updated_at: tsToIso(x.updatedAt),
          product_count: counts.get(d.id) ?? 0,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, catPath);
  }
}

export async function createCategory(
  businessId: string,
  payload: { name: string; description?: string }
): Promise<Category> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/categories`;
  const cleanName = payload.name.trim().slice(0, 80);

  const existing = await getDocs(query(collection(db, path), where('ownerId', '==', uid), limit(200)));
  if (existing.docs.some((d) => String(d.data().name).toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`Category "${cleanName}" already exists.`);
  }

  const id = crypto.randomUUID().replace(/-/g, '');
  try {
    await setDoc(doc(db, path, id), {
      businessId,
      ownerId: uid,
      name: cleanName,
      description: payload.description?.trim().slice(0, 300) || null,
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      business_id: businessId,
      name: cleanName,
      description: payload.description?.trim() || null,
      is_demo: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      product_count: 0,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function updateCategory(
  businessId: string,
  categoryId: string,
  payload: { name: string; description?: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const path = `businesses/${businessId}/categories`;
  const cleanName = payload.name.trim().slice(0, 80);

  const existing = await getDocs(query(collection(db, path), where('ownerId', '==', uid), limit(200)));
  if (
    existing.docs.some(
      (d) => d.id !== categoryId && String(d.data().name).toLowerCase() === cleanName.toLowerCase()
    )
  ) {
    throw new Error(`Category "${cleanName}" already exists.`);
  }

  try {
    await updateDoc(doc(db, path, categoryId), {
      name: cleanName,
      description: payload.description?.trim().slice(0, 300) || null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${path}/${categoryId}`);
  }
}

export async function deleteCategory(businessId: string, categoryId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const prodCheck = await getDocs(
    query(
      collection(db, `businesses/${businessId}/products`),
      where('ownerId', '==', uid),
      where('categoryId', '==', categoryId),
      limit(1)
    )
  );
  if (!prodCheck.empty) {
    throw new Error('Cannot delete this category because products are currently assigned to it.');
  }

  const path = `businesses/${businessId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
