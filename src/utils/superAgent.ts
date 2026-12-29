export type AvatarScenarioId = 'repair' | 'dj' | 'rap' | 'vault';

export type VisionSourceMode = 'avatar' | 'front' | 'rear' | 'screen';

export interface AvatarScenarioSpec {
  id: AvatarScenarioId;
  label: string;
  shortLabel: string;
  subtitle: string;
  videoUrl: string;
  badge: string;
}

export const AVATAR_SCENARIOS: Record<AvatarScenarioId, AvatarScenarioSpec> = {
  repair: {
    id: 'repair',
    label: 'Reparando y Dev',
    shortLabel: 'Taller',
    subtitle: 'Diagnóstico de hardware, código y Laptop Linux',
    videoUrl: '/assets/aistudio/Gadrael_reparando_celular_b0c8d403.mp4',
    badge: 'Skaner Dev',
  },
  dj: {
    id: 'dj',
    label: 'Cabina DJ · Audio',
    shortLabel: 'DJ',
    subtitle: 'Voz en vivo, mezclas, música y multimedia',
    videoUrl: '/assets/aistudio/Gadrael_DJ_4338d1a7.mp4',
    badge: 'DJ Live',
  },
  rap: {
    id: 'rap',
    label: 'Rapeando · Estudio',
    shortLabel: 'Rap',
    subtitle: 'Creatividad, guiones, letras y razonamiento IA',
    videoUrl: '/assets/aistudio/Gadrael_rapeando_260fe2c0.mp4',
    badge: 'Flow IA',
  },
  vault: {
    id: 'vault',
    label: 'Túnel Bóveda · Red',
    shortLabel: 'Bóveda',
    subtitle: 'Puentes Sistemobile, MSN Digital y nodos POST /api',
    videoUrl: '/assets/aistudio/Gadrael_t_nel_b_veda_e4c8a6c8.mp4',
    badge: 'Portal',
  },
};

export const AVATAR_SCENARIO_LIST: AvatarScenarioSpec[] = [
  AVATAR_SCENARIOS.repair,
  AVATAR_SCENARIOS.dj,
  AVATAR_SCENARIOS.rap,
  AVATAR_SCENARIOS.vault,
];

export function pickScenarioForTab(tabId: string): AvatarScenarioId {
  switch (tabId) {
    case 'voice':
    case 'media':
      return 'dj';
    case 'studio':
      return 'rap';
    case 'nodes':
    case '3d':
    case 'solaris':
      return 'vault';
    case 'laptop':
    default:
      return 'repair';
  }
}

export function pickScenarioForPrompt(
  prompt: string,
  fallback: AvatarScenarioId = 'repair',
): AvatarScenarioId {
  const text = (prompt || '').toLowerCase();
  if (!text.trim()) return fallback;
  if (/\b(rap|rapea|rapeando|rima|rimas|letra|verso|flow|liriko)\b/.test(text)) {
    return 'rap';
  }
  if (/\b(dj|m[uú]sica|cancion|canci[oó]n|beat|mezcla|audio|voz|lyria|tts)\b/.test(text)) {
    return 'dj';
  }
  if (/\b(sistemobile|msn|b[oó]veda|portal|puente|nodo|correo|gmail|api|t[uú]nel)\b/.test(text)) {
    return 'vault';
  }
  if (/\b(repar|celular|tel[eé]fono|linux|laptop|c[oó]digo|html|react|error|bug|pantalla|camara|c[aá]mara)\b/.test(text)) {
    return 'repair';
  }
  return fallback;
}

const ALLOWED_VISION_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VISION_SOURCES = new Set(['front', 'rear', 'screen', 'upload']);

export interface ValidatedVisionPayload {
  imageBase64: string;
  mimeType: string;
  source: 'front' | 'rear' | 'screen' | 'upload';
  question: string;
  activeMemoryIds?: string[];
}

export function validateVisionPayload(body: unknown): {
  valid: boolean;
  value?: ValidatedVisionPayload;
  error?: string;
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Se requiere una imagen válida en base64.' };
  }
  const raw = body as Record<string, unknown>;
  const imageBase64 = typeof raw.imageBase64 === 'string' ? raw.imageBase64.trim() : '';
  if (!imageBase64 || imageBase64.length > 6_000_000) {
    return { valid: false, error: 'La captura visual está vacía o excede el tamaño permitido.' };
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(imageBase64)) {
    return { valid: false, error: 'Formato base64 inválido para la captura.' };
  }
  const mimeType =
    typeof raw.mimeType === 'string' && ALLOWED_VISION_MIMES.has(raw.mimeType.trim())
      ? raw.mimeType.trim()
      : 'image/jpeg';
  const rawSource = typeof raw.source === 'string' ? raw.source.trim() : 'screen';
  const source = (
    ALLOWED_VISION_SOURCES.has(rawSource) ? rawSource : 'screen'
  ) as ValidatedVisionPayload['source'];

  const rawQuestion = typeof raw.question === 'string' ? raw.question.trim() : '';
  const question =
    rawQuestion.slice(0, 1000) ||
    'Describe brevemente qué ves en esta imagen y sugiere cómo puedes ayudar al desarrollador.';

  const activeMemoryIds = Array.isArray(raw.activeMemoryIds)
    ? raw.activeMemoryIds.filter((id): id is string => typeof id === 'string').slice(0, 12)
    : undefined;

  return {
    valid: true,
    value: {
      imageBase64,
      mimeType,
      source,
      question,
      activeMemoryIds,
    },
  };
}

export type EmailNotificationSource = 'gmail' | 'msn-digital';

export interface EmailNotificationRecord {
  id: string;
  source: EmailNotificationSource;
  sender: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  read: boolean;
}

export function validateEmailNotificationPayload(body: unknown): {
  valid: boolean;
  value?: {
    source: EmailNotificationSource;
    sender: string;
    subject: string;
    snippet: string;
  };
  error?: string;
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Cuerpo JSON inválido para notificación.' };
  }
  const raw = body as Record<string, unknown>;
  const source = raw.source === 'gmail' ? 'gmail' : raw.source === 'msn-digital' ? 'msn-digital' : null;
  if (!source) {
    return { valid: false, error: 'Origen inválido. Usa "gmail" o "msn-digital".' };
  }
  const sender = typeof raw.sender === 'string' ? raw.sender.trim().slice(0, 160) : '';
  const subject = typeof raw.subject === 'string' ? raw.subject.trim().slice(0, 200) : '';
  const snippet = typeof raw.snippet === 'string' ? raw.snippet.trim().slice(0, 500) : '';
  if (!sender || !subject) {
    return { valid: false, error: 'Se requieren remitente (sender) y asunto (subject).' };
  }
  return {
    valid: true,
    value: {
      source,
      sender,
      subject,
      snippet,
    },
  };
}
