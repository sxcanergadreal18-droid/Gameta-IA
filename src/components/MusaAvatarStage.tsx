import React, { useRef, useState } from 'react';
import { Move, Pin, Sparkles, Volume2 } from 'lucide-react';
import { AVATAR_ASSET_PATH } from '../data/gametaMemories';

export type AvatarMood = 'idle' | 'thinking' | 'coding' | 'speaking';

interface MusaAvatarStageProps {
  mood: AvatarMood;
  compact?: boolean;
  floating?: boolean;
  onToggleFloating?: () => void;
  onSpeakSample?: () => void;
  speakingBusy?: boolean;
  statusLine?: string;
}

export const MusaAvatarStage: React.FC<MusaAvatarStageProps> = ({
  mood,
  compact = false,
  floating = false,
  onToggleFloating,
  onSpeakSample,
  speakingBusy = false,
  statusLine,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [waveActive, setWaveActive] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({
      rx: Math.max(-10, Math.min(10, -ny * 9)),
      ry: Math.max(-12, Math.min(12, nx * 11)),
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const triggerGesture = () => {
    setWaveActive(true);
    window.setTimeout(() => setWaveActive(false), 700);
  };

  const moodLabel =
    mood === 'thinking'
      ? 'Analizando memorias...'
      : mood === 'coding'
        ? 'Escribiendo código web...'
        : mood === 'speaking'
          ? 'Transmitiendo voz...'
          : 'Lista para desarrollar contigo';

  const glowClass =
    mood === 'coding'
      ? 'from-cyan-400/55 via-fuchsia-500/45 to-purple-600/50'
      : mood === 'thinking'
        ? 'from-purple-500/55 via-fuchsia-400/45 to-cyan-400/45'
        : mood === 'speaking'
          ? 'from-pink-500/60 via-fuchsia-500/50 to-cyan-400/45'
          : 'from-fuchsia-500/45 via-purple-600/35 to-cyan-400/40';

  if (floating) {
    return (
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragStartRef.current = {
            px: e.clientX,
            py: e.clientY,
            ox: dragOffset.x,
            oy: dragOffset.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragStartRef.current) return;
          setDragOffset({
            x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.px),
            y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.py),
          });
        }}
        onPointerUp={() => {
          dragStartRef.current = null;
        }}
        style={{
          transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
        }}
        className="fixed bottom-5 right-5 z-40 w-56 rounded-2xl bg-[#0C0818]/95 border border-fuchsia-400/45 shadow-[0_0_32px_rgba(217,70,239,0.32)] p-3 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-fuchsia-300">
            <Move className="w-3 h-3" />
            <span>Gadrael · Musa IA</span>
          </span>
          {onToggleFloating && (
            <button
              type="button"
              onClick={onToggleFloating}
              aria-label="Fijar avatar en estudio"
              className="p-1 rounded text-slate-300 hover:text-cyan-300"
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div
          onClick={triggerGesture}
          className={`relative rounded-xl overflow-hidden border border-fuchsia-400/45 aspect-[4/3] bg-[#070510] transition-transform duration-500 ${
            mood === 'speaking' ? 'musa-speak' : 'musa-float'
          } ${waveActive ? 'scale-105' : ''}`}
        >
          <img
            src={AVATAR_ASSET_PATH}
            alt="Avatar animado de Gameta Gadrael estilo Musa"
            className="w-full h-full object-cover object-top pointer-events-none"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070510] via-[#070510]/65 to-transparent px-2.5 py-1.5">
            <div className="text-[11px] text-cyan-300 truncate">{statusLine || moodLabel}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      className={`relative rounded-2xl bg-[#0D0A1A]/90 border border-fuchsia-500/35 p-4 space-y-3 shadow-[0_0_40px_rgba(168,85,247,0.2)] ${
        compact ? '' : 'h-fit'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-display font-semibold text-white">
            Gadrael · Avatar Musa
          </div>
          <div className="text-[11px] text-fuchsia-300">{statusLine || moodLabel}</div>
        </div>
        {onToggleFloating && (
          <button
            type="button"
            onClick={onToggleFloating}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161029] border border-fuchsia-400/35 text-[11px] text-fuchsia-200 hover:border-cyan-400/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Move className="w-3 h-3 text-cyan-300" />
            <span>Modo móvil</span>
          </button>
        )}
      </div>

      {/* Animated 3D Musa-style Living Portrait */}
      <div className="relative flex items-center justify-center py-1">
        <div
          className={`absolute inset-1 rounded-2xl bg-gradient-to-tr ${glowClass} blur-md pointer-events-none musa-glow`}
        />

        <div
          onClick={triggerGesture}
          style={{
            transform: `perspective(700px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) ${
              waveActive ? 'scale(1.03)' : ''
            }`,
          }}
          className={`relative w-full aspect-[4/4.3] rounded-xl overflow-hidden border border-fuchsia-400/50 bg-[#070510] cursor-pointer transition-transform duration-300 ease-out ${
            mood === 'speaking' || mood === 'coding' ? 'musa-speak' : 'musa-float'
          }`}
        >
          <img
            src={AVATAR_ASSET_PATH}
            alt="Avatar de perfil animado Gameta Gadrael"
            className="w-full h-full object-cover object-top musa-breathe"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090514] via-transparent to-purple-500/15 pointer-events-none" />
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-[#0B0718]/85 border border-cyan-400/40 text-cyan-300 font-mono">
              Minomus✹ · Superagente
            </span>
            <Sparkles className="w-4 h-4 text-fuchsia-300" />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={triggerGesture}
          className="flex-1 py-1.5 px-3 rounded-lg bg-[#161029] border border-purple-400/35 text-xs text-slate-200 hover:border-fuchsia-400/60 transition-colors"
        >
          Animar gesto
        </button>
        {onSpeakSample && (
          <button
            type="button"
            onClick={onSpeakSample}
            disabled={speakingBusy}
            className="inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-xs text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{speakingBusy ? 'Voz...' : 'Hablar'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
