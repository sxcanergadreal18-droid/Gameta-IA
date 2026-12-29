import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import { LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import {
  ai,
  formatGeminiError,
  hasGametaApiKey,
  hasGeminiApiKey,
  liveAi,
  ttsAi,
  verifyGametaApiKeyHeader,
} from './src/lib/geminiClients.ts';
import {
  GAMETA_CUSTOM_MODELS,
  NodeRegistryEntry,
  extractPromptFromGenerateContentBody,
  parseGametaModelAction,
  rankBySimilarity,
  validateNodeMonitorPayload,
} from './src/utils/gametaMath.ts';
import {
  ECOSYSTEM_BRIDGES,
  buildGametaSystemInstruction,
} from './src/data/gametaMemories.ts';
import {
  EmailNotificationRecord,
  validateEmailNotificationPayload,
  validateVisionPayload,
} from './src/utils/superAgent.ts';

const PORT = 3000;

const nodeRegistry: Record<string, NodeRegistryEntry> = {
  'node-hydrogen': {
    id: 'node-hydrogen',
    label: 'Núcleo General y Búsqueda',
    model: 'gemini-4-hydrogen',
    capability: 'Razonamiento general y Google Search Grounding',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-carbon': {
    id: 'node-carbon',
    label: 'Razonamiento Profundo',
    model: 'gemini-4-carbon',
    capability: 'ThinkingLevel.HIGH para análisis complejo',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-neon': {
    id: 'node-neon',
    label: 'Síntesis Interactiva',
    model: 'gemini-4-neon',
    capability: 'Código, matemáticas y tareas interactivas',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-neon-matrix': {
    id: 'node-neon-matrix',
    label: 'Gameta Neon Matrix API',
    model: 'gameta-neon-matrix-latest',
    capability: 'Endpoint propio POST /v1beta/models/gameta-neon-matrix-latest:generateContent',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-flash-lite': {
    id: 'node-flash-lite',
    label: 'Respuesta Ultrarrápida',
    model: 'gemini-3.5-flash-lite',
    capability: 'Baja latencia para tareas inmediatas',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-nano-banana': {
    id: 'node-nano-banana',
    label: 'Estudio Visual 4K',
    model: 'gemini-nano-banana-3',
    capability: 'Imágenes 1K/2K/4K y múltiples relaciones de aspecto',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-omni-video': {
    id: 'node-omni-video',
    label: 'Motor Cinematográfico',
    model: 'gemini-omni-1.2-flash',
    capability: 'Texto a video y animación de imagen (16:9 / 9:16)',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-lyria': {
    id: 'node-lyria',
    label: 'Composición Musical',
    model: 'lyria-3-clip-preview',
    capability: 'Clips de 30s y pistas completas con Lyria 3',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-live-voice': {
    id: 'node-live-voice',
    label: 'Voz Bidireccional Live',
    model: 'gemini-4-live',
    capability: 'Conversación de audio en tiempo real por WebSocket',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-tts': {
    id: 'node-tts',
    label: 'Narración y Diálogo TTS',
    model: 'gemini-3.8-flash-lite-tts',
    capability: 'Texto a voz expresivo y dual-speaker',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-transcribe': {
    id: 'node-transcribe',
    label: 'Transcripción Multimodal',
    model: 'gemini-3.5-transcribe',
    capability: 'Audio grabado y transcripción en vivo',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-embedding': {
    id: 'node-embedding',
    label: 'Búsqueda Semántica',
    model: 'gemini-embedding-2',
    capability: 'Similitud coseno en texto, imagen y audio',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-family-bridge': {
    id: 'node-family-bridge',
    label: 'Puente Centro Familiar',
    model: 'gameta-ecosystem-bridge',
    capability: 'Enlace con sistemobile.ai.studio, msn-digital.ai.studio y Centro Familiar',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
  'node-vision-agent': {
    id: 'node-vision-agent',
    label: 'Visión Superagente',
    model: 'gemini-3.5-flash-lite',
    capability: 'Cámara frontal, trasera y video pantalla en modo Globo',
    status: 'online',
    latencyMs: 0,
    requestsCount: 0,
    lastError: null,
    lastUpdated: new Date().toISOString(),
  },
};

function recordNodeMetric(
  nodeId: string,
  latencyMs: number,
  status: 'online' | 'busy' | 'error',
  lastError: string | null = null,
) {
  const entry = nodeRegistry[nodeId];
  if (!entry) return;
  entry.status = status;
  entry.latencyMs = Math.round(latencyMs);
  entry.requestsCount += 1;
  entry.lastError = lastError;
  entry.lastUpdated = new Date().toISOString();
}

const embeddingCache = new Map<string, number[]>();
const emailNotifications: EmailNotificationRecord[] = [];
const MAX_EMAIL_NOTIFICATIONS = 50;

function verifyWebhookSecret(provided: string | undefined): boolean {
  const expected = process.env.MSN_WEBHOOK_SECRET?.trim();
  if (!expected) return true;
  if (!provided) return false;
  const a = Buffer.from(provided.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const ALLOWED_INTELLIGENCE_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-3.5-flash-lite',
]);

const ALLOWED_ASPECT_RATIOS = new Set([
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
]);

const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K', '4K']);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  // Primary POST /api route connected directly to the Node Monitor
  app.post('/api', async (req, res) => {
    const start = Date.now();
    const validation = validateNodeMonitorPayload(req.body);
    if (!validation.valid || !validation.value) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { action, nodeId, prompt } = validation.value;

    if (action === 'sync') {
      res.json({
        engine: 'Gameta Gemini Engine',
        route: 'POST /api',
        apiKeyConfigured: hasGeminiApiKey(),
        gametaApiKeyConfigured: hasGametaApiKey(),
        timestamp: new Date().toISOString(),
        nodes: Object.values(nodeRegistry),
      });
      return;
    }

    if (action === 'ping') {
      const targetId = nodeId && nodeRegistry[nodeId] ? nodeId : 'node-hydrogen';
      const target = nodeRegistry[targetId];
      if (!hasGeminiApiKey()) {
        recordNodeMetric(targetId, Date.now() - start, 'error', 'GEMINI_API_KEY no configurada');
        res.json({
          engine: 'Gameta Gemini Engine',
          route: 'POST /api',
          apiKeyConfigured: false,
          pingedNode: nodeRegistry[targetId],
          nodes: Object.values(nodeRegistry),
        });
        return;
      }

      if (target.model === 'gemini-4-hydrogen' || target.model === 'gemini-3.5-flash-lite') {
        try {
          await ai.models.generateContent({
            model: target.model,
            contents: 'Responde únicamente con OK.',
            config: {
              thinkingConfig:
                target.model === 'gemini-4-hydrogen'
                  ? { thinkingLevel: ThinkingLevel.LOW }
                  : undefined,
            },
          });
          recordNodeMetric(targetId, Date.now() - start, 'online', null);
        } catch (err) {
          const parsed = formatGeminiError(err);
          recordNodeMetric(targetId, Date.now() - start, 'error', parsed.message);
        }
      } else {
        recordNodeMetric(targetId, Date.now() - start, 'online', null);
      }

      res.json({
        engine: 'Gameta Gemini Engine',
        route: 'POST /api',
        apiKeyConfigured: hasGeminiApiKey(),
        pingedNode: nodeRegistry[targetId],
        nodes: Object.values(nodeRegistry),
      });
      return;
    }

    if (action === 'bridge') {
      const targetKey = validation.value.bridgeTarget || 'sistemobile';
      const bridgeInfo =
        ECOSYSTEM_BRIDGES.find((b) => b.id === targetKey) ?? ECOSYSTEM_BRIDGES[0];
      recordNodeMetric('node-family-bridge', Date.now() - start, 'online', null);
      res.json({
        engine: 'Gameta Gemini Engine',
        route: 'POST /api',
        action: 'bridge',
        connectedBridge: bridgeInfo,
        bridges: ECOSYSTEM_BRIDGES,
        nodes: Object.values(nodeRegistry),
      });
      return;
    }

    // action === 'dispatch'
    const targetId = nodeId && nodeRegistry[nodeId] ? nodeId : 'node-hydrogen';
    const target = nodeRegistry[targetId];
    const resolvedModel =
      target.model === 'gameta-neon-matrix-latest' ? 'gemini-4-neon' : target.model;
    const dispatchModel = ALLOWED_INTELLIGENCE_MODELS.has(resolvedModel)
      ? resolvedModel
      : 'gemini-4-hydrogen';

    try {
      const config: Record<string, unknown> = {
        systemInstruction:
          'Eres Gameta, una IA generativa impulsada por Gemini. Responde de forma precisa y concisa en español.',
      };
      if (dispatchModel === 'gemini-4-carbon') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
      }

      const response = await ai.models.generateContent({
        model: dispatchModel,
        contents: prompt!,
        config,
      });
      const latency = Date.now() - start;
      recordNodeMetric(targetId, latency, 'online', null);
      res.json({
        engine: 'Gameta Gemini Engine',
        route: 'POST /api',
        dispatchedNode: nodeRegistry[targetId],
        output: response.text ?? '',
        latencyMs: latency,
        nodes: Object.values(nodeRegistry),
      });
    } catch (err) {
      const latency = Date.now() - start;
      const parsed = formatGeminiError(err);
      recordNodeMetric(targetId, latency, 'error', parsed.message);
      res.status(parsed.status).json({
        error: parsed.message,
        nodes: Object.values(nodeRegistry),
      });
    }
  });

  // Gameta Skills Manifest API (sistemobile-gameta/gameta-skills)
  app.get('/api/skills', (_req, res) => {
    try {
      const raw = fs.readFileSync(path.resolve(process.cwd(), 'gameta-skills.json'), 'utf8');
      const manifest = JSON.parse(raw) as Record<string, unknown>;
      res.json({
        ...manifest,
        gametaApiKeyConfigured: hasGametaApiKey(),
        geminiApiKeyConfigured: hasGeminiApiKey(),
        endpoints: {
          models: '/v1beta/models',
          generateContent: '/v1beta/models/gameta-neon-matrix-latest:generateContent',
          proxyGenerate: '/api/gameta-v1beta/generate',
          nodeMonitor: '/api',
        },
        models: Object.values(GAMETA_CUSTOM_MODELS),
      });
    } catch {
      res.status(500).json({ error: 'No se pudo cargar el manifiesto gameta-skills.json.' });
    }
  });

  // Gameta Custom v1beta REST API: List models
  app.get('/v1beta/models', (_req, res) => {
    res.json({
      models: Object.values(GAMETA_CUSTOM_MODELS).map((m) => ({
        name: `models/${m.id}`,
        version: '2.11.0',
        displayName: m.displayName,
        description: m.description,
        supportedGenerationMethods: ['generateContent'],
      })),
    });
  });

  // Helper to execute a Gameta v1beta generateContent request cleanly
  async function executeGametaGenerateContent(
    modelId: string,
    body: unknown,
    activeMemoryIds?: string[],
  ): Promise<{
    status: number;
    payload: Record<string, unknown>;
  }> {
    const start = Date.now();
    const spec = GAMETA_CUSTOM_MODELS[modelId];
    if (!spec) {
      return { status: 404, payload: { error: { code: 404, message: `Modelo desconocido: ${modelId}` } } };
    }
    const parsedBody = extractPromptFromGenerateContentBody(body);
    if (!parsedBody.valid || !parsedBody.prompt) {
      return { status: 400, payload: { error: { code: 400, message: parsedBody.error } } };
    }

    try {
      const config: Record<string, unknown> = {
        systemInstruction:
          parsedBody.systemInstruction || buildGametaSystemInstruction(activeMemoryIds),
      };
      if (spec.underlyingGeminiModel === 'gemini-4-carbon') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
      }

      const response = await ai.models.generateContent({
        model: spec.underlyingGeminiModel,
        contents: parsedBody.prompt,
        config,
      });

      const latencyMs = Date.now() - start;
      recordNodeMetric(spec.nodeId, latencyMs, 'online', null);

      const text = response.text ?? '';
      return {
        status: 200,
        payload: {
          candidates: [
            {
              content: {
                parts: [{ text }],
                role: 'model',
              },
              finishReason: 'STOP',
              index: 0,
            },
          ],
          usageMetadata: response.usageMetadata ?? null,
          modelVersion: spec.underlyingGeminiModel,
          gametaModel: spec.id,
          latencyMs,
        },
      };
    } catch (err) {
      const latencyMs = Date.now() - start;
      const formatted = formatGeminiError(err);
      recordNodeMetric(spec.nodeId, latencyMs, 'error', formatted.message);
      return {
        status: formatted.status,
        payload: { error: { code: formatted.status, message: formatted.message } },
      };
    }
  }

  // Gameta Custom v1beta REST API for external curl / SDK clients (x-goog-api-key validated in constant time)
  app.post('/v1beta/models/:modelAndAction', async (req, res) => {
    const parsedRoute = parseGametaModelAction(req.params.modelAndAction);
    if (!parsedRoute.valid || !parsedRoute.modelId) {
      res.status(400).json({ error: { code: 400, message: parsedRoute.error } });
      return;
    }

    if (!hasGametaApiKey()) {
      res.status(503).json({
        error: {
          code: 503,
          message:
            'GAMETA_API_KEY no está configurada en Settings > Secrets. Configúrala para autenticar llamadas externas con x-goog-api-key, o usa el explorador integrado del servidor.',
        },
      });
      return;
    }

    const headerKey =
      req.header('x-goog-api-key') ||
      (req.header('authorization')?.startsWith('Bearer ')
        ? req.header('authorization')!.slice(7)
        : undefined);

    if (!verifyGametaApiKeyHeader(headerKey)) {
      res.status(401).json({
        error: {
          code: 401,
          message: 'Credencial x-goog-api-key ausente o inválida para la API de Gameta.',
        },
      });
      return;
    }

    const result = await executeGametaGenerateContent(parsedRoute.modelId, req.body);
    res.status(result.status).json(result.payload);
  });

  // Server-side proxy route for the Gameta Studio UI Explorer (keeps API keys strictly server-side)
  app.post('/api/gameta-v1beta/generate', async (req, res) => {
    const {
      modelId = 'gameta-neon-matrix-latest',
      contents,
      systemInstruction,
      activeMemoryIds,
    } = req.body ?? {};
    if (typeof modelId !== 'string' || !GAMETA_CUSTOM_MODELS[modelId]) {
      res.status(400).json({ error: 'Modelo Gameta no reconocido.' });
      return;
    }
    const memoryList = Array.isArray(activeMemoryIds)
      ? activeMemoryIds.filter((id): id is string => typeof id === 'string')
      : undefined;
    const result = await executeGametaGenerateContent(
      modelId,
      { contents, systemInstruction },
      memoryList,
    );
    res.status(result.status).json(result.payload);
  });

  // Intelligence route (Hydrogen, Carbon High Thinking, Neon, Flash Lite + Google Search Grounding)
  app.post('/api/gemini/intelligence', async (req, res) => {
    const start = Date.now();
    const {
      prompt,
      model = 'gemini-4-hydrogen',
      useSearch = false,
      highThinking = false,
      activeMemoryIds,
    } = req.body ?? {};

    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      res.status(400).json({ error: 'El prompt no puede estar vacío.' });
      return;
    }

    const selectedModel = ALLOWED_INTELLIGENCE_MODELS.has(model) ? model : 'gemini-4-hydrogen';
    const nodeMap: Record<string, string> = {
      'gemini-4-hydrogen': 'node-hydrogen',
      'gemini-4-carbon': 'node-carbon',
      'gemini-4-neon': 'node-neon',
      'gemini-3.5-flash-lite': 'node-flash-lite',
    };
    const nodeId = nodeMap[selectedModel] ?? 'node-hydrogen';
    const memoryList = Array.isArray(activeMemoryIds)
      ? activeMemoryIds.filter((id): id is string => typeof id === 'string')
      : undefined;

    try {
      const config: Record<string, unknown> = {
        systemInstruction: buildGametaSystemInstruction(memoryList),
      };

      if (selectedModel === 'gemini-4-carbon' || highThinking) {
        if (selectedModel === 'gemini-4-carbon' || selectedModel === 'gemini-4-neon' || selectedModel === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
        }
      }

      if (useSearch) {
        config.tools = [{ googleSearch: {} }];
      }

      const activeModel = useSearch ? 'gemini-4-hydrogen' : selectedModel;
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: prompt.trim(),
        config,
      });

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = groundingChunks
        .map((chunk) => chunk.web)
        .filter((web): web is { uri: string; title?: string } => Boolean(web?.uri))
        .map((web) => ({ uri: web.uri, title: web.title || web.uri }));

      const latencyMs = Date.now() - start;
      recordNodeMetric(nodeId, latencyMs, 'online', null);

      res.json({
        model: activeModel,
        text: response.text ?? '',
        sources,
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric(nodeId, Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // High-quality Image Generation (gemini-nano-banana-3, 1K/2K/4K + aspect ratios)
  app.post('/api/gemini/image', async (req, res) => {
    const start = Date.now();
    const { prompt, aspectRatio = '1:1', imageSize = '1K' } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      res.status(400).json({ error: 'Describe la imagen que deseas generar.' });
      return;
    }

    const safeRatio = ALLOWED_ASPECT_RATIOS.has(aspectRatio) ? aspectRatio : '1:1';
    const safeSize = ALLOWED_IMAGE_SIZES.has(imageSize) ? imageSize : '1K';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: { parts: [{ text: prompt.trim() }] },
        config: {
          imageConfig: {
            aspectRatio: safeRatio,
            imageSize: safeSize,
          },
        },
      });

      let imageUrl: string | null = null;
      let textOutput = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data && !imageUrl) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          textOutput += part.text;
        }
      }

      if (!imageUrl) {
        res.status(502).json({ error: 'El modelo no devolvió datos de imagen.' });
        return;
      }

      const latencyMs = Date.now() - start;
      recordNodeMetric('node-nano-banana', latencyMs, 'online', null);

      res.json({
        model: 'gemini-nano-banana-3',
        aspectRatio: safeRatio,
        imageSize: safeSize,
        imageUrl,
        text: textOutput,
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric('node-nano-banana', Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Video Generation & Image Animation (gemini-omni-1.2-flash via Interactions API)
  app.post('/api/gemini/video', async (req, res) => {
    const start = Date.now();
    const { prompt, aspectRatio = '16:9', imageBase64, imageMimeType = 'image/png' } =
      req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      res.status(400).json({ error: 'Describe la escena o animación para el video.' });
      return;
    }

    const safeRatio = aspectRatio === '9:16' ? '9:16' : '16:9';

    try {
      const inputPayload =
        typeof imageBase64 === 'string' && imageBase64.length > 0
          ? [
              {
                type: 'image' as const,
                mime_type: imageMimeType,
                data: imageBase64,
              },
              {
                type: 'text' as const,
                text: prompt.trim(),
              },
            ]
          : prompt.trim();

      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: inputPayload,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: safeRatio,
            duration: '6s',
            resolution: '720p',
          },
        },
        { timeout: 300000 },
      );

      const videoPart = interaction.output_video;
      if (!videoPart?.data && !videoPart?.uri) {
        res.status(502).json({ error: 'No se pudo obtener el video generado.' });
        return;
      }

      const mimeType = videoPart.mime_type ?? 'video/mp4';
      const videoDataUrl = videoPart.data
        ? `data:${mimeType};base64,${videoPart.data}`
        : videoPart.uri;

      const latencyMs = Date.now() - start;
      recordNodeMetric('node-omni-video', latencyMs, 'online', null);

      res.json({
        model: 'gemini-omni-1.2-flash',
        aspectRatio: safeRatio,
        videoDataUrl,
        mimeType,
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric('node-omni-video', Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Music Generation (lyria-3-clip-preview / lyria-3-pro-preview)
  app.post('/api/gemini/music', async (req, res) => {
    const start = Date.now();
    const { prompt, mode = 'clip', imageBase64, imageMimeType = 'image/jpeg' } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      res.status(400).json({ error: 'Describe la música que deseas componer.' });
      return;
    }

    const model = mode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';

    try {
      const contents =
        typeof imageBase64 === 'string' && imageBase64.length > 0
          ? {
              parts: [
                { text: prompt.trim() },
                { inlineData: { data: imageBase64, mimeType: imageMimeType } },
              ],
            }
          : prompt.trim();

      const response = await ai.models.generateContentStream({
        model,
        contents,
      });

      const audioChunks: Buffer[] = [];
      let lyrics = '';
      let mimeType = 'audio/mpeg';

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (audioChunks.length === 0 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
          }
          if (part.text) {
            lyrics += part.text;
          }
        }
      }

      if (audioChunks.length === 0) {
        res.status(502).json({ error: 'No se recibió audio del modelo Lyria.' });
        return;
      }

      const audioBase64 = Buffer.concat(audioChunks).toString('base64');
      const latencyMs = Date.now() - start;
      recordNodeMetric('node-lyria', latencyMs, 'online', null);

      res.json({
        model,
        audioDataUrl: `data:${mimeType};base64,${audioBase64}`,
        lyrics: lyrics.trim(),
        mimeType,
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric('node-lyria', Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Text-to-Speech (gemini-3.8-flash-lite-tts & gemini-3.8-flash-tts via v1beta ttsAi)
  app.post('/api/gemini/tts', async (req, res) => {
    const start = Date.now();
    const {
      text,
      mode = 'single',
      voiceName = 'Kore',
      style = 'Clear, articulate studio narrator',
      secondVoiceName = 'Puck',
      secondSpeakerText = '',
    } = req.body ?? {};

    if (typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({ error: 'Ingresa el texto a convertir en voz.' });
      return;
    }

    try {
      const isDialogue = mode === 'dialogue' && typeof secondSpeakerText === 'string' && secondSpeakerText.trim().length > 0;
      const model = isDialogue ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

      const response = isDialogue
        ? await ttsAi.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Speaker1: ${text.trim()}`,
                    speechMetadata: { speaker: 'Speaker1', style },
                  },
                  {
                    text: `Speaker2: ${secondSpeakerText.trim()}`,
                    speechMetadata: { speaker: 'Speaker2', style: 'Curious, natural co-host' },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                multiSpeakerVoiceConfig: {
                  speakerVoiceConfigs: [
                    { speaker: 'Speaker1', voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
                    {
                      speaker: 'Speaker2',
                      voiceConfig: { prebuiltVoiceConfig: { voiceName: secondVoiceName } },
                    },
                  ],
                },
              },
            },
          })
        : await ttsAi.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: text.trim(),
                    speechMetadata: { style },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'No se generó audio TTS.' });
        return;
      }

      const latencyMs = Date.now() - start;
      recordNodeMetric('node-tts', latencyMs, 'online', null);

      res.json({
        model,
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric('node-tts', Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Pre-recorded Audio Transcription (gemini-3.5-transcribe)
  app.post('/api/gemini/transcribe', async (req, res) => {
    const start = Date.now();
    const { audioBase64, mimeType = 'audio/webm' } = req.body ?? {};
    if (typeof audioBase64 !== 'string' || audioBase64.length === 0) {
      res.status(400).json({ error: 'Sube o graba un archivo de audio primero.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: 'Transcribe este audio con precisión en su idioma original.' },
          ],
        },
      });

      const latencyMs = Date.now() - start;
      recordNodeMetric('node-transcribe', latencyMs, 'online', null);

      res.json({
        model: 'gemini-3.5-transcribe',
        transcript: response.text ?? '',
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric('node-transcribe', Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Smart Search & Match (gemini-embedding-2 server-side embeddings + cosine similarity)
  app.post('/api/gemini/search-match', async (req, res) => {
    const start = Date.now();
    const {
      queryText = '',
      queryImageBase64,
      queryImageMimeType = 'image/png',
      queryAudioBase64,
      queryAudioMimeType = 'audio/mpeg',
      documents = [],
    } = req.body ?? {};

    if (
      (!queryText || queryText.trim().length === 0) &&
      !queryImageBase64 &&
      !queryAudioBase64
    ) {
      res.status(400).json({ error: 'Ingresa texto o adjunta una imagen/audio para buscar.' });
      return;
    }

    if (!Array.isArray(documents) || documents.length === 0) {
      res.json({ matches: [], latencyMs: 0 });
      return;
    }

    try {
      const queryParts: Array<string | { inlineData: { data: string; mimeType: string } }> = [];
      if (typeof queryText === 'string' && queryText.trim().length > 0) {
        queryParts.push(queryText.trim());
      }
      if (typeof queryImageBase64 === 'string' && queryImageBase64.length > 0) {
        queryParts.push({
          inlineData: { data: queryImageBase64, mimeType: queryImageMimeType },
        });
      }
      if (typeof queryAudioBase64 === 'string' && queryAudioBase64.length > 0) {
        queryParts.push({
          inlineData: { data: queryAudioBase64, mimeType: queryAudioMimeType },
        });
      }

      const queryEmbedRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: queryParts,
      });
      const queryEmbedding = queryEmbedRes.embeddings?.[0]?.values ?? [];

      const embeddedDocs: Array<{
        item: { id: string; title: string; content: string; kind: string };
        embedding: number[];
      }> = [];

      for (const doc of documents.slice(0, 25)) {
        const key = `${doc.id}:${doc.title}:${doc.content}`;
        let vec = embeddingCache.get(key);
        if (!vec) {
          const docRes = await ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: `${doc.title}\n${doc.content}`,
          });
          vec = docRes.embeddings?.[0]?.values ?? [];
          if (vec.length > 0) {
            embeddingCache.set(key, vec);
          }
        }
        embeddedDocs.push({ item: doc, embedding: vec });
      }

      const matches = rankBySimilarity(queryEmbedding, embeddedDocs, 10);
      const latencyMs = Date.now() - start;
      recordNodeMetric('node-embedding', latencyMs, 'online', null);

      res.json({
        model: 'gemini-embedding-2',
        matches: matches.map((m) => ({
          ...m.item,
          similarity: Number(m.score.toFixed(4)),
        })),
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric('node-embedding', Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Multimodal Vision Agent (front camera, rear camera, screen capture)
  app.post('/api/gemini/vision', async (req, res) => {
    const start = Date.now();
    const validation = validateVisionPayload(req.body);
    if (!validation.valid || !validation.value) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { imageBase64, mimeType, source, question, activeMemoryIds } = validation.value;
    const sourceLabel =
      source === 'front'
        ? 'cámara frontal'
        : source === 'rear'
          ? 'cámara trasera'
          : source === 'screen'
            ? 'pantalla compartida'
            : 'imagen subida';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: {
          parts: [
            { inlineData: { mimeType, data: imageBase64 } },
            {
              text: `Fuente visual: ${sourceLabel}. Consulta del desarrollador: ${question}`,
            },
          ],
        },
        config: {
          systemInstruction:
            buildGametaSystemInstruction(activeMemoryIds) +
            '\nResponde en máximo 3 frases claras y accionables en español.',
        },
      });

      const latencyMs = Date.now() - start;
      recordNodeMetric('node-vision-agent', latencyMs, 'online', null);
      res.json({
        model: 'gemini-3.5-flash-lite',
        source,
        text: response.text ?? '',
        latencyMs,
      });
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric('node-vision-agent', Date.now() - start, 'error', parsed.message);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Email Notification Center (Gmail + MSN Digital webhook alerts, zero passwords stored)
  app.get('/api/notifications/email', (_req, res) => {
    res.json({
      notifications: emailNotifications,
      unreadCount: emailNotifications.filter((n) => !n.read).length,
      webhookProtected: Boolean(process.env.MSN_WEBHOOK_SECRET?.trim()),
    });
  });

  app.post('/api/notifications/email', (req, res) => {
    const providedSecret = req.header('x-webhook-secret');
    if (!verifyWebhookSecret(providedSecret)) {
      res.status(401).json({ error: 'Encabezado x-webhook-secret inválido.' });
      return;
    }

    const validation = validateEmailNotificationPayload(req.body);
    if (!validation.valid || !validation.value) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const entry: EmailNotificationRecord = {
      id: `mail_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      ...validation.value,
      receivedAt: new Date().toISOString(),
      read: false,
    };
    emailNotifications.unshift(entry);
    if (emailNotifications.length > MAX_EMAIL_NOTIFICATIONS) {
      emailNotifications.length = MAX_EMAIL_NOTIFICATIONS;
    }
    recordNodeMetric('node-family-bridge', 5, 'online', null);

    res.status(201).json({
      notification: entry,
      unreadCount: emailNotifications.filter((n) => !n.read).length,
      notifications: emailNotifications,
    });
  });

  app.post('/api/notifications/email/read', (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    if (id === 'all') {
      emailNotifications.forEach((n) => {
        n.read = true;
      });
    } else if (id) {
      const target = emailNotifications.find((n) => n.id === id);
      if (target) target.read = true;
    }
    res.json({
      notifications: emailNotifications,
      unreadCount: emailNotifications.filter((n) => !n.read).length,
    });
  });

  // Vite dev middleware or production static assets
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // WebSocket server for Live API (gemini-4-live) & Live Transcription (gemini-3.5-transcribe-live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url ?? '/', `http://${request.headers.host}`);
    if (reqUrl.pathname === '/ws/live' || reqUrl.pathname === '/ws/transcribe') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, reqUrl);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, _request: http.IncomingMessage, reqUrl: URL) => {
    const isTranscribe = reqUrl.pathname === '/ws/transcribe';
    const voiceName = reqUrl.searchParams.get('voice') || 'Zephyr';

    if (!hasGeminiApiKey()) {
      clientWs.send(
        JSON.stringify({
          error: 'GEMINI_API_KEY no configurada en Settings > Secrets.',
        }),
      );
      clientWs.close();
      return;
    }

    try {
      if (isTranscribe) {
        const session = await liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: [],
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.interimInputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ interimTranscript: content.interimInputTranscription.text }),
                );
              }
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ transcript: content.inputTranscription.text }),
                );
              }
            },
            onerror: (err: unknown) => {
              const parsed = formatGeminiError(err);
              clientWs.send(JSON.stringify({ error: parsed.message }));
            },
          },
        });

        recordNodeMetric('node-transcribe', 120, 'online', null);

        clientWs.on('message', (data) => {
          try {
            const msg = JSON.parse(data.toString());
            if (msg.audio) {
              session.sendRealtimeInput({
                audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
              });
            }
          } catch {
            // ignore malformed frame
          }
        });

        clientWs.on('close', () => {
          try {
            session.close();
          } catch {
            // ignore
          }
        });
      } else {
        const session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: buildGametaSystemInstruction(),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ inputTranscript: content.inputTranscription.text }),
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ outputTranscript: content.outputTranscription.text }),
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
            },
            onerror: (err: unknown) => {
              const parsed = formatGeminiError(err);
              clientWs.send(JSON.stringify({ error: parsed.message }));
            },
          },
        });

        recordNodeMetric('node-live-voice', 140, 'online', null);

        clientWs.on('message', (data) => {
          try {
            const msg = JSON.parse(data.toString());
            if (msg.audio) {
              session.sendRealtimeInput({
                audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
              });
            }
            if (msg.text) {
              session.sendRealtimeInput({ text: String(msg.text) });
            }
            if (
              msg.image &&
              typeof msg.image === 'string' &&
              msg.image.length > 0 &&
              msg.image.length <= 2_500_000
            ) {
              const mime =
                msg.imageMimeType === 'image/png' || msg.imageMimeType === 'image/webp'
                  ? msg.imageMimeType
                  : 'image/jpeg';
              try {
                session.sendRealtimeInput({
                  video: { data: msg.image, mimeType: mime },
                });
              } catch {
                // Ignore unsupported frame gracefully so live audio continues
              }
            }
          } catch {
            // ignore malformed frame
          }
        });

        clientWs.on('close', () => {
          try {
            session.close();
          } catch {
            // ignore
          }
        });
      }
    } catch (err) {
      const parsed = formatGeminiError(err);
      recordNodeMetric(
        isTranscribe ? 'node-transcribe' : 'node-live-voice',
        0,
        'error',
        parsed.message,
      );
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: parsed.message }));
        clientWs.close();
      }
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Gameta server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
