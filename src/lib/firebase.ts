import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
void getRedirectResult(auth).catch(() => undefined);

export async function syncFirebaseUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email || !user.emailVerified) return;

  const publicPath = `users/${user.uid}`;
  const publicRef = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Household Member').trim().slice(0, 100);
  const photoUrl = (user.photoURL || '').trim().slice(0, 500);

  try {
    const existingPublic = await getDoc(publicRef);
    if (!existingPublic.exists()) {
      await setDoc(publicRef, {
        uid: user.uid,
        displayName,
        photoUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(publicRef, {
        displayName,
        photoUrl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  const privatePath = `users/${user.uid}/private/info`;
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  const email = user.email.trim().slice(0, 160);

  try {
    const existingPrivate = await getDoc(privateRef);
    if (!existingPrivate.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email,
        authProvider: 'google.com',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email,
        authProvider: 'google.com',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

const inFlightFirebaseExchange = new Map<string, Promise<{ token: string; user: Record<string, unknown> }>>();

export async function authenticateWithFirebaseUser(
  firebaseUser: User
): Promise<{ token: string; user: Record<string, unknown> }> {
  const existing = inFlightFirebaseExchange.get(firebaseUser.uid);
  if (existing) return existing;

  const task = (async () => {
    const idToken = await firebaseUser.getIdToken();

    // Sync profile to Firestore in the background so offline/rules hiccups never block login
    const syncPromise = syncFirebaseUserProfile(firebaseUser).catch((err) => {
      console.warn('Non-fatal Firestore profile sync issue:', err);
    });

    const res = await fetch('/api/auth/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });

    await syncPromise;

    let data: { token?: string; user?: Record<string, unknown>; error?: string } = {};
    try {
      data = (await res.json()) as { token?: string; user?: Record<string, unknown>; error?: string };
    } catch {
      // Non-JSON response
    }

    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Could not verify Google Sign-In session.');
    }
    return { token: data.token, user: data.user };
  })().finally(() => {
    inFlightFirebaseExchange.delete(firebaseUser.uid);
  });

  inFlightFirebaseExchange.set(firebaseUser.uid, task);
  return task;
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export function formatFirebaseAuthError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code || '')
    : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in request was superseded. Please try again.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In provider is not enabled in Firebase Authentication.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google Sign-In. Check your connection and retry.';
    case 'auth/user-disabled':
      return 'This Google account has been disabled.';
    case 'auth/too-many-requests':
      return 'Too many login attempts. Please wait a moment and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/invalid-credential':
      return 'Invalid credentials. Please try signing in again.';
    case 'auth/internal-error':
      return 'Authentication service encountered a temporary error. Please try again.';
    default:
      if (error instanceof Error && error.message) {
        if (error.message.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(error.message) as { error?: string };
            if (parsed.error) return parsed.error;
          } catch {
            // Fall through
          }
          return 'Unable to complete authentication sync. Please try again.';
        }
        return error.message;
      }
      return 'Unable to sign in with Google right now. Please try again.';
  }
}
