import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { clampString } from '../utils/gametaMath';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/meetings.space.created');
provider.addScope('https://www.googleapis.com/auth/meetings.space.readonly');

let isSigningIn = false;
let cachedAccessToken: string | null = null;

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
  path: string | null,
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
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function initAuth(
  onAuthChange: (user: User | null, accessToken: string | null) => void,
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (!isSigningIn) {
        onAuthChange(user, cachedAccessToken);
      }
    } else {
      cachedAccessToken = null;
      onAuthChange(null, null);
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string | null }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    await syncUserProfile(result.user);
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export async function logout(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const rawEmail = clampString(user.email || 'usuario@gameta.ai', 254);
  const safeEmail = rawEmail.length >= 3 ? rawEmail : 'usuario@gameta.ai';
  const safeDisplayName =
    clampString(user.displayName || 'Usuario Gameta', 120) || 'Usuario Gameta';

  let exists = false;
  try {
    const existingSnap = await getDoc(userRef);
    exists = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!exists) {
    try {
      await setDoc(userRef, {
        uid: clampString(user.uid, 128),
        email: safeEmail,
        displayName: safeDisplayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  try {
    await updateDoc(userRef, {
      email: safeEmail,
      displayName: safeDisplayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface CreationRecord {
  id: string;
  ownerId: string;
  kind: 'chat' | 'image' | 'video' | 'music' | 'audio' | 'transcript';
  model: string;
  title: string;
  prompt: string;
  outputSummary: string;
  aspectRatio?: string;
}

export async function saveCreation(
  input: Omit<CreationRecord, 'id' | 'ownerId'>,
): Promise<CreationRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicia sesión con Google para guardar en tu biblioteca.');
  const id = makeDocId('cr');
  const safeModel = clampString(input.model || 'gameta', 80);
  const payload = {
    ownerId: uid,
    kind: input.kind,
    model: safeModel.length >= 2 ? safeModel : 'gameta',
    title: clampString(input.title || 'Creación Gameta', 160) || 'Creación Gameta',
    prompt: clampString(input.prompt || 'Sin prompt', 4000) || 'Sin prompt',
    outputSummary: clampString(input.outputSummary || '', 8000),
    ...(input.aspectRatio ? { aspectRatio: clampString(input.aspectRatio, 20) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'creations', id), payload);
    return { id, ownerId: uid, ...input };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `creations/${id}`);
  }
}

export async function listCreations(): Promise<CreationRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'creations';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CreationRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCreation(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'creations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `creations/${id}`);
  }
}

export interface KeepNoteRecord {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  category: 'prompt' | 'meeting' | 'node' | 'research';
  pinned: boolean;
}

export async function saveKeepNote(
  input: Omit<KeepNoteRecord, 'id' | 'ownerId'>,
): Promise<KeepNoteRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicia sesión con Google para guardar notas.');
  const id = makeDocId('note');
  try {
    await setDoc(doc(db, 'keepNotes', id), {
      ownerId: uid,
      title: clampString(input.title || 'Nota rápida', 160) || 'Nota rápida',
      body: clampString(input.body || '-', 6000) || '-',
      category: input.category,
      pinned: Boolean(input.pinned),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ownerId: uid, ...input };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `keepNotes/${id}`);
  }
}

export async function listKeepNotes(): Promise<KeepNoteRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'keepNotes'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<KeepNoteRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'keepNotes');
  }
}

export async function updateKeepNote(
  id: string,
  patch: Partial<Pick<KeepNoteRecord, 'title' | 'body' | 'category' | 'pinned'>>,
): Promise<void> {
  try {
    const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) updatePayload.title = clampString(patch.title, 160);
    if (patch.body !== undefined) updatePayload.body = clampString(patch.body, 6000);
    if (patch.category !== undefined) updatePayload.category = patch.category;
    if (patch.pinned !== undefined) updatePayload.pinned = Boolean(patch.pinned);
    await updateDoc(doc(db, 'keepNotes', id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `keepNotes/${id}`);
  }
}

export async function deleteKeepNote(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'keepNotes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `keepNotes/${id}`);
  }
}

export async function saveNodeTelemetry(input: {
  nodeId: string;
  model: string;
  status: 'online' | 'busy' | 'error';
  latencyMs: number;
  summary: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = makeDocId('tel');
  try {
    const safeModel = clampString(input.model || 'gameta', 80);
    await setDoc(doc(db, 'nodeTelemetry', id), {
      ownerId: uid,
      nodeId: clampString(input.nodeId || 'node-hydrogen', 80) || 'node-hydrogen',
      model: safeModel.length >= 2 ? safeModel : 'gameta',
      status: input.status,
      latencyMs: Math.max(0, Math.min(600000, Math.round(input.latencyMs))),
      summary: clampString(input.summary || 'Telemetría POST /api', 500) || 'Telemetría POST /api',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `nodeTelemetry/${id}`);
  }
}
