import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;

export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const ttsAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function hasGametaApiKey(): boolean {
  return Boolean(process.env.GAMETA_API_KEY && process.env.GAMETA_API_KEY.trim().length > 0);
}

export function verifyGametaApiKeyHeader(presentedKey: string | undefined): boolean {
  const expected = process.env.GAMETA_API_KEY?.trim();
  const actual = presentedKey?.trim();
  if (!expected || !actual) return false;
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const actualDigest = crypto.createHash('sha256').update(actual, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (!hasGeminiApiKey()) {
    return {
      status: 503,
      message:
        'Falta configurar GEMINI_API_KEY en Settings > Secrets para ejecutar los modelos de Gameta.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Límite de cuota alcanzado o modelo de nivel de pago sin clave de facturación activa. Revisa Settings > Secrets para vincular una clave con facturación.',
    };
  }
  if (/PERMISSION_DENIED|API_KEY_INVALID|403|401/i.test(raw)) {
    return {
      status: 403,
      message:
        'Permiso denegado o clave API inválida para este modelo. Verifica tu clave en Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: `Modelo o recurso no encontrado en la API de Gemini: ${raw}`,
    };
  }
  if (/INVALID_ARGUMENT|400/i.test(raw)) {
    return {
      status: 400,
      message: `Parámetros rechazados por Gemini: ${raw}`,
    };
  }
  return {
    status: 500,
    message: raw || 'Error interno al comunicarse con el motor de Gemini.',
  };
}
