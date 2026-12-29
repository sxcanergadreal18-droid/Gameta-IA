import React, { useState } from 'react';
import {
  Activity,
  RefreshCw,
  Send,
  Video,
  StickyNote,
  ExternalLink,
  Trash2,
  Pin,
  CheckCircle2,
  AlertCircle,
  Terminal,
  Copy,
  Check,
} from 'lucide-react';
import { GAMETA_CUSTOM_MODELS, type NodeRegistryEntry } from '../utils/gametaMath';
import type { KeepNoteRecord } from '../lib/firebase';
import { getAccessToken } from '../lib/firebase';

interface MeetSpace {
  name: string;
  meetingUri: string;
  meetingCode: string;
}

interface NodeMonitorWorkspaceProps {
  nodes: NodeRegistryEntry[];
  apiKeyConfigured: boolean;
  gametaApiKeyConfigured: boolean;
  lastApiResponse: Record<string, unknown> | null;
  onSyncNodes: () => Promise<void>;
  onPingNode: (nodeId: string) => Promise<void>;
  onDispatchNode: (nodeId: string, prompt: string) => Promise<void>;
  isSignedIn: boolean;
  notes: KeepNoteRecord[];
  onCreateNote: (note: Omit<KeepNoteRecord, 'id' | 'ownerId'>) => Promise<void>;
  onRequestTogglePin: (note: KeepNoteRecord) => void;
  onRequestDeleteNote: (note: KeepNoteRecord) => void;
  onRequestCreateMeet: (callback: (space: MeetSpace) => void) => void;
}

export const NodeMonitorWorkspace: React.FC<NodeMonitorWorkspaceProps> = ({
  nodes,
  apiKeyConfigured,
  gametaApiKeyConfigured,
  lastApiResponse,
  onSyncNodes,
  onPingNode,
  onDispatchNode,
  isSignedIn,
  notes,
  onCreateNote,
  onRequestTogglePin,
  onRequestDeleteNote,
  onRequestCreateMeet,
}) => {
  const [selectedNode, setSelectedNode] = useState('node-hydrogen');
  const [dispatchPrompt, setDispatchPrompt] = useState('');
  const [dispatching, setDispatching] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Meet state
  const [meetSpaces, setMeetSpaces] = useState<MeetSpace[]>([]);
  const [meetError, setMeetError] = useState<string | null>(null);

  // Keep Notes state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteCategory, setNoteCategory] = useState<KeepNoteRecord['category']>('prompt');
  const [keepApiStatus, setKeepApiStatus] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  // Gameta Custom v1beta API Tester
  const [gametaModelId, setGametaModelId] = useState('gameta-neon-matrix-latest');
  const [gametaPrompt, setGametaPrompt] = useState('Explain how AI works in a few words');
  const [gametaRunning, setGametaRunning] = useState(false);
  const [gametaApiOutput, setGametaApiOutput] = useState<Record<string, unknown> | null>(null);
  const [gametaApiError, setGametaApiError] = useState<string | null>(null);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncNodes();
    } finally {
      setSyncing(false);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchPrompt.trim()) return;
    setDispatching(true);
    try {
      await onDispatchNode(selectedNode, dispatchPrompt.trim());
      setDispatchPrompt('');
    } finally {
      setDispatching(false);
    }
  };

  const handleSyncKeepEnterprise = async () => {
    setKeepApiStatus(null);
    const token = getAccessToken();
    if (!token) {
      setKeepApiStatus(
        'Inicia sesión con Google para consultar la API de Google Keep (requiere cuenta Workspace empresarial con delegación de dominio; las notas locales se sincronizan en Firestore).',
      );
      return;
    }
    try {
      const res = await fetch('https://keep.googleapis.com/v1/notes', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setKeepApiStatus(
          `Google Keep API devolvió estado ${res.status} (solo cuentas Google Workspace con delegación empresarial autorizan keep.googleapis.com). Tus notas están respaldadas en Firestore.`,
        );
        return;
      }
      const data = await res.json();
      setKeepApiStatus(`Conectado a Google Keep: ${(data.notes || []).length} notas recuperadas.`);
    } catch {
      setKeepApiStatus('No se pudo conectar con keep.googleapis.com; usando respaldo Firestore.');
    }
  };

  const handleRunGametaV1Beta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gametaPrompt.trim()) return;
    setGametaRunning(true);
    setGametaApiError(null);
    try {
      const res = await fetch('/api/gameta-v1beta/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelId: gametaModelId,
          contents: [{ parts: [{ text: gametaPrompt.trim() }] }],
        }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        const errObj = data.error as { message?: string } | string | undefined;
        const msg = typeof errObj === 'string' ? errObj : errObj?.message;
        throw new Error(msg || 'Error al invocar la API propia de Gameta');
      }
      setGametaApiOutput(data);
      void onSyncNodes();
    } catch (err) {
      setGametaApiError(err instanceof Error ? err.message : 'Error de red');
    } finally {
      setGametaRunning(false);
    }
  };

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://tu-servidor-gameta';
  const curlSnippet = `curl "${originUrl}/v1beta/models/${gametaModelId}:generateContent" \\\n  -H 'Content-Type: application/json' \\\n  -H "x-goog-api-key: $GAMETA_API_KEY" \\\n  -X POST \\\n  -d '{"contents": [{"parts":[{"text": "${gametaPrompt.replace(/"/g, '\\"')}"}]}]}'`;

  const handleSaveNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoteError(null);
    if (!noteTitle.trim() || !noteBody.trim()) {
      setNoteError('Completa título y contenido para guardar la nota.');
      return;
    }
    try {
      await onCreateNote({
        title: noteTitle.trim(),
        body: noteBody.trim(),
        category: noteCategory,
        pinned: false,
      });
      setNoteTitle('');
      setNoteBody('');
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'No se pudo guardar la nota.');
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Node Monitor Section connected to POST /api */}
      <section className="bg-[#121720] border border-white/10 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-display font-semibold text-slate-100">
              Monitor de Nodos · Ruta POST /api
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Telemetría en vivo, latencia y despacho directo hacia el servidor Gameta en POST /api
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-mono text-slate-400 whitespace-nowrap">
              Clave Gemini: {apiKeyConfigured ? 'Configurada' : 'Pendiente en Secrets'}
            </span>
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Sincronizar nodos (POST /api)</span>
            </button>
          </div>
        </div>

        {/* Mobile Node Cards (visible below md) */}
        <div className="md:hidden space-y-2.5">
          {nodes.map((n) => (
            <div
              key={n.id}
              className={`p-3 rounded-lg border border-white/10 bg-[#0A0D12] space-y-2 ${
                selectedNode === n.id ? 'border-amber-500/50' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100">{n.label}</div>
                  <div className="text-[11px] font-mono text-cyan-300 truncate">{n.model}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNode(n.id);
                    void onPingNode(n.id);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#121720] border border-white/10 text-xs text-slate-200 hover:border-amber-500/50 shrink-0"
                >
                  <Activity className="w-3 h-3 text-amber-400" />
                  <span>Ping</span>
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span
                  className={
                    n.status === 'error'
                      ? 'text-red-400'
                      : n.status === 'busy'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                  }
                >
                  {n.status === 'error' ? 'Error' : n.status === 'busy' ? 'Ocupado' : 'Activo'}
                </span>
                <span className="font-mono tabular-nums">
                  {n.latencyMs} ms · {n.requestsCount} req
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Node Table (md and up) */}
        <div className="hidden md:block overflow-x-auto border border-white/10 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0A0D12] text-slate-400 border-b border-white/10">
                <th className="py-2.5 px-3 font-medium">Nodo</th>
                <th className="py-2.5 px-3 font-medium">Modelo Gemini</th>
                <th className="py-2.5 px-3 font-medium">Estado</th>
                <th className="py-2.5 px-3 font-medium text-right">Latencia</th>
                <th className="py-2.5 px-3 font-medium text-right">Peticiones</th>
                <th className="py-2.5 px-3 font-medium text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {nodes.map((n) => (
                <tr
                  key={n.id}
                  className={`hover:bg-white/[0.02] transition-colors ${
                    selectedNode === n.id ? 'bg-amber-500/[0.06]' : ''
                  }`}
                >
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-200">{n.label}</div>
                    <div className="text-[11px] text-slate-400">{n.capability}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-cyan-300">{n.model}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        n.status === 'error'
                          ? 'text-red-400'
                          : n.status === 'busy'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {n.status === 'error' ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {n.status === 'error' ? 'Error' : n.status === 'busy' ? 'Ocupado' : 'Activo'}
                      </span>
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                    {n.latencyMs} ms
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                    {n.requestsCount}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedNode(n.id);
                          void onPingNode(n.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0A0D12] border border-white/10 text-slate-200 hover:border-amber-500/50 transition-colors"
                      >
                        <Activity className="w-3 h-3 text-amber-400" />
                        <span>Ping</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Dispatch Prompt directly via POST /api */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
          <form onSubmit={handleDispatch} className="lg:col-span-6 space-y-2.5">
            <div className="text-xs font-medium text-slate-300">
              Despachar prueba directa a POST /api
            </div>
            <select
              aria-label="Seleccionar nodo destino"
              value={selectedNode}
              onChange={(e) => setSelectedNode(e.target.value)}
              className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label} ({n.model})
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="text"
                value={dispatchPrompt}
                onChange={(e) => setDispatchPrompt(e.target.value)}
                placeholder="Prompt de prueba para el nodo..."
                className="flex-1 min-w-0 bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100"
              />
              <button
                type="submit"
                disabled={dispatching || !dispatchPrompt.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-medium hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{dispatching ? 'Enviando...' : 'Enviar'}</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-6 bg-[#0A0D12] border border-white/10 rounded-lg p-3">
            <div className="text-[11px] font-mono text-slate-400 mb-1">
              Última respuesta de POST /api
            </div>
            <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto max-h-28">
              {lastApiResponse
                ? JSON.stringify(lastApiResponse, null, 2)
                : 'Pulsa "Sincronizar nodos (POST /api)" o "Ping" para inspeccionar.'}
            </pre>
          </div>
        </div>
      </section>

      {/* Google Meet & Google Keep Workspace Integration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Meet */}
        <section className="bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Google Meet · Salas de Colaboración
              </h2>
              <p className="text-xs text-slate-400">
                Crea espacios de reunión en vivo mediante Google Meet API
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMeetError(null);
                onRequestCreateMeet((space) => {
                  setMeetSpaces((prev) => [space, ...prev]);
                });
              }}
              disabled={!isSignedIn}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-medium hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Crear sala Meet</span>
            </button>
          </div>

          {!isSignedIn && (
            <p className="text-xs text-slate-400">
              Inicia sesión con Google en la barra superior para crear reuniones en Google Meet con tu cuenta.
            </p>
          )}

          {meetError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {meetError}
            </div>
          )}

          <div className="space-y-2.5">
            {meetSpaces.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#0A0D12] border border-white/5 text-xs text-slate-500">
                Las salas creadas en esta sesión aparecerán aquí con enlace directo a Google Meet.
              </div>
            ) : (
              meetSpaces.map((sp) => (
                <div
                  key={sp.name}
                  className="p-3 rounded-lg bg-[#0A0D12] border border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-slate-200 truncate">{sp.meetingCode}</div>
                    <div className="text-[11px] text-slate-400 truncate">{sp.meetingUri}</div>
                  </div>
                  <a
                    href={sp.meetingUri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-cyan-500/15 text-cyan-300 text-xs font-medium hover:bg-cyan-500/25 shrink-0"
                  >
                    <span>Unirse</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Google Keep & Workspace Notes */}
        <section className="bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Google Keep y Notas de Estudio
              </h2>
              <p className="text-xs text-slate-400">
                Notas persistentes en Firestore con sincronización Keep Enterprise
              </p>
            </div>
            <button
              type="button"
              onClick={handleSyncKeepEnterprise}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0D12] border border-white/10 text-xs text-slate-200 hover:border-amber-500/40 whitespace-nowrap shrink-0"
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-400" />
              <span>Consultar Keep API</span>
            </button>
          </div>

          {keepApiStatus && (
            <div className="p-3 rounded-lg bg-[#0A0D12] border border-white/10 text-xs text-slate-300">
              {keepApiStatus}
            </div>
          )}

          <form onSubmit={handleSaveNoteSubmit} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Título de la nota"
                className="sm:col-span-2 bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100"
              />
              <select
                aria-label="Categoría de nota"
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as KeepNoteRecord['category'])}
                className="bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                <option value="prompt">Prompt</option>
                <option value="meeting">Reunión</option>
                <option value="node">Nodos</option>
                <option value="research">Investigación</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Contenido o resumen de sesión..."
                className="flex-1 bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100"
              />
              <button
                type="submit"
                disabled={!isSignedIn}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-medium hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
              >
                Guardar nota
              </button>
            </div>
            {noteError && <div className="text-xs text-red-400">{noteError}</div>}
          </form>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {notes.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isSignedIn
                  ? 'Aún no tienes notas guardadas.'
                  : 'Inicia sesión con Google para guardar y administrar tus notas.'}
              </p>
            ) : (
              notes.map((note) => (
                <div
                  key={note.id}
                  className="p-3 rounded-lg bg-[#0A0D12] border border-white/10 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200 flex items-center gap-2">
                      <span>{note.title}</span>
                      <span className="text-[11px] text-slate-500 font-normal">
                        · {note.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 break-words">{note.body}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRequestTogglePin(note)}
                      aria-label={note.pinned ? `Desfijar ${note.title}` : `Fijar ${note.title}`}
                      className={`p-1.5 rounded hover:bg-white/5 ${
                        note.pinned ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteNote(note)}
                      aria-label={`Eliminar ${note.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-white/5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Gameta Own APIs (gameta-skills + /v1beta/models/:model:generateContent) */}
      <section className="bg-[#121720] border border-white/10 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-100">
              APIs Propias de Gameta · gameta-skills v2.11.0
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Endpoint REST compatible en /v1beta/models/gameta-neon-matrix-latest:generateContent y manifiesto en GET /api/skills
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            <span className="text-slate-400 whitespace-nowrap">
              GAMETA_API_KEY: {gametaApiKeyConfigured ? 'Configurada en Secrets' : 'Pendiente en Secrets'}
            </span>
            <span className="text-cyan-400 whitespace-nowrap">gameta-api-dev</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-3">
            <div className="bg-[#0A0D12] border border-white/10 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Terminal className="w-3.5 h-3.5 text-amber-400" />
                  <span>Skill CLI &amp; Endpoint REST Real</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(curlSnippet);
                    setCopiedCurl(true);
                    window.setTimeout(() => setCopiedCurl(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#121720] border border-white/10 text-[11px] text-slate-300 hover:border-amber-500/40"
                >
                  {copiedCurl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCurl ? 'Copiado' : 'Copiar cURL'}</span>
                </button>
              </div>
              <div className="text-[11px] font-mono text-cyan-300 break-all">
                npx skills add sistemobile-gameta/gameta-skills --skill gameta-api-dev
              </div>
              <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto whitespace-pre pt-1 border-t border-white/10">
                {curlSnippet}
              </pre>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {Object.values(GAMETA_CUSTOM_MODELS).map((m) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-lg bg-[#0A0D12] border border-white/10 space-y-0.5"
                >
                  <div className="font-mono text-[11px] text-amber-400 truncate">{m.id}</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Motor: {m.underlyingGeminiModel}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <form onSubmit={handleRunGametaV1Beta} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label htmlFor="gameta-api-model" className="block text-[11px] text-slate-400 mb-1">
                    Modelo Gameta v1beta
                  </label>
                  <select
                    id="gameta-api-model"
                    value={gametaModelId}
                    onChange={(e) => setGametaModelId(e.target.value)}
                    className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100"
                  >
                    {Object.values(GAMETA_CUSTOM_MODELS).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={gametaRunning || !gametaPrompt.trim()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-medium hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{gametaRunning ? 'Ejecutando v1beta...' : 'Probar API v1beta'}</span>
                  </button>
                </div>
              </div>

              <input
                type="text"
                aria-label="Prompt para API v1beta de Gameta"
                value={gametaPrompt}
                onChange={(e) => setGametaPrompt(e.target.value)}
                placeholder="Explain how AI works in a few words"
                className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100"
              />
            </form>

            {gametaApiError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {gametaApiError}
              </div>
            )}

            <div className="bg-[#0A0D12] border border-white/10 rounded-lg p-3">
              <div className="text-[11px] font-mono text-slate-400 mb-1">
                Respuesta JSON (:generateContent)
              </div>
              <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto max-h-40 whitespace-pre-wrap">
                {gametaApiOutput
                  ? JSON.stringify(gametaApiOutput, null, 2)
                  : 'Pulsa "Probar API v1beta" para ejecutar /api/gameta-v1beta/generate en vivo.'}
              </pre>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
