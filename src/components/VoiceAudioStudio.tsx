import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, FileAudio, Radio, Upload } from 'lucide-react';
import { base64PcmToFloat32, fileToBase64, pcmToBase64 } from '../utils/audioPcm';

interface VoiceAudioStudioProps {
  onRefreshNodes: () => Promise<void>;
}

const VOICES = ['Zephyr', 'Kore', 'Puck', 'Fenrir', 'Charon'] as const;

export const VoiceAudioStudio: React.FC<VoiceAudioStudioProps> = ({ onRefreshNodes }) => {
  // Live Voice Conversation (gemini-4-live)
  const [liveActive, setLiveActive] = useState(false);
  const [liveVoice, setLiveVoice] = useState<string>('Zephyr');
  const [liveLogs, setLiveLogs] = useState<Array<{ role: 'user' | 'model'; text: string }>>([]);
  const [liveError, setLiveError] = useState<string | null>(null);

  const liveWsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  // Live & File Transcription (gemini-3.5-transcribe-live / gemini-3.5-transcribe)
  const [transcribeLive, setTranscribeLive] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const transWsRef = useRef<WebSocket | null>(null);
  const transCtxRef = useRef<AudioContext | null>(null);
  const transStreamRef = useRef<MediaStream | null>(null);

  // TTS (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts)
  const [ttsMode, setTtsMode] = useState<'single' | 'dialogue'>('single');
  const [ttsText, setTtsText] = useState('');
  const [ttsSecondText, setTtsSecondText] = useState('');
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [ttsSecondVoice, setTtsSecondVoice] = useState('Puck');
  const [ttsStyle, setTtsStyle] = useState('Voz cálida y clara de estudio');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const stopLiveVoice = () => {
    liveWsRef.current?.close();
    liveWsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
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
  };

  const startLiveVoice = async () => {
    setLiveError(null);
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live?voice=${liveVoice}`);
      liveWsRef.current = ws;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (ws.readyState === WebSocket.OPEN) {
          const base64 = pcmToBase64(e.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ audio: base64 }));
        }
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.error) {
          setLiveError(msg.error);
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
        if (msg.inputTranscript) {
          setLiveLogs((prev) => [...prev.slice(-20), { role: 'user', text: msg.inputTranscript }]);
        }
        if (msg.outputTranscript) {
          setLiveLogs((prev) => [...prev.slice(-20), { role: 'model', text: msg.outputTranscript }]);
        }
      };

      ws.onerror = () => {
        setLiveError('Error de conexión WebSocket con gemini-4-live.');
        stopLiveVoice();
      };

      ws.onclose = () => {
        setLiveActive(false);
      };

      setLiveActive(true);
      void onRefreshNodes();
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'No se pudo iniciar el micrófono.');
      stopLiveVoice();
    }
  };

  const stopLiveTranscribe = () => {
    transWsRef.current?.close();
    transWsRef.current = null;
    transStreamRef.current?.getTracks().forEach((t) => t.stop());
    transStreamRef.current = null;
    void transCtxRef.current?.close();
    transCtxRef.current = null;
    setTranscribeLive(false);
  };

  const startLiveTranscribe = async () => {
    setTranscribeError(null);
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/transcribe`);
      transWsRef.current = ws;

      const ctx = new AudioContext({ sampleRate: 16000 });
      transCtxRef.current = ctx;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      transStreamRef.current = stream;

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      source.connect(processor);
      processor.connect(ctx.destination);

      processor.onaudioprocess = (e) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ audio: pcmToBase64(e.inputBuffer.getChannelData(0)) }));
        }
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.error) {
          setTranscribeError(msg.error);
          stopLiveTranscribe();
          return;
        }
        if (msg.interimTranscript) setInterimText(msg.interimTranscript);
        if (msg.transcript) {
          setInterimText('');
          setFinalTranscript((prev) => `${prev ? prev + ' ' : ''}${msg.transcript}`);
        }
      };

      ws.onclose = () => setTranscribeLive(false);
      setTranscribeLive(true);
      void onRefreshNodes();
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Error al iniciar transcripción.');
      stopLiveTranscribe();
    }
  };

  const handleTranscribeFile = async (file: File) => {
    setFileLoading(true);
    setTranscribeError(null);
    try {
      const { base64, mimeType } = await fileToBase64(file);
      const res = await fetch('/api/gemini/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64: base64, mimeType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al transcribir audio');
      setFinalTranscript(data.transcript || '');
      void onRefreshNodes();
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Error de red');
    } finally {
      setFileLoading(false);
    }
  };

  const handleGenerateTts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ttsText.trim()) return;
    setTtsLoading(true);
    setTtsError(null);
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: ttsText.trim(),
          secondSpeakerText: ttsSecondText.trim(),
          mode: ttsMode,
          voiceName: ttsVoice,
          secondVoiceName: ttsSecondVoice,
          style: ttsStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error TTS');
      setTtsUrl(data.audioDataUrl);
      void onRefreshNodes();
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Error de síntesis');
    } finally {
      setTtsLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      stopLiveVoice();
      stopLiveTranscribe();
    };
  }, []);

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 1. Live Voice Conversation */}
      <section className="bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-100">
              Voz en Vivo (gemini-4-live)
            </h2>
            <p className="text-xs text-slate-400">Conversación bidireccional 16kHz / 24kHz</p>
          </div>
          <Radio className={`w-4 h-4 ${liveActive ? 'text-amber-400' : 'text-slate-500'}`} />
        </div>

        <div>
          <label htmlFor="live-voice-select" className="block text-xs text-slate-400 mb-1.5">
            Voz del asistente
          </label>
          <select
            id="live-voice-select"
            value={liveVoice}
            onChange={(e) => setLiveVoice(e.target.value)}
            disabled={liveActive}
            className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
          >
            {VOICES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={liveActive ? stopLiveVoice : startLiveVoice}
          className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
            liveActive
              ? 'bg-red-600 text-white hover:bg-red-500'
              : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
          }`}
        >
          {liveActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{liveActive ? 'Finalizar conversación' : 'Iniciar conversación en vivo'}</span>
        </button>

        {liveError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {liveError}
          </div>
        )}

        <div className="bg-[#0A0D12] border border-white/10 rounded-lg p-3 h-52 overflow-y-auto space-y-2 text-xs">
          {liveLogs.length === 0 ? (
            <p className="text-slate-500">La transcripción de voz en vivo aparecerá aquí.</p>
          ) : (
            liveLogs.map((entry, idx) => (
              <div key={idx} className={entry.role === 'user' ? 'text-cyan-300' : 'text-slate-200'}>
                <span className="font-semibold">
                  {entry.role === 'user' ? 'Tú: ' : 'Gameta: '}
                </span>
                <span>{entry.text}</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 2. Audio Transcription */}
      <section className="bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-display font-semibold text-slate-100">
            Transcripción de Audio
          </h2>
          <p className="text-xs text-slate-400">
            gemini-3.5-transcribe-live y gemini-3.5-transcribe
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={transcribeLive ? stopLiveTranscribe : startLiveTranscribe}
            className={`py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              transcribeLive
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{transcribeLive ? 'Detener dictado' : 'Dictado en vivo'}</span>
          </button>

          <label className="py-2 px-3 rounded-lg bg-[#0A0D12] border border-white/10 text-xs font-medium text-slate-200 hover:border-amber-500/40 inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            <span>{fileLoading ? 'Procesando...' : 'Subir audio'}</span>
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleTranscribeFile(f);
              }}
            />
          </label>
        </div>

        {transcribeError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {transcribeError}
          </div>
        )}

        <div className="bg-[#0A0D12] border border-white/10 rounded-lg p-3 h-64 overflow-y-auto text-xs space-y-2">
          {finalTranscript || interimText ? (
            <>
              <p className="text-slate-200 whitespace-pre-wrap">{finalTranscript}</p>
              {interimText && <p className="text-slate-400 italic">{interimText}</p>}
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-2">
              <FileAudio className="w-7 h-7 text-slate-600" />
              <span>Graba en vivo o sube un archivo MP3/WAV/WebM.</span>
            </div>
          )}
        </div>
      </section>

      {/* 3. Text-to-Speech */}
      <section className="bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-display font-semibold text-slate-100">
            Texto a Voz (Gemini 3.8 TTS)
          </h2>
          <p className="text-xs text-slate-400">
            Narración rápida o diálogo dual-speaker con audio WAV directo
          </p>
        </div>

        <form onSubmit={handleGenerateTts} className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0A0D12] rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setTtsMode('single')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                ttsMode === 'single' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Narrador único
            </button>
            <button
              type="button"
              onClick={() => setTtsMode('dialogue')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                ttsMode === 'dialogue' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Diálogo (2 voces)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="tts-v1" className="block text-[11px] text-slate-400 mb-1">
                Voz 1
              </label>
              <select
                id="tts-v1"
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            {ttsMode === 'dialogue' ? (
              <div>
                <label htmlFor="tts-v2" className="block text-[11px] text-slate-400 mb-1">
                  Voz 2
                </label>
                <select
                  id="tts-v2"
                  value={ttsSecondVoice}
                  onChange={(e) => setTtsSecondVoice(e.target.value)}
                  className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="tts-style" className="block text-[11px] text-slate-400 mb-1">
                  Estilo
                </label>
                <input
                  id="tts-style"
                  type="text"
                  value={ttsStyle}
                  onChange={(e) => setTtsStyle(e.target.value)}
                  className="w-full bg-[#0A0D12] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
            )}
          </div>

          <textarea
            rows={ttsMode === 'dialogue' ? 2 : 3}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            placeholder="Texto para locutor 1..."
            className="w-full bg-[#0A0D12] border border-white/10 rounded-lg p-2.5 text-xs text-slate-100"
          />

          {ttsMode === 'dialogue' && (
            <textarea
              rows={2}
              value={ttsSecondText}
              onChange={(e) => setTtsSecondText(e.target.value)}
              placeholder="Respuesta para locutor 2 (ej. |mhm| Totalmente de acuerdo...)..."
              className="w-full bg-[#0A0D12] border border-white/10 rounded-lg p-2.5 text-xs text-slate-100"
            />
          )}

          <button
            type="submit"
            disabled={ttsLoading || !ttsText.trim()}
            className="w-full py-2 px-4 rounded-lg bg-amber-500 text-slate-950 text-sm font-medium hover:bg-amber-400 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Volume2 className="w-4 h-4" />
            <span>{ttsLoading ? 'Sintetizando WAV...' : 'Generar audio'}</span>
          </button>
        </form>

        {ttsError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {ttsError}
          </div>
        )}

        {ttsUrl && <audio controls src={ttsUrl} className="w-full h-10" />}
      </section>
    </div>
  );
};
