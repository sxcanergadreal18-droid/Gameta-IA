import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('firestore.rules enforces default deny, verified email, key allowlists, and size limits', () => {
  const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /isValidId\(/);
  assert.match(rules, /isValidCreation\(/);
  assert.match(rules, /isValidKeepNote\(/);
  assert.match(rules, /isValidNodeTelemetry\(/);
  assert.match(rules, /resource\.data\.ownerId == request\.auth\.uid/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
});
