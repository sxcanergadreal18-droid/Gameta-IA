import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  Globe2,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  PictureInPicture2,
  RefreshCw,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import { AVATAR_ASSET_PATH } from '../data/gametaMemories';
import {
  AVATAR_SCENARIOS,
  AvatarScenarioId,
  VisionSourceMode,
} from '../utils/superAgent';
import { base64PcmToFloat32, pcmToBase64 } from '../utils/audioPcm';

interface SuperAgentGlobeProps {
  open: boolean;
  expanded: boolean;
  scenario: AvatarScenarioId;
  activeMemoryIds: string[];
  initialSource?: VisionSourceMode;
  onToggleExpand: () => void;
  onClose: () => void;
  onScenarioChange: (scenario: AvatarScenarioId) => void;
  onRefreshNodes: () => Promise<void>;
}

export const SuperAgentGlobe: React.FC<SuperAgentGlobeProps> = ({
  open,
  expanded,
  scenario,
  activeMemoryIds,
  initialSource = 'avatar',
  onToggleExpand,
  onClose,
  onScenarioChange,
  onRefreshNodes,
}) => {
  const [source, setSource] = useState<VisionSourceMode>(initialSource);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [visionQuestion, setVisionQuestion] = useState('');
  const [visionAnswer, setVisionAnswer] = useState('');
  const [visionBusy, setVisionBusy] = useState(false);
  const [autoWatch, setAutoWatch] = useState(false);
  const [speakReply, setSpeakReply] = useState(false);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [pipActive, setPipActive] = useState(false);

  // Live voice WebSocket (gemini-4-live)
  const [liveActive, setLiveActive] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);

  // Draggable bubble offset
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);

  const liveWsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const frameTimerRef = useRef<number | null>(null);

  const activeSpec = AVATAR_SCENARIOS[scenario];

  useEffect(() => {
    if (open && initialSource !== 'avatar') {
      void startSource(initialSource);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSource]);

  const stopMediaStream = useCallback(() => {
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((t) => t.stop());
      activeStreamRef.current = null;
    }
    const vid = videoRef.current;
    if (vid && vid.srcObject) {
      vid.srcObject = null;
    }
  }, []);

  const stopLiveVoice = useCallback(() => {
    if (frameTimerRef.current !== null) {
      window.clearInterval(frameTimerRef.current);
      frameTimerRef.current = null;
    }
    liveWsRef.current?.close();
    liveWsRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    void inputCtxRef.current?.close();
    void outputCtxRef.current?.close();
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    activeSourcesRef.current.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];
    setLiveActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopMediaStream();
      stopLiveVoice();
      setAutoWatch(false);
    }
  }, [open, stopLiveVoice, stopMediaStream]);

  useEffect(() => {
    return () => {
      stopMediaStream();
      stopLiveVoice();
    };
  }, [stopLiveVoice, stopMediaStream]);

  const startSource = async (next: VisionSourceMode) => {
    setStreamError(null);
    if (next === 'avatar') {
      stopMediaStream();
      setSource('avatar');
      return;
    }

    stopMediaStream();
    try {
      let stream: MediaStream;
      if (next === 'screen') {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error(
            'Tu navegador actual no soporta captura de pantalla (getDisplayMedia). Usa Chrome en laptop/desktop.',
          );
        }
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        onScenarioChange('repair');
      } else {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Tu navegador no expone acceso a la cámara en este contexto.');
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: next === 'rear' ? { ideal: 'environment' } : { ideal: 'user' },
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      }

      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          stopMediaStream();
          setSource('avatar');
        });
      });

      activeStreamRef.current = stream;
      setSource(next);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo activar la cámara o pantalla. Revisa los permisos del navegador.';
      setStreamError(msg);
      setSource('avatar');
    }
  };

  useEffect(() => {
    if (source !== 'avatar' && activeStreamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== activeStreamRef.current) {
        videoRef.current.srcObject = activeStreamRef.current;
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [source, expanded]);

  const captureFrameBase64 = useCallback((): string | null => {
    const vid = videoRef.current;
    const canvas = canvasRef.current;
    if (!vid || !canvas || vid.readyState < 2 || vid.videoWidth === 0) {
      return null;
    }
    const maxW = 640;
    const scale = Math.min(1, maxW / vid.videoWidth);
    const w = Math.max(160, Math.round(vid.videoWidth * scale));
    const h = Math.max(120, Math.round(vid.videoHeight * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(vid, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const idx = dataUrl.indexOf(',');
    return idx >= 0 ? dataUrl.slice(idx + 1) : null;
  }, []);

  const analyzeCurrentView = useCallback(
    async (customQuestion?: string) => {
      if (source === 'avatar') {
        setStreamError('Activa Cámara Frontal, Trasera o Video Pantalla para analizar la vista.');
        return;
      }
      const frame = captureFrameBase64();
      if (!frame) {
        setStreamError('Esperando el primer cuadro de video para capturar la vista.');
        return;
      }
      setVisionBusy(true);
      setStreamError(null);
      try {
        const res = await fetch('/api/gemini/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: frame,
            mimeType: 'image/jpeg',
            source,
            question:
              (customQuestion ?? visionQuestion).trim() ||
              (source === 'screen'
                ? 'Observa la pantalla compartida y dime en qué está trabajando el desarrollador o qué mejora rápida sugieres.'
                : 'Describe lo que ves en la cámara y cómo puedes ayudar ahora.'),
            activeMemoryIds,
          }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok) throw new Error(data.error || 'Error al analizar la captura visual.');
        const reply = data.text || '';
        setVisionAnswer(reply);
        void onRefreshNodes();

        if (speakReply && reply.trim()) {
          const ttsRes = await fetch('/api/gemini/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: reply.slice(0, 450),
              mode: 'single',
              voiceName: 'Zephyr',
            }),
          });
          if (ttsRes.ok) {
            const ttsData = (await ttsRes.json()) as { audioDataUrl?: string };
            if (ttsData.audioDataUrl) {
              setTtsAudioUrl(ttsData.audioDataUrl);
            }
          }
        }
      } catch (err) {
        setStreamError(err instanceof Error ? err.message : 'Error de red al analizar visión.');
      } finally {
        setVisionBusy(false);
      }
    },
    [activeMemoryIds, captureFrameBase64, onRefreshNodes, source, speakReply, visionQuestion],
  );

  useEffect(() => {
    if (!autoWatch || !open || source === 'avatar') return;
    const id = window.setInterval(() => {
      if (!visionBusy) {
        void analyzeCurrentView(
          'Resume brevemente si hay un cambio importante o error visible en pantalla/cámara para seguir aprendiendo.',
        );
      }
    }, 9000);
    return () => window.clearInterval(id);
  }, [analyzeCurrentView, autoWatch, open, source, visionBusy]);

  const startLiveVoice = async () => {
    setStreamError(null);
    setLiveStatus('Conectando voz en vivo...');
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live?voice=Zephyr`);
      liveWsRef.current = ws;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const audioSource = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      audioSource.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ audio: pcmToBase64(e.inputBuffer.getChannelData(0)) }));
        }
      };

      // Stream live camera / screen frames every 2.5s while voice session is active
      frameTimerRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN && source !== 'avatar') {
          const frame = captureFrameBase64();
          if (frame) {
            ws.send(JSON.stringify({ image: frame, imageMimeType: 'image/jpeg' }));
          }
        }
      }, 2500);

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data) as {
          error?: string;
          audio?: string;
          outputTranscript?: string;
          interrupted?: boolean;
        };
        if (msg.error) {
          setStreamError(msg.error);
          stopLiveVoice();
          return;
        }
        if (msg.interrupted) {
          activeSourcesRef.current.forEach((s) => {
            try {
              s.stop();
            } catch {
              // ignore
            }
          });
          activeSourcesRef.current = [];
          nextStartTimeRef.current = outputCtx.currentTime;
        }
        if (msg.audio) {
          const float32 = base64PcmToFloat32(msg.audio);
          const buffer = outputCtx.createBuffer(1, float32.length, 24000);
          buffer.copyToChannel(float32, 0);
          const srcNode = outputCtx.createBufferSource();
          srcNode.buffer = buffer;
          srcNode.connect(outputCtx.destination);
          const startAt = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
          srcNode.start(startAt);
          nextStartTimeRef.current = startAt + buffer.duration;
          activeSourcesRef.current.push(srcNode);
        }
        if (msg.outputTranscript) {
          setVisionAnswer(msg.outputTranscript);
        }
      };

      ws.onopen = () => {
        setLiveStatus(
          source === 'screen'
            ? 'Voz + Pantalla en tiempo real activa'
            : source !== 'avatar'
              ? 'Voz + Cámara en tiempo real activa'
              : 'Voz en vivo activa',
        );
      };

      ws.onerror = () => {
        setStreamError('No se pudo conectar la voz en vivo con gemini-4-live.');
        stopLiveVoice();
      };

      ws.onclose = () => {
        setLiveActive(false);
        setLiveStatus(null);
      };

      setLiveActive(true);
      onScenarioChange('dj');
      void onRefreshNodes();
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'No se pudo activar el micrófono.');
      setLiveStatus(null);
      stopLiveVoice();
    }
  };

  const togglePictureInPicture = async () => {
    setStreamError(null);
    const vid = videoRef.current;
    if (!vid) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setPipActive(false);
      } else if (typeof vid.requestPictureInPicture === 'function') {
        await vid.requestPictureInPicture();
        setPipActive(true);
      } else {
        setStreamError('Tu navegador no soporta ventana flotante Picture-in-Picture.');
      }
    } catch (err) {
      setStreamError(
        err instanceof Error
          ? err.message
          : 'Activa primero una fuente de video o cámara para flotar el globo fuera.',
      );
    }
  };

  if (!open) return null;

  const dragHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button, input, textarea, audio')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStartRef.current = {
        px: e.clientX,
        py: e.clientY,
        ox: dragOffset.x,
        oy: dragOffset.y,
      };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragStartRef.current) return;
      setDragOffset({
        x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.px),
        y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.py),
      });
    },
    onPointerUp: () => {
      dragStartRef.current = null;
    },
  };

  // Compact Floating Circular "Globo" Bubble
  if (!expanded) {
    return (
      <div
        data-testid="super-agent-globe-bubble"
        {...dragHandlers}
        style={{ transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)` }}
        className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2 select-none cursor-grab active:cursor-grabbing"
      >
        <div className="relative group">
          <div
            className={`absolute -inset-1 rounded-full blur-md pointer-events-none ${
              liveActive
                ? 'bg-gradient-to-tr from-emerald-400 via-cyan-400 to-fuchsia-500'
                : source === 'screen'
                  ? 'bg-gradient-to-tr from-cyan-400 via-blue-500 to-fuchsia-500'
                  : 'bg-gradient-to-tr from-fuchsia-500 via-purple-500 to-cyan-400'
            }`}
          />
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Abrir globo de superagente Gadrael"
            className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-cyan-300/80 bg-[#070512] shadow-2xl block"
          >
            {source === 'avatar' ? (
              <video
                key={activeSpec.videoUrl}
                src={activeSpec.videoUrl}
                poster={AVATAR_ASSET_PATH}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            )}
          </button>
          <span
            className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-[#070512] pointer-events-none ${
              liveActive ? 'bg-emerald-400' : source !== 'avatar' ? 'bg-cyan-400' : 'bg-fuchsia-400'
            }`}
          />
        </div>
        <div className="flex items-center gap-1 rounded-full bg-[#090512]/95 border border-cyan-400/35 px-2.5 py-1 text-[10px] font-medium text-cyan-200 shadow-lg">
          <span>
            {liveActive
              ? 'Voz viva'
              : source === 'screen'
                ? 'Pantalla'
                : source === 'front'
                  ? 'Frontal'
                  : source === 'rear'
                    ? 'Trasera'
                    : 'Globo'}
          </span>
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Expandir globo"
            className="p-0.5 hover:text-white"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar globo"
            className="p-0.5 hover:text-red-300"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
        <canvas ref={canvasRef} className="hidden" />
      </div>
    );
  }

  // Expanded Floating Vision + Real-Time Voice Globe Panel
  return (
    <div
      data-testid="super-agent-globe-panel"
      {...dragHandlers}
      style={{ transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)` }}
      className="fixed bottom-4 right-4 z-50 w-[min(92vw,370px)] rounded-2xl bg-[#0B0716]/96 border border-cyan-400/45 shadow-[0_0_48px_rgba(34,211,238,0.28)] overflow-hidden select-none"
    >
      {/* Top Drag Bar */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#130C26] border-b border-fuchsia-400/25 cursor-grab active:cursor-grabbing">
        <div className="flex items-center gap-2 min-w-0">
          <Globe2 className="w-4 h-4 text-cyan-300 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-display font-semibold text-white truncate">
              Globo Superagente · Gadrael
            </div>
            <div className="text-[10px] text-cyan-300 truncate">
              {liveStatus ||
                (source === 'screen'
                  ? 'Solo video pantalla activo'
                  : source === 'front'
                    ? 'Cámara frontal activa'
                    : source === 'rear'
                      ? 'Cámara trasera activa'
                      : 'Modo avatar autónomo')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Minimizar a globo flotante"
            title="Minimizar a globo"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-cyan-200"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar globo superagente"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-red-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Video / Screen / Avatar Viewport */}
      <div className="relative aspect-video bg-[#05030C]">
        {source === 'avatar' ? (
          <video
            key={activeSpec.videoUrl}
            ref={videoRef}
            src={activeSpec.videoUrl}
            poster={AVATAR_ASSET_PATH}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-contain bg-black"
          />
        )}
        <button
          type="button"
          onClick={() => void togglePictureInPicture()}
          title="Flotar video encima de otras apps (Picture-in-Picture)"
          className={`absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium border transition-colors ${
            pipActive
              ? 'bg-cyan-500 text-slate-950 border-cyan-300'
              : 'bg-[#090512]/85 text-cyan-200 border-cyan-400/40 hover:border-cyan-300'
          }`}
        >
          <PictureInPicture2 className="w-3 h-3" />
          <span>{pipActive ? 'En flotante' : 'Flotar fuera'}</span>
        </button>
      </div>

      {/* Controls */}
      <div className="p-3 space-y-2.5">
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { id: 'front' as const, label: 'Frontal', icon: Camera },
            { id: 'rear' as const, label: 'Trasera', icon: RefreshCw },
            { id: 'screen' as const, label: 'Pantalla', icon: Monitor },
            { id: 'avatar' as const, label: 'Avatar', icon: Globe2 },
          ].map((btn) => {
            const Icon = btn.icon;
            const active = source === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => void startSource(btn.id)}
                className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-lg text-[10px] font-medium border transition-colors ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#120D24] border-white/10 text-slate-300 hover:border-fuchsia-400/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={liveActive ? stopLiveVoice : () => void startLiveVoice()}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
              liveActive
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-slate-950 hover:opacity-90'
            }`}
          >
            {liveActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{liveActive ? 'Detener voz' : 'Voz en vivo'}</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoWatch((v) => !v)}
            disabled={source === 'avatar'}
            className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors disabled:opacity-40 whitespace-nowrap ${
              autoWatch
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-[#120D24] border-white/10 text-slate-300'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              <span>{autoWatch ? 'Observando' : 'Auto-ver'}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSpeakReply((v) => !v)}
            aria-label="Leer respuestas de visión en voz alta"
            title={speakReply ? 'Lectura TTS activada' : 'Activar lectura TTS'}
            className={`p-2 rounded-lg border transition-colors ${
              speakReply
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-[#120D24] border-white/10 text-slate-400'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void analyzeCurrentView();
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={visionQuestion}
            onChange={(e) => setVisionQuestion(e.target.value)}
            placeholder="Pregunta sobre tu cámara o pantalla..."
            className="flex-1 min-w-0 bg-[#070512] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={visionBusy || source === 'avatar'}
            aria-label="Analizar vista actual"
            className="inline-flex items-center justify-center p-2 rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-45 transition-colors shrink-0"
          >
            {visionBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          </button>
        </form>

        {streamError && (
          <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/35 text-[11px] text-red-300 leading-snug">
            {streamError}
          </div>
        )}

        {visionAnswer && (
          <div className="p-2.5 rounded-lg bg-[#070512] border border-cyan-400/25 text-xs text-slate-200 max-h-28 overflow-y-auto leading-relaxed">
            {visionAnswer}
          </div>
        )}

        {ttsAudioUrl && <audio controls autoPlay src={ttsAudioUrl} className="w-full h-8" />}
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
