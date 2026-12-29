export const MSN_DIGITAL_DOMAIN = '@msndigital.com';
export const MSN_DIGITAL_SIGNUP_URL = 'https://msn-digital.ai.studio';
export const MSN_LOCAL_HONEST_NOTICE =
  'Perfil de MSN, acceso confirmado y guardado en este navegador, sin servidor todavía.';

export const MSN_PROFILES_STORAGE_KEY = 'gameta_msn_local_profiles_v1';
export const MSN_SESSION_STORAGE_KEY = 'gameta_msn_active_session_v1';
export const MSN_MIN_PASSWORD_LENGTH = 8;

export interface MsnLocalProfile {
  email: string;
  createdAt: string;
  salt: string;
  passwordHash: string;
}

export interface MsnLocalSession {
  email: string;
  signedInAt: string;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

export function normalizeMsnEmail(rawEmail: string): string {
  return (rawEmail || '').trim().toLowerCase();
}

export function validateMsnEmail(rawEmail: string): {
  valid: boolean;
  email?: string;
  error?: string;
} {
  const email = normalizeMsnEmail(rawEmail);
  if (!email) {
    return { valid: false, error: 'Ingresa tu correo @msndigital.com.' };
  }
  if (/\s/.test(email)) {
    return { valid: false, error: 'El correo no debe contener espacios.' };
  }
  if (!email.endsWith(MSN_DIGITAL_DOMAIN)) {
    return {
      valid: false,
      error: 'El correo debe terminar exactamente en @msndigital.com.',
    };
  }
  const localPart = email.slice(0, email.length - MSN_DIGITAL_DOMAIN.length);
  if (!localPart || !/^[a-z0-9._+-]+$/.test(localPart)) {
    return {
      valid: false,
      error: 'Ingresa un nombre de usuario válido antes de @msndigital.com.',
    };
  }
  return { valid: true, email };
}

export function validateMsnPassword(
  password: string,
  confirmPassword?: string,
  requireConfirmation = false,
): { valid: boolean; error?: string } {
  if (!password || password.length < MSN_MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `La contraseña debe tener al menos ${MSN_MIN_PASSWORD_LENGTH} caracteres.`,
    };
  }
  if (requireConfirmation && password !== (confirmPassword ?? '')) {
    return {
      valid: false,
      error: 'La contraseña y su verificación no coinciden.',
    };
  }
  return { valid: true };
}

export function getEmailProfileName(email: string): string {
  const normalized = normalizeMsnEmail(email);
  const localPart = normalized.split('@')[0]?.trim() || '';
  return localPart || 'perfil';
}

export function getEmailInitials(email: string): string {
  const normalized = normalizeMsnEmail(email);
  const localPart = normalized.split('@')[0] || '';
  const segments = localPart.split(/[._-]+/).filter(Boolean);
  if (segments.length >= 2) {
    return `${segments[0][0]}${segments[1][0]}`.toUpperCase();
  }
  const clean = localPart.replace(/[^a-z0-9]/gi, '');
  if (clean.length >= 2) {
    return clean.slice(0, 2).toUpperCase();
  }
  if (clean.length === 1) {
    return clean.toUpperCase();
  }
  return 'MS';
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSaltHex(byteLength = 16): string {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.getRandomValues) {
    throw new Error('WebCrypto no está disponible en este navegador.');
  }
  const buffer = new Uint8Array(byteLength);
  cryptoObj.getRandomValues(buffer);
  return bytesToHex(buffer);
}

export async function hashPasswordWithSalt(salt: string, password: string): Promise<string> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('WebCrypto SHA-256 no está disponible en este navegador.');
  }
  const payload = new TextEncoder().encode(`${salt}${password}`);
  const digest = await cryptoObj.subtle.digest('SHA-256', payload);
  return bytesToHex(new Uint8Array(digest));
}

function isValidProfileRecord(value: unknown): value is MsnLocalProfile {
  if (!value || typeof value !== 'object') return false;
  const raw = value as Record<string, unknown>;
  return (
    typeof raw.email === 'string' &&
    validateMsnEmail(raw.email).valid &&
    typeof raw.createdAt === 'string' &&
    raw.createdAt.length > 0 &&
    typeof raw.salt === 'string' &&
    raw.salt.length >= 16 &&
    typeof raw.passwordHash === 'string' &&
    /^[0-9a-f]{64}$/i.test(raw.passwordHash)
  );
}

export function loadLocalMsnProfiles(storage: StorageLike | null = getDefaultStorage()): MsnLocalProfile[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(MSN_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidProfileRecord);
  } catch {
    return [];
  }
}

function saveLocalMsnProfiles(
  profiles: MsnLocalProfile[],
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) {
    throw new Error('localStorage no está disponible en este navegador.');
  }
  storage.setItem(MSN_PROFILES_STORAGE_KEY, JSON.stringify(profiles));
}

export function loadActiveMsnSession(
  storage: StorageLike | null = getDefaultStorage(),
): { session: MsnLocalSession; profile: MsnLocalProfile } | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(MSN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MsnLocalSession>;
    if (typeof parsed?.email !== 'string' || typeof parsed?.signedInAt !== 'string') {
      return null;
    }
    const email = normalizeMsnEmail(parsed.email);
    const profiles = loadLocalMsnProfiles(storage);
    const profile = profiles.find((p) => normalizeMsnEmail(p.email) === email);
    if (!profile) {
      storage.removeItem(MSN_SESSION_STORAGE_KEY);
      return null;
    }
    return {
      session: { email: profile.email, signedInAt: parsed.signedInAt },
      profile,
    };
  } catch {
    return null;
  }
}

function saveActiveMsnSession(
  email: string,
  storage: StorageLike | null = getDefaultStorage(),
): MsnLocalSession {
  if (!storage) {
    throw new Error('localStorage no está disponible en este navegador.');
  }
  const session: MsnLocalSession = {
    email,
    signedInAt: new Date().toISOString(),
  };
  storage.setItem(MSN_SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function signOutLocalMsnSession(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  storage.removeItem(MSN_SESSION_STORAGE_KEY);
}

export async function createLocalMsnProfile(
  params: {
    email: string;
    password: string;
    confirmPassword: string;
  },
  storage: StorageLike | null = getDefaultStorage(),
): Promise<{
  ok: boolean;
  profile?: MsnLocalProfile;
  session?: MsnLocalSession;
  error?: string;
}> {
  const emailCheck = validateMsnEmail(params.email);
  if (!emailCheck.valid || !emailCheck.email) {
    return { ok: false, error: emailCheck.error };
  }

  const passwordCheck = validateMsnPassword(params.password, params.confirmPassword, true);
  if (!passwordCheck.valid) {
    return { ok: false, error: passwordCheck.error };
  }

  const existing = loadLocalMsnProfiles(storage);
  if (existing.some((p) => normalizeMsnEmail(p.email) === emailCheck.email)) {
    return {
      ok: false,
      error:
        'Ya existe un perfil local con ese correo @msndigital.com en este navegador. Usa Iniciar sesión.',
    };
  }

  const salt = generateSaltHex(16);
  const passwordHash = await hashPasswordWithSalt(salt, params.password);
  const profile: MsnLocalProfile = {
    email: emailCheck.email,
    createdAt: new Date().toISOString(),
    salt,
    passwordHash,
  };

  saveLocalMsnProfiles([...existing, profile], storage);
  const session = saveActiveMsnSession(profile.email, storage);

  return { ok: true, profile, session };
}

export async function signInLocalMsnProfile(
  params: {
    email: string;
    password: string;
  },
  storage: StorageLike | null = getDefaultStorage(),
): Promise<{
  ok: boolean;
  profile?: MsnLocalProfile;
  session?: MsnLocalSession;
  error?: string;
}> {
  const emailCheck = validateMsnEmail(params.email);
  if (!emailCheck.valid || !emailCheck.email) {
    return { ok: false, error: emailCheck.error };
  }

  if (!params.password) {
    return { ok: false, error: 'Ingresa tu contraseña.' };
  }

  const existing = loadLocalMsnProfiles(storage);
  const profile = existing.find((p) => normalizeMsnEmail(p.email) === emailCheck.email);
  if (!profile) {
    return {
      ok: false,
      error:
        'No existe un perfil local guardado para ese correo en este navegador. Crea un perfil primero.',
    };
  }

  const candidateHash = await hashPasswordWithSalt(profile.salt, params.password);
  if (candidateHash !== profile.passwordHash) {
    return {
      ok: false,
      error: 'La contraseña no coincide con el perfil guardado en este navegador.',
    };
  }

  const session = saveActiveMsnSession(profile.email, storage);
  return { ok: true, profile, session };
}

export function findLocalMsnProfile(
  rawEmail: string,
  storage: StorageLike | null = getDefaultStorage(),
): MsnLocalProfile | null {
  const email = normalizeMsnEmail(rawEmail);
  if (!email) return null;
  return loadLocalMsnProfiles(storage).find((p) => normalizeMsnEmail(p.email) === email) ?? null;
}

export async function authenticateOrConfirmLocalMsnProfile(
  params: {
    email: string;
    password: string;
    confirmPassword?: string;
  },
  storage: StorageLike | null = getDefaultStorage(),
): Promise<{
  ok: boolean;
  isFirstTimeSetup?: boolean;
  profile?: MsnLocalProfile;
  session?: MsnLocalSession;
  error?: string;
}> {
  const emailCheck = validateMsnEmail(params.email);
  if (!emailCheck.valid || !emailCheck.email) {
    return { ok: false, error: emailCheck.error };
  }

  const existingProfile = findLocalMsnProfile(emailCheck.email, storage);
  if (existingProfile) {
    const signInRes = await signInLocalMsnProfile(
      { email: emailCheck.email, password: params.password },
      storage,
    );
    return { ...signInRes, isFirstTimeSetup: false };
  }

  const createdRes = await createLocalMsnProfile(
    {
      email: emailCheck.email,
      password: params.password,
      confirmPassword: params.confirmPassword ?? '',
    },
    storage,
  );
  return { ...createdRes, isFirstTimeSetup: true };
}
