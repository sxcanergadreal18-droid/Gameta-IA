import React, { useEffect, useRef, useState } from 'react';
import { Globe2, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { AVATAR_ASSET_PATH } from '../data/gametaMemories';
import {
  AVATAR_SCENARIO_LIST,
  AVATAR_SCENARIOS,
  AvatarScenarioId,
} from '../utils/superAgent';

export type AvatarMood = 'idle' | 'thinking' | 'coding' | 'speaking';

interface MusaAvatarStageProps {
  mood: AvatarMood;
  scenario: AvatarScenarioId;
  onSelectScenario: (scenario: AvatarScenarioId) => void;
  onOpenGlobe?: () => void;
  onSpeakSample?: () => void;
  speakingBusy?: boolean;
  statusLine?: string;
}

export const MusaAvatarStage: React.FC<MusaAvatarStageProps> = ({
  mood,
  scenario,
  onSelectScenario,
  onOpenGlobe,
  onSpeakSample,
  speakingBusy = false,
  statusLine,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [videoMuted, setVideoMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const activeSpec = AVATAR_SCENARIOS[scenario];

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = videoMuted;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay fallback handled silently while keeping poster visible
      });
    }
  }, [scenario, videoMuted]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({
      rx: Math.max(-8, Math.min(8, -ny * 7)),
      ry: Math.max(-10, Math.min(10, nx * 9)),
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const moodLabel =
    mood === 'thinking'
      ? 'Analizando memorias...'
      : mood === 'coding'
        ? 'Programando en Laptop Linux...'
        : mood === 'speaking'
          ? 'Transmitiendo voz en vivo...'
          : activeSpec.subtitle;

  const glowClass =
    scenario === 'dj'
      ? 'from-cyan-400/55 via-fuchsia-500/45 to-blue-600/50'
      : scenario === 'rap'
        ? 'from-rose-500/55 via-fuchsia-500/45 to-amber-500/40'
        : scenario === 'vault'
          ? 'from-amber-500/55 via-red-600/45 to-purple-600/45'
          : 'from-fuchsia-500/45 via-purple-600/35 to-cyan-400/40';

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      className="relative rounded-2xl bg-[#0D0A1A]/90 border border-fuchsia-500/35 p-4 space-y-3 shadow-[0_0_40px_rgba(168,85,247,0.2)] h-fit"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-display font-semibold text-white truncate">
            Gadrael · {activeSpec.label}
          </div>
          <div className="text-[11px] text-fuchsia-300 truncate">{statusLine || moodLabel}</div>
        </div>
        {onOpenGlobe && (
          <button
            type="button"
            onClick={onOpenGlobe}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/30 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>Modo Globo</span>
          </button>
        )}
      </div>

      {/* Dynamic Scenario Video Avatar */}
      <div className="relative flex items-center justify-center py-0.5">
        <div
          className={`absolute inset-1 rounded-2xl bg-gradient-to-tr ${glowClass} blur-md pointer-events-none musa-glow`}
        />

        <div
          style={{
            transform: `perspective(760px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
          className={`relative w-full aspect-square rounded-xl overflow-hidden border border-fuchsia-400/50 bg-[#070510] transition-transform duration-300 ease-out ${
            mood === 'speaking' || mood === 'coding' ? 'musa-speak' : ''
          }`}
        >
          <video
            key={activeSpec.videoUrl}
            ref={videoRef}
            src={activeSpec.videoUrl}
            poster={AVATAR_ASSET_PATH}
            data-testid="avatar-scenario-video"
            data-scenario={scenario}
            autoPlay
            loop
            muted={videoMuted}
            playsInline
            preload="auto"
            className="w-full h-full object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090514]/90 via-transparent to-purple-500/10 pointer-events-none" />

          <button
            type="button"
            onClick={() => setVideoMuted((m) => !m)}
            aria-label={videoMuted ? 'Activar sonido del video avatar' : 'Silenciar video avatar'}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-[#0B0718]/80 border border-white/15 text-slate-200 hover:text-cyan-300 hover:border-cyan-400/50 transition-colors"
          >
            {videoMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-300" />}
          </button>

          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] pointer-events-none">
            <span className="px-2 py-0.5 rounded bg-[#0B0718]/85 border border-cyan-400/40 text-cyan-300 font-mono">
              {activeSpec.badge} · En acción
            </span>
            <Sparkles className="w-4 h-4 text-fuchsia-300" />
          </div>
        </div>
      </div>

      {/* Scenario Switcher Strip */}
      <div
        role="group"
        aria-label="Escenarios del avatar Gadrael"
        className="grid grid-cols-4 gap-1.5"
      >
        {AVATAR_SCENARIO_LIST.map((item) => {
          const active = item.id === scenario;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectScenario(item.id)}
              className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap truncate ${
                active
                  ? 'bg-fuchsia-500/25 border-fuchsia-400 text-white'
                  : 'bg-[#120D24] border-white/10 text-slate-300 hover:border-cyan-400/45 hover:text-cyan-200'
              }`}
            >
              {item.shortLabel}
            </button>
          );
        })}
      </div>

      {onSpeakSample && (
        <button
          type="button"
          onClick={onSpeakSample}
          disabled={speakingBusy}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 transition-colors"
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>{speakingBusy ? 'Generando voz...' : 'Escuchar saludo de Gadrael'}</span>
        </button>
      )}
    </div>
  );
};
