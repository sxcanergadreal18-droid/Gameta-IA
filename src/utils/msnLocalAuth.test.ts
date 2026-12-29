import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MSN_PROFILES_STORAGE_KEY,
  MSN_SESSION_STORAGE_KEY,
  StorageLike,
  authenticateOrConfirmLocalMsnProfile,
  createLocalMsnProfile,
  findLocalMsnProfile,
  getEmailInitials,
  getEmailProfileName,
  hashPasswordWithSalt,
  loadActiveMsnSession,
  loadLocalMsnProfiles,
  signInLocalMsnProfile,
  signOutLocalMsnSession,
  validateMsnEmail,
  validateMsnPassword,
} from './msnLocalAuth';

function createMemoryStorage(): StorageLike & { dump(): string } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => JSON.stringify(Array.from(map.entries())),
  };
}

test('validateMsnEmail strictly requires @msndigital.com suffix and valid local part', () => {
  assert.equal(validateMsnEmail('Usuario.Uno@msndigital.com').email, 'usuario.uno@msndigital.com');
  assert.equal(validateMsnEmail('persona@gmail.com').valid, false);
  assert.equal(validateMsnEmail('persona@msndigital.com.mx').valid, false);
  assert.equal(validateMsnEmail('@msndigital.com').valid, false);
  assert.equal(validateMsnEmail('con espacios@msndigital.com').valid, false);
});

test('validateMsnPassword enforces 8 character minimum and matching confirmation', () => {
  assert.equal(validateMsnPassword('1234567', '1234567', true).valid, false);
  assert.equal(validateMsnPassword('clave1234', 'otra12345', true).valid, false);
  assert.equal(validateMsnPassword('claveSegura99', 'claveSegura99', true).valid, true);
});

test('createLocalMsnProfile stores salted SHA-256 hash without plaintext password and prevents duplicates', async () => {
  const storage = createMemoryStorage();
  const secretPass = 'MiClaveSecreta2026!';

  const created = await createLocalMsnProfile(
    {
      email: 'Skaner.One@msndigital.com',
      password: secretPass,
      confirmPassword: secretPass,
    },
    storage,
  );

  assert.equal(created.ok, true);
  assert.equal(created.profile?.email, 'skaner.one@msndigital.com');
  assert.equal(created.session?.email, 'skaner.one@msndigital.com');
  assert.match(created.profile?.passwordHash || '', /^[0-9a-f]{64}$/);
  assert.ok((created.profile?.salt.length || 0) >= 32);

  // Never store plaintext password anywhere in storage
  assert.equal(storage.dump().includes(secretPass), false);

  // Verify exact SHA-256(salt + password) match
  const expectedHash = await hashPasswordWithSalt(created.profile!.salt, secretPass);
  assert.equal(created.profile?.passwordHash, expectedHash);

  // Duplicate email (different casing) must be rejected
  const duplicate = await createLocalMsnProfile(
    {
      email: 'SKANER.ONE@msndigital.com',
      password: 'OtraClaveValida123',
      confirmPassword: 'OtraClaveValida123',
    },
    storage,
  );
  assert.equal(duplicate.ok, false);

  // Multiple distinct local profiles are allowed in the same browser
  const second = await createLocalMsnProfile(
    {
      email: 'segundo.perfil@msndigital.com',
      password: 'SegundaClave2026!',
      confirmPassword: 'SegundaClave2026!',
    },
    storage,
  );
  assert.equal(second.ok, true);
  assert.equal(loadLocalMsnProfiles(storage).length, 2);
});

test('session persists until explicit sign out and signInLocalMsnProfile validates salt+hash', async () => {
  const storage = createMemoryStorage();

  await createLocalMsnProfile(
    {
      email: 'operador@msndigital.com',
      password: 'ClaveOperador123',
      confirmPassword: 'ClaveOperador123',
    },
    storage,
  );

  // Reload simulation still finds active session
  const restored = loadActiveMsnSession(storage);
  assert.equal(restored?.session.email, 'operador@msndigital.com');

  // Sign out clears session but keeps local profile stored
  signOutLocalMsnSession(storage);
  assert.equal(loadActiveMsnSession(storage), null);
  assert.equal(storage.getItem(MSN_SESSION_STORAGE_KEY), null);
  assert.ok(storage.getItem(MSN_PROFILES_STORAGE_KEY));

  // Missing profile fails cleanly
  const missing = await signInLocalMsnProfile(
    { email: 'noexiste@msndigital.com', password: 'ClaveOperador123' },
    storage,
  );
  assert.equal(missing.ok, false);

  // Wrong password fails cleanly
  const wrongPass = await signInLocalMsnProfile(
    { email: 'operador@msndigital.com', password: 'ClaveIncorrecta99' },
    storage,
  );
  assert.equal(wrongPass.ok, false);

  // Correct password succeeds and restores session
  const okLogin = await signInLocalMsnProfile(
    { email: 'operador@msndigital.com', password: 'ClaveOperador123' },
    storage,
  );
  assert.equal(okLogin.ok, true);
  assert.equal(loadActiveMsnSession(storage)?.profile.email, 'operador@msndigital.com');
});

test('getEmailInitials and getEmailProfileName derive name and initials from MSN email local part', () => {
  assert.equal(getEmailInitials('gadrael.solaris@msndigital.com'), 'GS');
  assert.equal(getEmailInitials('gameta@msndigital.com'), 'GA');
  assert.equal(getEmailInitials('x@msndigital.com'), 'X');
  assert.equal(getEmailProfileName('gadrael.solaris@msndigital.com'), 'gadrael.solaris');
  assert.equal(getEmailProfileName('Usuario.Uno@msndigital.com'), 'usuario.uno');
});

test('authenticateOrConfirmLocalMsnProfile requires confirmation only on first use in browser', async () => {
  const storage = createMemoryStorage();
  const firstEmail = 'acceso.unico@msndigital.com';

  // First time without matching confirmation must fail
  const mismatch = await authenticateOrConfirmLocalMsnProfile(
    { email: firstEmail, password: 'ClavePrimera123', confirmPassword: 'OtraClave123' },
    storage,
  );
  assert.equal(mismatch.ok, false);
  assert.equal(findLocalMsnProfile(firstEmail, storage), null);

  // First time with valid confirmation stores local salt+hash and opens session
  const firstOk = await authenticateOrConfirmLocalMsnProfile(
    { email: firstEmail, password: 'ClavePrimera123', confirmPassword: 'ClavePrimera123' },
    storage,
  );
  assert.equal(firstOk.ok, true);
  assert.equal(firstOk.isFirstTimeSetup, true);
  assert.ok(findLocalMsnProfile(firstEmail, storage));

  // Sign out and sign back in without confirmation field
  signOutLocalMsnSession(storage);
  assert.equal(loadActiveMsnSession(storage), null);

  const returningOk = await authenticateOrConfirmLocalMsnProfile(
    { email: firstEmail, password: 'ClavePrimera123' },
    storage,
  );
  assert.equal(returningOk.ok, true);
  assert.equal(returningOk.isFirstTimeSetup, false);
  assert.equal(loadActiveMsnSession(storage)?.profile.email, firstEmail);
});
