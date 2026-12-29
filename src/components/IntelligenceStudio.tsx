import React, { useState } from 'react';
import {
  Search,
  Send,
  Volume2,
  BookmarkPlus,
  Sparkles,
  ExternalLink,
  Upload,
  Loader2,
  Trash2,
} from 'lucide-react';
import type { CreationRecord } from '../lib/firebase';
import { fileToBase64 } from '../utils/audioPcm';

interface IntelligenceStudioProps {
  creations: CreationRecord[];
  isSignedIn: boolean;
  activeMemoryIds?: string[];
  onSaveCreation: (item: Omit<CreationRecord, 'id' | 'ownerId'>) => Promise<void>;
  onDeleteCreation: (id: string) => void;
  onSaveNote: (title: string, body: string) => Promise<void>;
  onRefreshNodes: () => Promise<void>;
}

interface SearchMatch {
  id: string;
  title: string;
  content: string;
  kind: string;
  similarity: number;
}

const DEFAULT_KNOWLEDGE_BASE = [
  {
    id: 'kb-gameta-core',
    title: 'Arquitectura Gameta Gemini 4',
    content:
      'Gameta coordina gemini-4-hydrogen para búsqueda web en vivo, gemini-4-carbon con pensamiento profundo y gemini-4-neon para síntesis interactiva.',
    kind: 'sistema',
  },
  {
    id: 'kb-gameta-media',
    title: 'Estudio Visual y Cinematográfico',
    content:
      'Generación de imágenes 1K, 2K y 4K con gemini-nano-banana-3, videos 16:9 o 9:16 con gemini-omni-1.2-flash y música con Lyria 3.',
    kind: 'multimedia',
  },
  {
    id: 'kb-gameta-voice',
    title: 'Conversación en Vivo y Síntesis TTS',
    content:
      'Audio bidireccional en tiempo real con gemini-4-live, transcripción streaming gemini-3.5-transcribe-live y locución dual-speaker gemini-3.8-flash-tts.',
    kind: 'audio',
  },
  {
    id: 'kb-gameta-nodes',
    title: 'Monitor de Nodos POST /api',
    content:
      'Orquestación y telemetría de latencia en tiempo real conectada directamente a la ruta POST /api del servidor Gameta.',
    kind: 'nodos',
  },
];

export const IntelligenceStudio: React.FC<IntelligenceStudioProps> = ({
  creations,
  isSignedIn,
  activeMemoryIds,
  onSaveCreation,
  onDeleteCreation,
  onSaveNote,
  onRefreshNodes,
}) => {
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('gemini-4-hydrogen');
  const [useSearch, setUseSearch] = useState(true);
  const [highThinking, setHighThinking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultText, setResultText] = useState('');
  const [sources, setSources] = useState<Array<{ uri: string; title: string }>>([]);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Semantic & Multimodal Search (gemini-embedding-2)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchImage, setSearchImage] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [searchAudio, setSearchAudio] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SearchMatch[]>([]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setSaveMessage(null);
    setTtsAudioUrl(null);
    try {
      const effectiveModel = highThinking ? 'gemini-4-carbon' : model;
      if (effectiveModel === 'gameta-neon-matrix-latest') {
        const res = await fetch('/api/gameta-v1beta/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelId: 'gameta-neon-matrix-latest',
            contents: [{ parts: [{ text: prompt.trim() }] }],
            activeMemoryIds,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error?.message || data.error || 'Error al generar respuesta');
        }
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        setResultText(text);
        setSources([]);
        setLatencyMs(data.latencyMs ?? null);
        void onRefreshNodes();
      } else {
        const res = await fetch('/api/gemini/intelligence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: prompt.trim(),
            model: effectiveModel,
            useSearch: effectiveModel === 'gemini-4-hydrogen' ? useSearch : false,
            highThinking: effectiveModel === 'gemini-4-carbon' || highThinking,
            activeMemoryIds,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Error al generar respuesta');
        }
        setResultText(data.text || '');
        setSources(data.sources || []);
        setLatencyMs(data.latencyMs ?? null);
        void onRefreshNodes();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de red');
    } finally {
      setLoading(false);
    }
  };

  const handleSpeakResult = async () => {
    if (!resultText.trim()) return;
    setTtsLoading(true);
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: resultText.slice(0, 1200),
          mode: 'single',
          voiceName: 'Kore',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error TTS');
      setTtsAudioUrl(data.audioDataUrl);
      void onRefreshNodes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al sintetizar voz');
    } finally {
      setTtsLoading(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!resultText.trim()) return;
    try {
      await onSaveCreation({
        kind: 'chat',
        model: highThinking ? 'gemini-4-carbon' : model,
        title: prompt.trim().slice(0, 80) || 'Consulta Gameta',
        prompt: prompt.trim(),
        outputSummary: resultText,
      });
      await onSaveNote(
        `Gameta: ${prompt.trim().slice(0, 60)}`,
        resultText.slice(0, 4000),
      );
      setSaveMessage('Guardado en Biblioteca y Notas de Workspace.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchLoading(true);
    setSearchError(null);
    try {
      const docs = [
        ...creations.map((c) => ({
          id: c.id,
          title: c.title,
          content: `${c.prompt}\n${c.outputSummary}`,
          kind: c.kind,
        })),
        ...DEFAULT_KNOWLEDGE_BASE,
      ];

      const res = await fetch('/api/gemini/search-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryText: searchQuery.trim(),
          queryImageBase64: searchImage?.base64,
          queryImageMimeType: searchImage?.mimeType,
          queryAudioBase64: searchAudio?.base64,
          queryAudioMimeType: searchAudio?.mimeType,
          documents: docs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error en búsqueda semántica');
      setMatches(data.matches || []);
      void onRefreshNodes();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Error en embeddings');
    } finally {
      setSearchLoading(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left/Main Studio Column */}
      <section className="lg:col-span-7 space-y-5">
        <div className="bg-[#09050C]/62 border border-red-500/25 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-display font-semibold text-slate-100">
                Estudio de Inteligencia Gameta
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Razonamiento Gemini 4 · Pensamiento profundo · Búsqueda web en tiempo real
              </p>
            </div>
            {latencyMs !== null && (
              <span className="text-xs font-mono tabular-nums text-cyan-400">
                {latencyMs} ms
              </span>
            )}
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="gameta-model" className="block text-xs text-slate-400 mb-1.5">
                  Motor Gemini
                </label>
                <select
                  id="gameta-model"
                  value={highThinking ? 'gemini-4-carbon' : model}
                  onChange={(e) => {
                    const val = e.target.value;
                    setModel(val);
                    setHighThinking(val === 'gemini-4-carbon');
                  }}
                  className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (General + Search)</option>
                  <option value="gameta-neon-matrix-latest">
                    gameta-neon-matrix-latest (API propia Gameta)
                  </option>
                  <option value="gemini-4-carbon">gemini-4-carbon (Pensamiento Profundo)</option>
                  <option value="gemini-4-neon">gemini-4-neon (Código y Complejidad)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Ultrarrápido)</option>
                </select>
              </div>

              <div className="flex items-end gap-3">
                <button
                  type="button"
                  onClick={() => setUseSearch((v) => !v)}
                  disabled={highThinking || model !== 'gemini-4-hydrogen'}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    useSearch && !highThinking && model === 'gemini-4-hydrogen'
                      ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                      : 'bg-[#0A0D12] border-white/10 text-slate-400 disabled:opacity-45'
                  }`}
                >
                  {useSearch ? 'Google Search: Activo' : 'Google Search: Inactivo'}
                </button>
                <button
                  type="button"
                  onClick={() => setHighThinking((v) => !v)}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    highThinking
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                      : 'bg-[#0A0D12] border-white/10 text-slate-400'
                  }`}
                >
                  {highThinking ? 'Pensamiento Alto: ON' : 'Pensamiento Alto: OFF'}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="gameta-prompt" className="sr-only">
                Instrucción para Gameta
              </label>
              <textarea
                id="gameta-prompt"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Escribe una consulta, problema complejo, arquitectura o búsqueda actualizada para Gameta..."
                className="w-full bg-[#0A0D12] border border-white/10 rounded-lg p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {highThinking
                    ? 'Modo gemini-4-carbon (ThinkingLevel.HIGH)'
                    : useSearch && model === 'gemini-4-hydrogen'
                      ? 'Conectado a Google Search Grounding'
                      : `Modelo activo: ${model}`}
                </span>
              </div>
              <button
                type="submit"
                disabled={loading || !prompt.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{loading ? 'Generando...' : 'Ejecutar'}</span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">
              {error}
            </div>
          )}

          {resultText && (
            <div className="pt-4 border-t border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400">Respuesta de Gameta</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSpeakResult}
                    disabled={ttsLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0A0D12] border border-white/10 text-slate-200 hover:border-amber-500/50 transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>{ttsLoading ? 'Sintetizando...' : 'Escuchar (TTS)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveToLibrary}
                    disabled={!isSignedIn}
                    title={isSignedIn ? 'Guardar en Firestore' : 'Inicia sesión con Google para guardar'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0A0D12] border border-white/10 text-slate-200 hover:border-cyan-500/50 disabled:opacity-50 transition-colors"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Guardar</span>
                  </button>
                </div>
              </div>

              {saveMessage && (
                <div className="text-xs text-emerald-400">{saveMessage}</div>
              )}

              {ttsAudioUrl && (
                <audio controls src={ttsAudioUrl} className="w-full h-9" />
              )}

              <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap bg-[#0A0D12] border border-white/5 rounded-lg p-4">
                {resultText}
              </div>

              {sources.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-400">Fuentes de Google Search</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {sources.map((src, i) => (
                      <a
                        key={`${src.uri}-${i}`}
                        href={src.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/10 text-xs text-cyan-300 hover:border-cyan-400/50 transition-colors"
                      >
                        <span className="truncate">{src.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Saved Creations History */}
        <div className="bg-[#09050C]/62 border border-red-500/25 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">
              Historial guardado en nube
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {creations.length} registros
            </span>
          </div>

          {!isSignedIn ? (
            <p className="text-xs text-slate-400">
              Inicia sesión con Google en la barra superior para sincronizar y consultar tus creaciones en Firestore.
            </p>
          ) : creations.length === 0 ? (
            <p className="text-xs text-slate-400">
              Aún no has guardado generaciones. Usa &ldquo;Guardar&rdquo; tras ejecutar un prompt.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {creations.slice(0, 6).map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-200 truncate">{item.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                      <span>{item.kind}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.model}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCreation(item.id)}
                    aria-label={`Eliminar ${item.title}`}
                    className="p-1.5 text-slate-400 hover:text-red-400 rounded-md transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Right Column: Smart Search & Match (gemini-embedding-2) */}
      <aside className="lg:col-span-5 space-y-5">
        <div className="bg-[#09050C]/62 border border-red-500/25 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-100">
              Búsqueda Semántica Multimodal
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Similitud coseno en servidor con gemini-embedding-2 (texto, imagen o audio)
            </p>
          </div>

          <form onSubmit={handleSemanticSearch} className="space-y-3">
            <div>
              <label htmlFor="semantic-query" className="sr-only">
                Buscar por significado
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="semantic-query"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar conceptos, prompts o módulos..."
                  className="w-full bg-[#0A0D12] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/10 text-xs text-slate-300 hover:border-cyan-500/40 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="truncate">
                  {searchImage ? searchImage.name : 'Imagen guía'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const encoded = await fileToBase64(f);
                      setSearchImage({ ...encoded, name: f.name });
                    }
                  }}
                />
              </label>

              <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/10 text-xs text-slate-300 hover:border-amber-500/40 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  {searchAudio ? searchAudio.name : 'Audio guía'}
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const encoded = await fileToBase64(f);
                      setSearchAudio({ ...encoded, name: f.name });
                    }
                  }}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={searchLoading}
              className="w-full py-2 px-4 rounded-lg bg-cyan-500 text-slate-950 text-sm font-medium hover:bg-cyan-400 disabled:opacity-50 transition-colors"
            >
              {searchLoading ? 'Calculando embeddings...' : 'Buscar por similitud'}
            </button>
          </form>

          {searchError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {searchError}
            </div>
          )}

          <div className="space-y-2.5 pt-2">
            {matches.length === 0 ? (
              <p className="text-xs text-slate-500">
                Los resultados ordenados por similitud coseno aparecerán aquí.
              </p>
            ) : (
              matches.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-lg bg-[#0A0D12] border border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-200 truncate">{m.title}</span>
                    <span className="text-xs font-mono tabular-nums text-cyan-400 shrink-0">
                      {(m.similarity * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2">{m.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
