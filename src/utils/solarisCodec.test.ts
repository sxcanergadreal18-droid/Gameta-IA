import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DECODE_CODE_MAP,
  ENCODE_CHAR_MAP,
  SOLARIS_DICTIONARY,
  SOLARIS_INTERNAL_DOORS,
  SOLARIS_VAULT_RULES,
  decodeSolarisCodes,
  encodeSolarisText,
  validateSolarisCodeBlock,
} from './solarisCodec';

test('exact dictionary matches all 27 symbol mappings plus period enter/salto', () => {
  const expected: Record<string, string> = {
    a: '1',
    b: '10',
    c: '100',
    d: '1000',
    e: '10000',
    f: '11',
    g: '110',
    h: '1100',
    i: '11000',
    j: '110000',
    k: '111',
    l: '1110',
    m: '11100',
    n: '111000',
    o: '1110000',
    p: '1111',
    q: '11110',
    r: '111100',
    s: '1111000',
    t: '11110000',
    u: '0',
    v: '01',
    w: '011',
    z: '0111',
    y: '9',
    ñ: '111000x',
    ll: '1110x',
  };

  assert.deepEqual(ENCODE_CHAR_MAP, expected);
  assert.equal(Object.keys(DECODE_CODE_MAP).length, Object.keys(expected).length);
  assert.equal(SOLARIS_DICTIONARY.length, 28);
  assert.equal(SOLARIS_DICTIONARY.find((e) => e.symbol === '.')?.code, 'enter / salto');
});

test('every dictionary code satisfies max 4 consecutive ones and max 4 consecutive zeros', () => {
  for (const [symbol, code] of Object.entries(ENCODE_CHAR_MAP)) {
    const check = validateSolarisCodeBlock(code);
    assert.equal(check.valid, true, `Code for "${symbol}" (${code}) must be valid`);
    assert.equal(check.breaksFourStreakRule, false);
    assert.ok(check.maxConsecutiveOnes <= 4, `${symbol} exceeds 4 ones`);
    assert.ok(check.maxConsecutiveZeros <= 4, `${symbol} exceeds 4 zeros`);
  }
});

test('validation warns when a block exceeds 4 consecutive ones or 4 consecutive zeros', () => {
  const fiveOnes = validateSolarisCodeBlock('11111');
  assert.equal(fiveOnes.valid, false);
  assert.equal(fiveOnes.breaksFourStreakRule, true);
  assert.equal(fiveOnes.maxConsecutiveOnes, 5);

  const fiveZeros = validateSolarisCodeBlock('00000');
  assert.equal(fiveZeros.valid, false);
  assert.equal(fiveZeros.breaksFourStreakRule, true);
  assert.equal(fiveZeros.maxConsecutiveZeros, 5);

  const tCode = validateSolarisCodeBlock('11110000');
  assert.equal(tCode.valid, true);
  assert.equal(tCode.decodedSymbol, 't');
});

test('encoder handles modifiers ñ, ll, spaces and period as enter/line break with clean round-trip', () => {
  const source = 'hola ñandu.lluvia solaris';
  const encoded = encodeSolarisText(source);
  assert.equal(
    encoded.encoded,
    [
      '1100 1110000 1110 1 / 111000x 1 111000 1000 0',
      '1110x 0 01 11000 1 / 1111000 1110000 1110 1 111100 11000 1111000',
    ].join('\n'),
  );
  assert.equal(encoded.lineCount, 2);

  const decoded = decodeSolarisCodes(encoded.encoded);
  assert.equal(decoded.hasErrors, false);
  assert.equal(decoded.decoded, 'hola ñandu\nlluvia solaris');
});

test('decoder treats period as enter/line break and reports 4-streak violations cleanly', () => {
  const decoded = decodeSolarisCodes('1 10.11111 00000 9');
  assert.equal(decoded.hasErrors, true);
  assert.equal(decoded.ruleViolations.length, 2);
  assert.equal(decoded.decoded, 'ab\n[!11111][!00000]y');
});

test('vault rules and internal doors match required readonly rules and all 6 verified URLs', () => {
  assert.equal(SOLARIS_VAULT_RULES.length, 5);
  assert.equal(SOLARIS_INTERNAL_DOORS.length, 6);

  const byId = Object.fromEntries(SOLARIS_INTERNAL_DOORS.map((d) => [d.id, d]));
  assert.equal(byId.cubo.url, 'https://cubo-hexadecimal-matrix.ai.studio');
  assert.equal(byId.cubo.statusLabel, 'Enlace disponible');
  assert.equal(byId.msn.url, 'https://msn-digital.ai.studio');
  assert.equal(byId.msn.statusLabel, 'Enlace disponible');
  assert.equal(byId.sistemobile.url, 'https://sistemobile.ai.studio');
  assert.equal(byId.sistemobile.statusLabel, 'Enlace disponible');
  assert.equal(byId.wesxapp.url, 'https://wesxapp-ldtel.ai.studio');
  assert.equal(byId.wesxapp.statusLabel, 'Enlace disponible');
  assert.equal(byId.geogps.url, 'https://geogps-xcaner.ai.studio');
  assert.equal(byId.geogps.statusLabel, 'Enlace disponible');
  assert.equal(byId.portal.url, 'https://sxcaner-web-9486.ai.studio');
  assert.equal(byId.portal.statusLabel, 'Enlace disponible');
});
