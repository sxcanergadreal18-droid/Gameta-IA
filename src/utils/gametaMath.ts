export type NodeStatus = 'online' | 'busy' | 'error';

export interface NodeRegistryEntry {
  id: string;
  label: string;
  model: string;
  capability: string;
  status: NodeStatus;
  latencyMs: number;
  requestsCount: number;
  lastError: string | null;
  lastUpdated: string;
}

export interface NodeMonitorRequest {
  action: 'sync' | 'ping' | 'dispatch' | 'bridge';
  nodeId?: string;
  prompt?: string;
  bridgeTarget?: string;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

export function rankBySimilarity<T>(
  queryEmbedding: number[],
  items: Array<{ item: T; embedding: number[] }>,
  topK = 10,
): Array<{ item: T; score: number }> {
  return items
    .map(({ item, embedding }) => ({
      item,
      score: cosineSimilarity(queryEmbedding, embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, topK));
}

export function validateNodeMonitorPayload(body: unknown): {
  valid: boolean;
  value?: NodeMonitorRequest;
  error?: string;
} {
  if (body == null || typeof body !== 'object') {
    return { valid: true, value: { action: 'sync' } };
  }
  const raw = body as Record<string, unknown>;
  const action = raw.action ?? 'sync';
  if (action !== 'sync' && action !== 'ping' && action !== 'dispatch' && action !== 'bridge') {
    return { valid: false, error: 'Acción inválida en monitor de nodos. Usa sync, ping, dispatch o bridge.' };
  }
  const nodeId = typeof raw.nodeId === 'string' ? raw.nodeId.trim() : undefined;
  if (nodeId !== undefined && !/^[a-zA-Z0-9_-]{1,80}$/.test(nodeId)) {
    return { valid: false, error: 'Identificador de nodo inválido.' };
  }
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim().slice(0, 2000) : undefined;
  if (action === 'dispatch' && (!prompt || prompt.length === 0)) {
    return { valid: false, error: 'Se requiere un prompt válido para ejecutar un nodo.' };
  }
  const bridgeTarget =
    typeof raw.bridgeTarget === 'string' ? raw.bridgeTarget.trim().slice(0, 120) : undefined;
  return {
    valid: true,
    value: { action, nodeId, prompt, ...(bridgeTarget ? { bridgeTarget } : {}) },
  };
}

const ALLOWED_ECOSYSTEM_PREFIXES = [
  'https://sistemobile.ai.studio',
  'https://msn-digital.ai.studio',
  'https://cubo-hexadecimal-matrix.ai.studio',
  'https://wesxapp-ldtel.ai.studio',
  'https://geogps-xcaner.ai.studio',
  'https://sxcaner-web-9486.ai.studio',
  'https://aistudio.google.com/apps/b5d9c80d-9e16-402d-8f60-6fa7a23c99ae',
];

export function validateEcosystemBridgeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_ECOSYSTEM_PREFIXES.some((prefix) =>
      prefix.includes('/apps/') ? parsed.href.startsWith(prefix) : parsed.origin === prefix,
    );
  } catch {
    return false;
  }
}

export function clampString(value: string, maxLen: number): string {
  const clean = value.trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen);
}

export interface GametaModelSpec {
  id: string;
  displayName: string;
  underlyingGeminiModel: string;
  nodeId: string;
  description: string;
}

export const GAMETA_CUSTOM_MODELS: Record<string, GametaModelSpec> = {
  'gameta-neon-matrix-latest': {
    id: 'gameta-neon-matrix-latest',
    displayName: 'Gameta Neon Matrix Latest',
    underlyingGeminiModel: 'gemini-4-hydrogen',
    nodeId: 'node-neon-matrix',
    description: 'Motor propio de Gameta para razonamiento, código y síntesis rápida sobre Gemini.',
  },
  'gameta-hydrogen-latest': {
    id: 'gameta-hydrogen-latest',
    displayName: 'Gameta Hydrogen Latest',
    underlyingGeminiModel: 'gemini-4-hydrogen',
    nodeId: 'node-hydrogen',
    description: 'Modelo general de Gameta con soporte de búsqueda web y contexto amplio.',
  },
  'gameta-carbon-thinking': {
    id: 'gameta-carbon-thinking',
    displayName: 'Gameta Carbon Thinking',
    underlyingGeminiModel: 'gemini-4-carbon',
    nodeId: 'node-carbon',
    description: 'Razonamiento profundo de Gameta con nivel de pensamiento alto.',
  },
  'gameta-flash-lite': {
    id: 'gameta-flash-lite',
    displayName: 'Gameta Flash Lite',
    underlyingGeminiModel: 'gemini-3.5-flash-lite',
    nodeId: 'node-flash-lite',
    description: 'Modelo ultraligero de baja latencia de la familia Gameta.',
  },
};

export function parseGametaModelAction(modelAndAction: string): {
  valid: boolean;
  modelId?: string;
  action?: 'generateContent';
  spec?: GametaModelSpec;
  error?: string;
} {
  const trimmed = (modelAndAction || '').trim();
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx <= 0) {
    return { valid: false, error: 'Formato de ruta esperado: /v1beta/models/<modelo>:generateContent' };
  }
  const modelId = trimmed.slice(0, colonIdx);
  const action = trimmed.slice(colonIdx + 1);
  if (action !== 'generateContent') {
    return { valid: false, error: `Acción no soportada: ${action}. Usa :generateContent` };
  }
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(modelId)) {
    return { valid: false, error: 'Nombre de modelo inválido.' };
  }
  const spec = GAMETA_CUSTOM_MODELS[modelId];
  if (!spec) {
    return { valid: false, error: `Modelo Gameta no registrado: ${modelId}` };
  }
  return { valid: true, modelId, action: 'generateContent', spec };
}

export function extractPromptFromGenerateContentBody(body: unknown): {
  valid: boolean;
  prompt?: string;
  systemInstruction?: string;
  error?: string;
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'El cuerpo JSON debe incluir contents.' };
  }
  const raw = body as Record<string, unknown>;
  if (!Array.isArray(raw.contents) || raw.contents.length === 0) {
    return { valid: false, error: 'El campo contents debe ser un arreglo no vacío.' };
  }

  const textChunks: string[] = [];
  for (const entry of raw.contents.slice(0, 16)) {
    if (!entry || typeof entry !== 'object') continue;
    const parts = (entry as Record<string, unknown>).parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts.slice(0, 16)) {
      if (part && typeof part === 'object' && typeof (part as Record<string, unknown>).text === 'string') {
        const chunk = ((part as Record<string, unknown>).text as string).trim();
        if (chunk) textChunks.push(chunk);
      }
    }
  }

  const prompt = clampString(textChunks.join('\n'), 16000);
  if (!prompt) {
    return { valid: false, error: 'Debes proporcionar al menos una parte de texto en contents[].parts[].text.' };
  }

  let systemInstruction: string | undefined;
  const sysRaw = raw.systemInstruction;
  if (sysRaw && typeof sysRaw === 'object' && Array.isArray((sysRaw as Record<string, unknown>).parts)) {
    const sysParts = ((sysRaw as Record<string, unknown>).parts as Array<Record<string, unknown>>)
      .map((p) => (typeof p?.text === 'string' ? p.text.trim() : ''))
      .filter(Boolean);
    if (sysParts.length > 0) {
      systemInstruction = clampString(sysParts.join('\n'), 2000);
    }
  }

  return { valid: true, prompt, systemInstruction };
}

