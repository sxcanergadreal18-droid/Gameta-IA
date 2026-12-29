import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_SCENARIOS,
  pickScenarioForPrompt,
  pickScenarioForTab,
  validateEmailNotificationPayload,
  validateVisionPayload,
} from './superAgent';

test('AVATAR_SCENARIOS exposes all 4 distinct uploaded video clips', () => {
  const urls = Object.values(AVATAR_SCENARIOS).map((s) => s.videoUrl);
  assert.equal(urls.length, 4);
  assert.equal(new Set(urls).size, 4);
  for (const url of urls) {
    assert.ok(url.startsWith('/assets/aistudio/'));
    assert.ok(url.endsWith('.mp4'));
  }
});

test('pickScenarioForTab and pickScenarioForPrompt switch scenarios accurately', () => {
  assert.equal(pickScenarioForTab('voice'), 'dj');
  assert.equal(pickScenarioForTab('media'), 'dj');
  assert.equal(pickScenarioForTab('studio'), 'rap');
  assert.equal(pickScenarioForTab('nodes'), 'vault');
  assert.equal(pickScenarioForTab('laptop'), 'repair');

  assert.equal(pickScenarioForPrompt('Tírale una rima de rap al sistema'), 'rap');
  assert.equal(pickScenarioForPrompt('Pon un beat como DJ para programar'), 'dj');
  assert.equal(pickScenarioForPrompt('Revisa el puente con MSN Digital y correo'), 'vault');
  assert.equal(pickScenarioForPrompt('Ayúdame a reparar este bug en Linux'), 'repair');
});

test('validateVisionPayload validates mime, base64, and source allowlist', () => {
  const ok = validateVisionPayload({
    imageBase64: 'YWJjZA==',
    mimeType: 'image/png',
    source: 'screen',
    question: '¿Qué error ves en pantalla?',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.value?.mimeType, 'image/png');
  assert.equal(ok.value?.source, 'screen');

  assert.equal(validateVisionPayload({ imageBase64: '' }).valid, false);
  assert.equal(validateVisionPayload({ imageBase64: 'bad!chars' }).valid, false);
  const sanitized = validateVisionPayload({
    imageBase64: 'YWJjZA==',
    mimeType: 'text/html',
    source: 'unknown',
  });
  assert.equal(sanitized.valid, true);
  assert.equal(sanitized.value?.mimeType, 'image/jpeg');
  assert.equal(sanitized.value?.source, 'screen');
});

test('validateEmailNotificationPayload enforces source, sender, and subject', () => {
  const ok = validateEmailNotificationPayload({
    source: 'msn-digital',
    sender: 'sistema@msndigital.com',
    subject: 'Nuevo mensaje en bandeja',
    snippet: 'Tienes un mensaje nuevo pendiente.',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.value?.source, 'msn-digital');

  assert.equal(
    validateEmailNotificationPayload({ source: 'otro', sender: 'a@b.com', subject: 'x' }).valid,
    false,
  );
  assert.equal(
    validateEmailNotificationPayload({ source: 'gmail', sender: '', subject: 'Hola' }).valid,
    false,
  );
});
