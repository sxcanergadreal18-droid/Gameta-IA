import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampString,
  cosineSimilarity,
  extractPromptFromGenerateContentBody,
  parseGametaModelAction,
  rankBySimilarity,
  validateEcosystemBridgeUrl,
  validateNodeMonitorPayload,
} from './gametaMath';

test('cosineSimilarity computes exact similarity for identical, orthogonal, and opposite vectors', () => {
  assert.equal(Math.round(cosineSimilarity([1, 2, 3], [1, 2, 3]) * 1000) / 1000, 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(Math.round(cosineSimilarity([1, 0], [-1, 0]) * 1000) / 1000, -1);
  assert.equal(cosineSimilarity([], [1, 2]), 0);
});

test('rankBySimilarity orders items by descending cosine similarity', () => {
  const query = [1, 0, 0];
  const ranked = rankBySimilarity(query, [
    { item: { id: 'low' }, embedding: [0, 1, 0] },
    { item: { id: 'high' }, embedding: [0.95, 0.05, 0] },
    { item: { id: 'mid' }, embedding: [0.5, 0.5, 0] },
  ]);
  assert.deepEqual(
    ranked.map((r) => r.item.id),
    ['high', 'mid', 'low'],
  );
  assert.ok(ranked[0].score > ranked[1].score);
});

test('validateNodeMonitorPayload accepts valid sync/ping/dispatch/bridge payloads and rejects invalid ones', () => {
  assert.deepEqual(validateNodeMonitorPayload(undefined), {
    valid: true,
    value: { action: 'sync' },
  });
  assert.deepEqual(validateNodeMonitorPayload({ action: 'ping', nodeId: 'node-hydrogen' }), {
    valid: true,
    value: { action: 'ping', nodeId: 'node-hydrogen', prompt: undefined },
  });
  assert.equal(validateNodeMonitorPayload({ action: 'bridge', bridgeTarget: 'sistemobile' }).valid, true);
  assert.equal(validateNodeMonitorPayload({ action: 'drop_table' }).valid, false);
  assert.equal(validateNodeMonitorPayload({ action: 'ping', nodeId: '../bad' }).valid, false);
  assert.equal(validateNodeMonitorPayload({ action: 'dispatch', prompt: '   ' }).valid, false);
});

test('validateEcosystemBridgeUrl strictly allows verified ecosystem and Solaris door URLs only', () => {
  assert.equal(validateEcosystemBridgeUrl('https://sistemobile.ai.studio/'), true);
  assert.equal(validateEcosystemBridgeUrl('https://msn-digital.ai.studio'), true);
  assert.equal(validateEcosystemBridgeUrl('https://cubo-hexadecimal-matrix.ai.studio'), true);
  assert.equal(validateEcosystemBridgeUrl('https://wesxapp-ldtel.ai.studio'), true);
  assert.equal(validateEcosystemBridgeUrl('https://geogps-xcaner.ai.studio'), true);
  assert.equal(validateEcosystemBridgeUrl('https://sxcaner-web-9486.ai.studio'), true);
  assert.equal(
    validateEcosystemBridgeUrl(
      'https://aistudio.google.com/apps/b5d9c80d-9e16-402d-8f60-6fa7a23c99ae?showPreview=true&showAssistant=true',
    ),
    true,
  );
  assert.equal(validateEcosystemBridgeUrl('javascript:alert(1)'), false);
  assert.equal(validateEcosystemBridgeUrl('https://evil.example.com/'), false);
  assert.equal(validateEcosystemBridgeUrl('https://cubo-hexadecimal-matrix.ai.studio.evil.com/'), false);
});

test('clampString trims and bounds string lengths', () => {
  assert.equal(clampString('  hola gameta  ', 4), 'hola');
  assert.equal(clampString('gameta', 20), 'gameta');
});

test('parseGametaModelAction resolves gameta-neon-matrix-latest:generateContent and rejects invalid actions', () => {
  const ok = parseGametaModelAction('gameta-neon-matrix-latest:generateContent');
  assert.equal(ok.valid, true);
  assert.equal(ok.modelId, 'gameta-neon-matrix-latest');
  assert.equal(ok.spec?.underlyingGeminiModel, 'gemini-4-hydrogen');

  assert.equal(parseGametaModelAction('gameta-neon-matrix-latest:streamGenerateContent').valid, false);
  assert.equal(parseGametaModelAction('unknown-model:generateContent').valid, false);
});

test('extractPromptFromGenerateContentBody parses Gemini-style contents payloads and rejects empty ones', () => {
  const ok = extractPromptFromGenerateContentBody({
    contents: [{ parts: [{ text: 'Explain how AI works in a few words' }] }],
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.prompt, 'Explain how AI works in a few words');

  assert.equal(extractPromptFromGenerateContentBody({ contents: [] }).valid, false);
  assert.equal(extractPromptFromGenerateContentBody({ contents: [{ parts: [{ text: '   ' }] }] }).valid, false);
});

