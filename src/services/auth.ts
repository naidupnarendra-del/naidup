import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import type { Business, BusinessSettings, Profile } from '@/src/types/database';

function generateDocId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function mapFirebaseAuthError(err: unknown, fallback: string): Error {
  const code = (err as { code?: string } | null)?.code;
  switch (code) {
    case 'auth/email-already-in-use':
      return new Error('An account with this email already exists. Please sign in instead.');
    case 'auth/invalid-email':
      return new Error('Please enter a valid email address.');
    case 'auth/weak-password':
      return new Error('Password must be at least 6 characters long.');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('Invalid email or password. Please check your credentials and try again.');
    case 'auth/user-disabled':
      return new Error('This account has been disabled. Contact support.');
    case 'auth/too-many-requests':
      return new Error('Too many attempts. Please wait a few minutes and try again.');
    case 'auth/operation-not-allowed':
      return new Error('Email/Password sign-in is not enabled in Firebase Authentication.');
    case 'auth/popup-closed-by-user':
      return new Error('Google sign-in popup was closed before completing.');
    default:
      return err instanceof Error ? err : new Error(fallback);
  }
}

export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Google Sign-In failed.');
  }
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
}) {
  try {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    const cleanName = params.fullName.trim().slice(0, 120);
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    await sendEmailVerification(cred.user);
    return cred.user;
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Unable to create account.');
  }
}

export async function signInWithEmail(email: string, password: string) {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return cred.user;
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Unable to sign in with email and password.');
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in first to request a verification email.');
  try {
    await sendEmailVerification(user);
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Failed to send verification email.');
  }
}

export async function reloadCurrentUserAndToken(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  await user.reload();
  await user.getIdToken(true);
  return Boolean(auth.currentUser?.emailVerified);
}

export async function sendPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Could not send password reset email.');
  }
}

export async function signOutUser() {
  await signOut(auth);
}

export async function createBusinessWorkspace(params: {
  fullName: string;
  businessName: string;
  phone: string;
}): Promise<{ business: Business; settings: BusinessSettings; profile: Profile }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first to create a business.');
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before creating your business workspace.');
  }

  const uid = user.uid;
  const businessId = generateDocId();

  const userPublicRef = doc(db, 'users', uid);
  const userPrivateRef = doc(db, 'users', uid, 'private', 'info');
  const businessRef = doc(db, 'businesses', businessId);
  const settingsRef = doc(db, 'businesses', businessId, 'settings', 'default');

  const cleanFullName = params.fullName.trim().slice(0, 120) || user.displayName || 'Business Owner';
  const cleanBusinessName = params.businessName.trim().slice(0, 140) || 'My Stockify Store';
  const cleanPhone = params.phone.trim().slice(0, 32) || null;
  const email = user.email || `${uid}@stockify.app`;

  try {
    const batch = writeBatch(db);

    batch.set(businessRef, {
      ownerId: uid,
      name: cleanBusinessName,
      email,
      phone: cleanPhone,
      address: null,
      city: null,
      state: null,
      postalCode: null,
      gstin: null,
      logoUrl: null,
      currency: 'INR',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(settingsRef, {
      businessId,
      ownerId: uid,
      invoicePrefix: 'INV',
      poPrefix: 'PO',
      invoiceFooter: 'Thank you for your business. Subject to local jurisdiction.',
      defaultTaxRate: 18,
      defaultMinStock: 5,
      enableLowStockAlerts: true,
      defaultCurrency: 'INR',
      compactProductTable: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(userPublicRef, {
      uid,
      displayName: cleanFullName,
      businessId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(userPrivateRef, {
      uid,
      fullName: cleanFullName,
      email,
      phone: cleanPhone,
      avatarUrl: user.photoURL || null,
      businessId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}`);
  }

  return {
    business: {
      id: businessId,
      owner_id: uid,
      name: cleanBusinessName,
      email,
      phone: cleanPhone,
      address: null,
      city: null,
      state: null,
      postal_code: null,
      gstin: null,
      logo_url: null,
      currency: 'INR',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    settings: {
      id: 'default',
      business_id: businessId,
      invoice_prefix: 'INV',
      po_prefix: 'PO',
      invoice_footer: 'Thank you for your business. Subject to local jurisdiction.',
      default_tax_rate: 18,
      default_min_stock: 5,
      enable_low_stock_alerts: true,
      default_currency: 'INR',
      compact_product_table: false,
    },
    profile: {
      id: uid,
      full_name: cleanFullName,
      email,
      phone: cleanPhone,
      avatar_url: user.photoURL || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  };
}

export async function loadActiveWorkspace(): Promise<{
  profile: Profile | null;
  business: Business | null;
  settings: BusinessSettings | null;
  role: 'owner' | 'manager' | 'staff' | null;
  needsOnboarding: boolean;
  needsEmailVerification: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    return {
      profile: null,
      business: null,
      settings: null,
      role: null,
      needsOnboarding: false,
      needsEmailVerification: false,
    };
  }

  // Firestore security rules require email_verified == true; skip DB reads until verified
  if (!user.emailVerified) {
    return {
      profile: {
        id: user.uid,
        full_name: user.displayName || 'Business Owner',
        email: user.email || '',
        phone: user.phoneNumber || null,
        avatar_url: user.photoURL || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      business: null,
      settings: null,
      role: null,
      needsOnboarding: true,
      needsEmailVerification: true,
    };
  }

  const uid = user.uid;
  let businessId: string | null = null;

  try {
    const userPubSnap = await getDoc(doc(db, 'users', uid));
    if (userPubSnap.exists()) {
      businessId = (userPubSnap.data().businessId as string) || null;
    } else {
      const q = query(collection(db, 'businesses'), where('ownerId', '==', uid), limit(1));
      const bizList = await getDocs(q);
      if (!bizList.empty) {
        businessId = bizList.docs[0].id;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (!businessId) {
    return {
      profile: {
        id: uid,
        full_name: user.displayName || 'Business Owner',
        email: user.email || '',
        phone: user.phoneNumber || null,
        avatar_url: user.photoURL || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      business: null,
      settings: null,
      role: null,
      needsOnboarding: true,
      needsEmailVerification: false,
    };
  }

  try {
    const [privSnap, bizSnap, setSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid, 'private', 'info')),
      getDoc(doc(db, 'businesses', businessId)),
      getDoc(doc(db, 'businesses', businessId, 'settings', 'default')),
    ]);

    if (!bizSnap.exists()) {
      return {
        profile: null,
        business: null,
        settings: null,
        role: null,
        needsOnboarding: true,
        needsEmailVerification: false,
      };
    }

    const b = bizSnap.data();
    const p = privSnap.exists() ? privSnap.data() : null;
    const s = setSnap.exists() ? setSnap.data() : null;

    if (!setSnap.exists()) {
      await setDoc(doc(db, 'businesses', businessId, 'settings', 'default'), {
        businessId,
        ownerId: uid,
        invoicePrefix: 'INV',
        poPrefix: 'PO',
        invoiceFooter: 'Thank you for your business. Subject to local jurisdiction.',
        defaultTaxRate: 18,
        defaultMinStock: 5,
        enableLowStockAlerts: true,
        defaultCurrency: 'INR',
        compactProductTable: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const profile: Profile = {
      id: uid,
      full_name: (p?.fullName as string) || user.displayName || 'Business Owner',
      email: (p?.email as string) || user.email || '',
      phone: (p?.phone as string) || null,
      avatar_url: (p?.avatarUrl as string) || user.photoURL || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const business: Business = {
      id: bizSnap.id,
      owner_id: b.ownerId as string,
      name: b.name as string,
      email: (b.email as string) ?? null,
      phone: (b.phone as string) ?? null,
      address: (b.address as string) ?? null,
      city: (b.city as string) ?? null,
      state: (b.state as string) ?? null,
      postal_code: (b.postalCode as string) ?? null,
      gstin: (b.gstin as string) ?? null,
      logo_url: (b.logoUrl as string) ?? null,
      currency: (b.currency as string) || 'INR',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const settings: BusinessSettings = {
      id: 'default',
      business_id: businessId,
      invoice_prefix: (s?.invoicePrefix as string) || 'INV',
      po_prefix: (s?.poPrefix as string) || 'PO',
      invoice_footer:
        (s?.invoiceFooter as string) || 'Thank you for your business. Subject to local jurisdiction.',
      default_tax_rate: Number(s?.defaultTaxRate ?? 18),
      default_min_stock: Number(s?.defaultMinStock ?? 5),
      enable_low_stock_alerts: Boolean(s?.enableLowStockAlerts ?? true),
      default_currency: (s?.defaultCurrency as string) || 'INR',
      compact_product_table: Boolean(s?.compactProductTable ?? false),
    };

    return {
      profile,
      business,
      settings,
      role: 'owner',
      needsOnboarding: false,
      needsEmailVerification: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `businesses/${businessId}`);
  }
}
