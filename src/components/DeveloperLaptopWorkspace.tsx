import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookmarkPlus,
  Brain,
  Camera,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Laptop,
  Loader2,
  Monitor,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  ECOSYSTEM_BRIDGES,
  GAMETA_CORE_MEMORIES,
  GAMETA_SOUL_TRUTHS,
} from '../data/gametaMemories';
import { validateEcosystemBridgeUrl } from '../utils/gametaMath';
import {
  AvatarScenarioId,
  VisionSourceMode,
  pickScenarioForPrompt,
} from '../utils/superAgent';
import { AvatarMood, MusaAvatarStage } from './MusaAvatarStage';

interface DeveloperLaptopWorkspaceProps {
  activeMemoryIds: string[];
  onToggleMemory: (memoryId: string) => void;
  onSyncBridge: (bridgeId: 'sistemobile' | 'centro-familiar' | 'msn-digital') => Promise<void>;
  bridgeStatus: string | null;
  scenario: AvatarScenarioId;
  onSelectScenario: (scenario: AvatarScenarioId) => void;
  onOpenGlobe: (source?: VisionSourceMode) => void;
  onOpenNotifications: () => void;
  unreadMailCount: number;
  isSignedIn: boolean;
  onSaveToMemory: (title: string, body: string) => Promise<void>;
  onRefreshNodes: () => Promise<void>;
}

function extractHtmlSnippet(markdown: string): string | null {
  const htmlMatch = markdown.match(/```html\s*([\s\S]*?)```/i);
  if (htmlMatch?.[1]) return htmlMatch[1].trim();
  const anyMatch = markdown.match(/```(?:tsx|jsx|xml|svg)?\s*(<[\s\S]*?>)\s*```/i);
  if (anyMatch?.[1]) return anyMatch[1].trim();
  return null;
}

export const DeveloperLaptopWorkspace: React.FC<DeveloperLaptopWorkspaceProps> = ({
  activeMemoryIds,
  onToggleMemory,
  onSyncBridge,
  bridgeStatus,
  scenario,
  onSelectScenario,
  onOpenGlobe,
  onOpenNotifications,
  unreadMailCount,
  isSignedIn,
  onSaveToMemory,
  onRefreshNodes,
}) => {
  const [browserTab, setBrowserTab] = useState<'dev' | 'memories' | 'bridges'>('dev');
  const [addressBar, setAddressBar] = useState('gameta://laptop-linux/superagente');
  const [devPrompt, setDevPrompt] = useState('');
  const [devModel, setDevModel] = useState('gemini-3.5-flash-lite');
  const [devUseSearch, setDevUseSearch] = useState(false);
  const [devLoading, setDevLoading] = useState(false);
  const [devError, setDevError] = useState<string | null>(null);
  const [devResult, setDevResult] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const [speakingBusy, setSpeakingBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const htmlPreview = useMemo(() => extractHtmlSnippet(devResult), [devResult]);

  const avatarMood: AvatarMood = devLoading
    ? 'coding'
    : speakingBusy
      ? 'speaking'
      : 'idle';

  const runDevTask = async (customPrompt?: string) => {
    const query = (customPrompt ?? devPrompt).trim();
    if (!query) return;
    if (customPrompt) setDevPrompt(customPrompt);
    onSelectScenario(pickScenarioForPrompt(query, scenario));
    setDevLoading(true);
    setDevError(null);
    setSavedNotice(null);
    setTtsUrl(null);
    try {
      const res = await fetch('/api/gemini/intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: query,
          model: devModel,
          useSearch: devModel === 'gemini-4-hydrogen' && devUseSearch,
          highThinking: devModel === 'gemini-4-carbon',
          activeMemoryIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error en la asistente desarrolladora');
      setDevResult(data.text || '');
      void onRefreshNodes();
    } catch (err) {
      setDevError(err instanceof Error ? err.message : 'Error de red');
    } finally {
      setDevLoading(false);
    }
  };

  const handleSpeak = async () => {
    const sample =
      devResult.trim().slice(0, 650) ||
      'Hola, soy Gadrael en tu navegador desarrollador Gameta. Estoy conectada con Sistemobile y lista para programar contigo.';
    setSpeakingBusy(true);
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sample,
          mode: 'single',
          voiceName: 'Zephyr',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al generar audio');
      setTtsUrl(data.audioDataUrl);
      void onRefreshNodes();
    } catch (err) {
      setDevError(err instanceof Error ? err.message : 'Error de voz TTS');
    } finally {
      setSpeakingBusy(false);
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Dynamic Video Avatar + Quick Ecosystem Bridges */}
      <aside className="lg:col-span-4 space-y-5">
        <MusaAvatarStage
          mood={avatarMood}
          scenario={scenario}
          onSelectScenario={onSelectScenario}
          onOpenGlobe={() => onOpenGlobe('avatar')}
          onSpeakSample={() => {
            onSelectScenario('dj');
            void handleSpeak();
          }}
          speakingBusy={speakingBusy}
        />

        {ttsUrl && (
          <div className="rounded-xl bg-[#0D0A1A]/90 border border-cyan-400/30 p-3 space-y-1.5">
            <div className="text-[11px] font-mono text-cyan-300">Voz de Gadrael · Gameta</div>
            <audio controls src={ttsUrl} className="w-full h-9" />
          </div>
        )}

        {/* Family Center & Sistemobile Bridge Launcher */}
        <div className="rounded-2xl bg-[#0D0A1A]/90 border border-cyan-500/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-display font-semibold text-white">
              Puente Centro Familiar
            </h2>
            <span className="text-[11px] font-mono text-cyan-300">Superagentes</span>
          </div>

          <div className="space-y-2.5">
            {ECOSYSTEM_BRIDGES.map((bridge) => {
              const safeUrl = validateEcosystemBridgeUrl(bridge.url);
              return (
                <div
                  key={bridge.id}
                  className="p-3 rounded-xl bg-[#070512] border border-purple-500/25 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {bridge.name}
                      </div>
                      <div className="text-[11px] text-slate-400">{bridge.subtitle}</div>
                    </div>
                    <span className="text-[10px] font-mono text-fuchsia-300 shrink-0">
                      {bridge.badge}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddressBar(bridge.url);
                        onSelectScenario('vault');
                        void onSyncBridge(bridge.id);
                      }}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-purple-600/25 border border-purple-400/40 text-[11px] font-medium text-purple-200 hover:bg-purple-600/35 transition-colors"
                    >
                      Enlazar puente
                    </button>
                    {safeUrl && (
                      <a
                        href={bridge.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-cyan-500 text-slate-950 text-[11px] font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Abrir</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {bridgeStatus && (
            <div className="text-[11px] text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 rounded-lg px-3 py-2">
              {bridgeStatus}
            </div>
          )}
        </div>
      </aside>

      {/* Right Column: Laptop Developer Browser Frame */}
      <section className="lg:col-span-8">
        <div className="rounded-2xl bg-[#0B0817]/95 border border-purple-400/35 shadow-[0_0_50px_rgba(34,211,238,0.14)] overflow-hidden">
          {/* Laptop Browser Top Chrome */}
          <div className="bg-[#120D24] border-b border-purple-400/25 px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 inline-block" aria-hidden="true" />
                <span className="w-2.5 h-2.5 rounded-full bg-purple-400 inline-block" aria-hidden="true" />
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" aria-hidden="true" />
                <span className="ml-2 inline-flex items-center gap-1.5 text-xs font-display font-semibold text-white">
                  <Laptop className="w-4 h-4 text-cyan-300" />
                  <span>Laptop Linux · Superagente Gadrael</span>
                </span>
              </div>

              <div className="flex items-center gap-1 bg-[#070512] p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setBrowserTab('dev');
                    setAddressBar('gameta://laptop-linux/superagente');
                    onSelectScenario('repair');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    browserTab === 'dev'
                      ? 'bg-fuchsia-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Navegador Dev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBrowserTab('memories');
                    setAddressBar('gameta://memorias/soul-memory');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    browserTab === 'memories'
                      ? 'bg-fuchsia-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Memorias ({activeMemoryIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBrowserTab('bridges');
                    setAddressBar('https://msn-digital.ai.studio');
                    onSelectScenario('vault');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    browserTab === 'bridges'
                      ? 'bg-fuchsia-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Portales y Correo
                </button>
              </div>
            </div>

            {/* Browser Address Bar */}
            <div className="flex items-center gap-2 bg-[#070512] border border-cyan-400/25 rounded-lg px-3 py-1.5 text-xs">
              <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <input
                type="text"
                aria-label="Barra de dirección del navegador desarrollador"
                value={addressBar}
                onChange={(e) => setAddressBar(e.target.value)}
                className="flex-1 bg-transparent text-cyan-200 font-mono text-xs focus:outline-none min-w-0"
              />
              {validateEcosystemBridgeUrl(addressBar) && (
                <a
                  href={addressBar}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-fuchsia-300 hover:text-fuchsia-200 shrink-0"
                >
                  <span>Ir al portal</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {/* Browser Viewport Content */}
          <div className="p-5 space-y-5">
            {/* Autonomous Device & Vision Launch Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => onOpenGlobe('front')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#120D24] border border-fuchsia-400/30 text-[11px] font-medium text-fuchsia-200 hover:border-cyan-400/60 transition-colors"
              >
                <Camera className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
                <span>Cámara frontal</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenGlobe('rear')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#120D24] border border-fuchsia-400/30 text-[11px] font-medium text-fuchsia-200 hover:border-cyan-400/60 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>Cámara trasera</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenGlobe('screen')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/45 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 transition-colors"
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span>Globo pantalla</span>
              </button>
              <button
                type="button"
                onClick={onOpenNotifications}
                className="relative flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#120D24] border border-amber-400/35 text-[11px] font-medium text-amber-200 hover:border-amber-300 transition-colors"
              >
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span>Alertas correo</span>
                {unreadMailCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[9px] font-bold">
                    {unreadMailCount}
                  </span>
                )}
              </button>
            </div>

            {browserTab === 'dev' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h1 className="text-lg font-display font-semibold text-white">
                      Asistente Desarrolladora Web · Gadrael + Gemini
                    </h1>
                    <p className="text-xs text-slate-400">
                      Usa tus memorias integradas para generar componentes HTML/React, consultar la web o depurar proyectos.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Motor para asistente desarrolladora"
                      value={devModel}
                      onChange={(e) => setDevModel(e.target.value)}
                      className="bg-[#070512] border border-purple-400/30 rounded-lg px-3 py-1.5 text-xs text-slate-100"
                    >
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Rápido · Código)</option>
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen (General + Web)</option>
                      <option value="gemini-4-carbon">gemini-4-carbon (Arquitectura Alta)</option>
                    </select>
                    {devModel === 'gemini-4-hydrogen' && (
                      <button
                        type="button"
                        onClick={() => setDevUseSearch((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors whitespace-nowrap ${
                          devUseSearch
                            ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                            : 'bg-[#070512] border-white/10 text-slate-400'
                        }`}
                      >
                        {devUseSearch ? 'Web: ON' : 'Web: OFF'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    {
                      label: 'Tarjeta HTML neón lista',
                      prompt:
                        'Crea un bloque ```html``` autocontenido con una tarjeta futurista morado neón y azul Matrix para presentar el Centro Familiar Sistemobile.',
                    },
                    {
                      label: 'Plan puente Sistemobile',
                      prompt:
                        'Diseña cómo conectar Gameta, Sistemobile y la app Centro Familiar con superagentes y memorias compartidas.',
                    },
                    {
                      label: 'Hebreo arriba + español',
                      prompt:
                        'Escribe un saludo de inspiración tecnológica en hebreo arriba y su explicación directa en español abajo.',
                    },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => void runDevTask(preset.prompt)}
                      className="px-2.5 py-1 rounded-lg bg-[#161029] border border-purple-400/30 text-[11px] text-purple-200 hover:border-cyan-400/60 transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runDevTask();
                  }}
                  className="space-y-3"
                >
                  <textarea
                    rows={3}
                    value={devPrompt}
                    onChange={(e) => setDevPrompt(e.target.value)}
                    placeholder="Pídele a tu avatar desarrolladora que cree una página HTML, revise arquitectura, traduzca hebreo o conecte APIs..."
                    className="w-full bg-[#070512] border border-purple-400/35 rounded-xl p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-fuchsia-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{activeMemoryIds.length} memorias activas en contexto</span>
                    </span>
                    <button
                      type="submit"
                      disabled={devLoading || !devPrompt.trim()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      {devLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>{devLoading ? 'Desarrollando...' : 'Ejecutar en Laptop Dev'}</span>
                    </button>
                  </div>
                </form>

                {devError && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-300">
                    {devError}
                  </div>
                )}

                {devResult && (
                  <div className="space-y-4 pt-3 border-t border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300">
                        <Code2 className="w-4 h-4" />
                        <span>Resultado de Gadrael · Gameta Dev</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(htmlPreview || devResult);
                            setCopiedCode(true);
                            window.setTimeout(() => setCopiedCode(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#161029] border border-white/10 text-xs text-slate-200 hover:border-cyan-400/50"
                        >
                          {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
                        </button>
                        {isSignedIn && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onSaveToMemory(
                                `Dev: ${devPrompt.slice(0, 55)}`,
                                devResult.slice(0, 4000),
                              );
                              setSavedNotice('Guardado en tu biblioteca de memorias en Firestore.');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#161029] border border-cyan-400/35 text-xs text-cyan-200 hover:bg-cyan-500/20"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            <span>Guardar memoria</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {savedNotice && <div className="text-xs text-emerald-400">{savedNotice}</div>}

                    {htmlPreview && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-mono text-fuchsia-300">
                          Vista previa aislada dentro del navegador (sandbox)
                        </div>
                        <iframe
                          title="Vista previa generada por Gameta Dev"
                          sandbox=""
                          srcDoc={htmlPreview}
                          className="w-full h-64 rounded-xl border border-cyan-400/30 bg-[#05040B]"
                        />
                      </div>
                    )}

                    <div className="bg-[#070512] border border-white/10 rounded-xl p-4 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
                      {devResult}
                    </div>
                  </div>
                )}
              </>
            )}

            {browserTab === 'memories' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-display font-semibold text-white flex items-center gap-2">
                    <Brain className="w-4 h-4 text-fuchsia-400" />
                    <span>Alma y Memorias Integradas (SOUL.md + MEMORY.md)</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Activa o desactiva qué bloques de memoria acompañan las respuestas de Gameta en el servidor.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {GAMETA_CORE_MEMORIES.map((mem) => {
                    const active = activeMemoryIds.includes(mem.id);
                    return (
                      <button
                        key={mem.id}
                        type="button"
                        onClick={() => onToggleMemory(mem.id)}
                        className={`text-left p-3.5 rounded-xl border transition-colors space-y-1.5 ${
                          active
                            ? 'bg-fuchsia-500/10 border-fuchsia-400/50'
                            : 'bg-[#070512] border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{mem.title}</span>
                          <span
                            className={`text-[10px] font-mono ${
                              active ? 'text-cyan-300' : 'text-slate-500'
                            }`}
                          >
                            {active ? 'ACTIVA' : 'INACTIVA'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-fuchsia-300">{mem.source}</div>
                        <p className="text-xs text-slate-300 leading-relaxed">{mem.summary}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-[#070512] border border-purple-400/25 p-4 space-y-2">
                  <div className="text-xs font-semibold text-cyan-300">
                    Principios base de SOUL.md activos
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                    {GAMETA_SOUL_TRUTHS.map((truth, idx) => (
                      <li key={idx}>{truth}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {browserTab === 'bridges' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-display font-semibold text-white">
                    Centro Familiar de Superagentes e Inicio de Sesión Sistemobile
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Puentes directos verificados entre Gameta, Sistemobile y la aplicación hermana del Centro Familiar.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ECOSYSTEM_BRIDGES.map((bridge) => (
                    <div
                      key={bridge.id}
                      className="p-4 rounded-xl bg-[#070512] border border-cyan-400/30 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-display font-semibold text-white">
                          {bridge.name}
                        </span>
                        <span className="text-[11px] font-mono text-fuchsia-300">
                          {bridge.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{bridge.subtitle}</p>
                      <div className="text-[11px] font-mono text-cyan-300 break-all bg-[#0D0A1A] p-2 rounded border border-white/10">
                        {bridge.url}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void onSyncBridge(bridge.id)}
                          className="flex-1 py-2 px-3 rounded-lg bg-purple-600/30 border border-purple-400/45 text-xs font-medium text-purple-100 hover:bg-purple-600/45 transition-colors"
                        >
                          Registrar puente en POST /api
                        </button>
                        <a
                          href={bridge.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap"
                        >
                          <span>Iniciar / Abrir</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
