export interface SolarisDictionaryEntry {
  symbol: string;
  label: string;
  code: string;
  group: 'Serie 1' | 'Serie 11' | 'Serie 111' | 'Serie 1111' | 'Serie 0 y 9' | 'Modificador x' | 'Control';
  note?: string;
}

export const SOLARIS_IDENTITY = {
  brand: 'GAMETA / Solaris 1.618 · 77 bits',
  coreName: 'Cubo Hexadecimal Matrix',
  goldenRatio: '1.618',
  bitWidth: 77,
} as const;

export const SOLARIS_VAULT_RULES: readonly string[] = [
  'La bóveda guarda identidad y reglas.',
  'No se guardan contraseñas, llaves ni tokens en la app.',
  'Los datos personales no se integran.',
  'El acceso es solo del propietario.',
  'Los secretos viven en Secrets del servidor.',
] as const;

export interface SolarisDoor {
  id: 'cubo' | 'msn' | 'sistemobile' | 'wesxapp' | 'geogps' | 'portal';
  name: string;
  description: string;
  url: string | null;
  statusLabel: string;
}

export const SOLARIS_INTERNAL_DOORS: readonly SolarisDoor[] = [
  {
    id: 'cubo',
    name: 'Cubo',
    description: 'Núcleo Hexadecimal Matrix de Solaris 1.618 · 77 bits.',
    url: 'https://cubo-hexadecimal-matrix.ai.studio',
    statusLabel: 'Enlace disponible',
  },
  {
    id: 'msn',
    name: 'MSN',
    description: 'Canal y portal MSN Digital del ecosistema.',
    url: 'https://msn-digital.ai.studio',
    statusLabel: 'Enlace disponible',
  },
  {
    id: 'sistemobile',
    name: 'Sistemobile',
    description: 'Puerta principal Sistemobile del ecosistema.',
    url: 'https://sistemobile.ai.studio',
    statusLabel: 'Enlace disponible',
  },
  {
    id: 'wesxapp',
    name: 'Wesxapp',
    description: 'Módulo interno Wesxapp dentro de la red Solaris.',
    url: 'https://wesxapp-ldtel.ai.studio',
    statusLabel: 'Enlace disponible',
  },
  {
    id: 'geogps',
    name: 'GeoGPS',
    description: 'Módulo interno GeoGPS dentro de la red Solaris.',
    url: 'https://geogps-xcaner.ai.studio',
    statusLabel: 'Enlace disponible',
  },
  {
    id: 'portal',
    name: 'Portal',
    description: 'Puerta Portal del ecosistema Solaris.',
    url: 'https://sxcaner-web-9486.ai.studio',
    statusLabel: 'Enlace disponible',
  },
] as const;

export const SOLARIS_DICTIONARY: readonly SolarisDictionaryEntry[] = [
  { symbol: 'a', label: 'a', code: '1', group: 'Serie 1' },
  { symbol: 'b', label: 'b', code: '10', group: 'Serie 1' },
  { symbol: 'c', label: 'c', code: '100', group: 'Serie 1' },
  { symbol: 'd', label: 'd', code: '1000', group: 'Serie 1' },
  { symbol: 'e', label: 'e', code: '10000', group: 'Serie 1' },

  { symbol: 'f', label: 'f', code: '11', group: 'Serie 11' },
  { symbol: 'g', label: 'g', code: '110', group: 'Serie 11' },
  { symbol: 'h', label: 'h', code: '1100', group: 'Serie 11' },
  { symbol: 'i', label: 'i', code: '11000', group: 'Serie 11' },
  { symbol: 'j', label: 'j', code: '110000', group: 'Serie 11' },

  { symbol: 'k', label: 'k', code: '111', group: 'Serie 111' },
  { symbol: 'l', label: 'l', code: '1110', group: 'Serie 111' },
  { symbol: 'm', label: 'm', code: '11100', group: 'Serie 111' },
  { symbol: 'n', label: 'n', code: '111000', group: 'Serie 111' },
  { symbol: 'o', label: 'o', code: '1110000', group: 'Serie 111' },

  { symbol: 'p', label: 'p', code: '1111', group: 'Serie 1111' },
  { symbol: 'q', label: 'q', code: '11110', group: 'Serie 1111' },
  { symbol: 'r', label: 'r', code: '111100', group: 'Serie 1111' },
  { symbol: 's', label: 's', code: '1111000', group: 'Serie 1111' },
  { symbol: 't', label: 't', code: '11110000', group: 'Serie 1111' },

  { symbol: 'u', label: 'u', code: '0', group: 'Serie 0 y 9' },
  { symbol: 'v', label: 'v', code: '01', group: 'Serie 0 y 9' },
  { symbol: 'w', label: 'w', code: '011', group: 'Serie 0 y 9' },
  { symbol: 'z', label: 'z', code: '0111', group: 'Serie 0 y 9' },
  { symbol: 'y', label: 'y', code: '9', group: 'Serie 0 y 9' },

  {
    symbol: 'ñ',
    label: 'ñ',
    code: '111000x',
    group: 'Modificador x',
    note: 'n + modificador x',
  },
  {
    symbol: 'll',
    label: 'll',
    code: '1110x',
    group: 'Modificador x',
    note: 'l + modificador x',
  },
  {
    symbol: '.',
    label: '. (punto)',
    code: 'enter / salto',
    group: 'Control',
    note: 'Salto de línea',
  },
] as const;

export const ENCODE_CHAR_MAP: Record<string, string> = {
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

export const DECODE_CODE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(ENCODE_CHAR_MAP).map(([char, code]) => [code, char]),
);

export interface CodeBlockValidation {
  block: string;
  valid: boolean;
  breaksFourStreakRule: boolean;
  maxConsecutiveOnes: number;
  maxConsecutiveZeros: number;
  decodedSymbol: string | null;
  reason?: string;
}

function maxStreak(input: string, target: '1' | '0'): number {
  let max = 0;
  let current = 0;
  for (const ch of input) {
    if (ch === target) {
      current += 1;
      if (current > max) max = current;
    } else {
      current = 0;
    }
  }
  return max;
}

export function validateSolarisCodeBlock(rawBlock: string): CodeBlockValidation {
  const block = rawBlock.trim().toLowerCase();
  const maxConsecutiveOnes = maxStreak(block, '1');
  const maxConsecutiveZeros = maxStreak(block, '0');
  const overOnes = maxConsecutiveOnes > 4;
  const overZeros = maxConsecutiveZeros > 4;
  const breaksFourStreakRule = overOnes || overZeros;

  if (breaksFourStreakRule) {
    const parts: string[] = [];
    if (overOnes) {
      parts.push(`${maxConsecutiveOnes} unos seguidos (máximo 4)`);
    }
    if (overZeros) {
      parts.push(`${maxConsecutiveZeros} ceros seguidos (máximo 4)`);
    }
    return {
      block,
      valid: false,
      breaksFourStreakRule: true,
      maxConsecutiveOnes,
      maxConsecutiveZeros,
      decodedSymbol: null,
      reason: `Bloque "${block}" rompe la regla de 4 unos/4 ceros: ${parts.join(' y ')}.`,
    };
  }

  const decodedSymbol = DECODE_CODE_MAP[block] ?? null;
  if (!decodedSymbol) {
    return {
      block,
      valid: false,
      breaksFourStreakRule: false,
      maxConsecutiveOnes,
      maxConsecutiveZeros,
      decodedSymbol: null,
      reason: `Bloque "${block}" no corresponde a ningún código del diccionario Solaris.`,
    };
  }

  return {
    block,
    valid: true,
    breaksFourStreakRule: false,
    maxConsecutiveOnes,
    maxConsecutiveZeros,
    decodedSymbol,
  };
}

export interface SolarisEncodeResult {
  encoded: string;
  lineCount: number;
  blockCount: number;
  unmappedCharacters: string[];
  ruleViolations: CodeBlockValidation[];
}

export function encodeSolarisText(input: string): SolarisEncodeResult {
  const normalized = input.replace(/\r\n/g, '\n').toLowerCase();
  const lines: string[] = [];
  let currentTokens: string[] = [];
  const unmappedSet = new Set<string>();
  let blockCount = 0;

  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];

    if (ch === '.' || ch === '\n') {
      lines.push(currentTokens.join(' '));
      currentTokens = [];
      i += 1;
      continue;
    }

    if (ch === ' ' || ch === '\t') {
      if (currentTokens.length > 0 && currentTokens[currentTokens.length - 1] !== '/') {
        currentTokens.push('/');
      }
      i += 1;
      continue;
    }

    if (normalized.slice(i, i + 2) === 'll') {
      currentTokens.push(ENCODE_CHAR_MAP.ll);
      blockCount += 1;
      i += 2;
      continue;
    }

    const mapped = ENCODE_CHAR_MAP[ch];
    if (mapped) {
      currentTokens.push(mapped);
      blockCount += 1;
    } else {
      unmappedSet.add(ch);
    }
    i += 1;
  }

  lines.push(currentTokens.join(' ').replace(/\s+\/$/, '').replace(/^\/\s+/, ''));

  const cleanedLines = lines.map((line) =>
    line
      .replace(/^(?:\/\s*)+/, '')
      .replace(/(?:\s*\/)+$/, '')
      .trim(),
  );

  return {
    encoded: cleanedLines.join('\n'),
    lineCount: cleanedLines.length,
    blockCount,
    unmappedCharacters: Array.from(unmappedSet),
    ruleViolations: [],
  };
}

export interface SolarisDecodeResult {
  decoded: string;
  blockCount: number;
  ruleViolations: CodeBlockValidation[];
  unknownBlocks: CodeBlockValidation[];
  hasErrors: boolean;
}

export function decodeSolarisCodes(input: string): SolarisDecodeResult {
  const normalized = input.replace(/\r\n/g, '\n').replace(/\./g, '\n');
  const rawLines = normalized.split('\n');
  const decodedLines: string[] = [];
  const ruleViolations: CodeBlockValidation[] = [];
  const unknownBlocks: CodeBlockValidation[] = [];
  let blockCount = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      decodedLines.push('');
      continue;
    }

    const tokens = trimmed
      .replace(/\//g, ' / ')
      .split(/\s+/)
      .filter(Boolean);

    let lineText = '';
    for (const token of tokens) {
      if (token === '/') {
        if (!lineText.endsWith(' ') && lineText.length > 0) {
          lineText += ' ';
        }
        continue;
      }

      blockCount += 1;
      const check = validateSolarisCodeBlock(token);
      if (check.valid && check.decodedSymbol) {
        lineText += check.decodedSymbol;
      } else if (check.breaksFourStreakRule) {
        ruleViolations.push(check);
        lineText += `[!${token}]`;
      } else {
        unknownBlocks.push(check);
        lineText += `[?${token}]`;
      }
    }

    decodedLines.push(lineText.trimEnd());
  }

  return {
    decoded: decodedLines.join('\n'),
    blockCount,
    ruleViolations,
    unknownBlocks,
    hasErrors: ruleViolations.length > 0 || unknownBlocks.length > 0,
  };
}
