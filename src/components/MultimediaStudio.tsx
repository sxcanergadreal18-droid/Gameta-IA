import React, { useState } from 'react';
import { Image as ImageIcon, Film, Music, Upload, Download, Loader2, BookmarkPlus } from 'lucide-react';
import { fileToBase64 } from '../utils/audioPcm';
import type { CreationRecord } from '../lib/firebase';

interface MultimediaStudioProps {
  isSignedIn: boolean;
  onSaveCreation: (item: Omit<CreationRecord, 'id' | 'ownerId'>) => Promise<void>;
  onRefreshNodes: () => Promise<void>;
}

const ASPECT_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'] as const;
const IMAGE_SIZES = ['1K', '2K', '4K'] as const;

export const MultimediaStudio: React.FC<MultimediaStudioProps> = ({
  isSignedIn,
  onSaveCreation,
  onRefreshNodes,
}) => {
  const [tab, setTab] = useState<'image' | 'video' | 'music'>('image');

  // Image state
  const [imgPrompt, setImgPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<string>('16:9');
  const [imageSize, setImageSize] = useState<string>('1K');
  const [imgLoading, setImgLoading] = useState(false);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);

  // Video state
  const [vidPrompt, setVidPrompt] = useState('');
  const [vidRatio, setVidRatio] = useState<'16:9' | '9:16'>('16:9');
  const [vidImage, setVidImage] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [vidLoading, setVidLoading] = useState(false);
  const [vidUrl, setVidUrl] = useState<string | null>(null);
  const [vidError, setVidError] = useState<string | null>(null);

  // Music state
  const [musicPrompt, setMusicPrompt] = useState('');
  const [musicMode, setMusicMode] = useState<'clip' | 'pro'>('clip');
  const [musicImage, setMusicImage] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicLyrics, setMusicLyrics] = useState('');
  const [musicError, setMusicError] = useState<string | null>(null);

  const handleGenerateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imgPrompt.trim()) return;
    setImgLoading(true);
    setImgError(null);
    try {
      const res = await fetch('/api/gemini/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imgPrompt.trim(), aspectRatio, imageSize }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al generar imagen');
      setImgUrl(data.imageUrl);
      void onRefreshNodes();
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Error de red');
    } finally {
      setImgLoading(false);
    }
  };

  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vidPrompt.trim()) return;
    setVidLoading(true);
    setVidError(null);
    try {
      const res = await fetch('/api/gemini/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: vidPrompt.trim(),
          aspectRatio: vidRatio,
          imageBase64: vidImage?.base64,
          imageMimeType: vidImage?.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al generar video');
      setVidUrl(data.videoDataUrl);
      void onRefreshNodes();
    } catch (err) {
      setVidError(err instanceof Error ? err.message : 'Error de red');
    } finally {
      setVidLoading(false);
    }
  };

  const handleGenerateMusic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!musicPrompt.trim()) return;
    setMusicLoading(true);
    setMusicError(null);
    try {
      const res = await fetch('/api/gemini/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: musicPrompt.trim(),
          mode: musicMode,
          imageBase64: musicImage?.base64,
          imageMimeType: musicImage?.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al generar música');
      setMusicUrl(data.audioDataUrl);
      setMusicLyrics(data.lyrics || '');
      void onRefreshNodes();
    } catch (err) {
      setMusicError(err instanceof Error ? err.message : 'Error de red');
    } finally {
      setMusicLoading(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-100">
            Estudio Multimedia Generativo
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Imagen 4K (Nano Banana 3) · Video y animación (Omni Flash) · Composición musical (Lyria 3)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#121720] border border-white/10 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('image')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'image' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Imagen 4K</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('video')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'video' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video y Animación</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('music')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'music' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Música Lyria 3</span>
          </button>
        </div>
      </div>

      {tab === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleGenerateImage}
            className="lg:col-span-5 bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4 h-fit"
          >
            <div>
              <label htmlFor="img-prompt" className="block text-xs text-slate-400 mb-1.5">
                Descripción visual (gemini-nano-banana-3)
              </label>
              <textarea
                id="img-prompt"
                rows={4}
                value={imgPrompt}
                onChange={(e) => setImgPrompt(e.target.value)}
                placeholder="Ej. Arquitectura brutalista en un acantilado al amanecer, luz cálida rasante, fotografía 35mm..."
                className="w-full bg-[#0A0D12] border border-white/10 rounded-lg p-3 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Resolución de salida</span>
              <div className="grid grid-cols-3 gap-2">
                {IMAGE_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setImageSize(sz)}
                    className={`py-2 text-xs font-mono font-medium rounded-lg border transition-colors ${
                      imageSize === sz
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-[#0A0D12] text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Relación de aspecto</span>
              <div className="grid grid-cols-4 gap-2">
                {ASPECT_RATIOS.map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                      aspectRatio === ar
                        ? 'bg-cyan-500 text-slate-950 border-cyan-500 font-semibold'
                        : 'bg-[#0A0D12] text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={imgLoading || !imgPrompt.trim()}
              className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 text-sm font-medium hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {imgLoading ? 'Renderizando imagen...' : `Generar imagen ${imageSize} (${aspectRatio})`}
            </button>

            {imgError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {imgError}
              </div>
            )}
          </form>

          <div className="lg:col-span-7 bg-[#121720] border border-white/10 rounded-xl p-5 flex flex-col justify-between min-h-[400px]">
            {imgUrl ? (
              <div className="space-y-4">
                <img
                  src={imgUrl}
                  alt={imgPrompt}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[520px] object-contain rounded-lg bg-[#0A0D12]"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-mono text-slate-400">
                    gemini-nano-banana-3 · {imageSize} · {aspectRatio}
                  </span>
                  <div className="flex items-center gap-2">
                    {isSignedIn && (
                      <button
                        type="button"
                        onClick={() =>
                          void onSaveCreation({
                            kind: 'image',
                            model: 'gemini-nano-banana-3',
                            title: imgPrompt.slice(0, 70),
                            prompt: imgPrompt,
                            outputSummary: `Imagen generada (${imageSize}, ${aspectRatio})`,
                            aspectRatio,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/10 text-slate-200 hover:border-cyan-500/50"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Guardar registro</span>
                      </button>
                    )}
                    <a
                      href={imgUrl}
                      download={`gameta-${imageSize}-${aspectRatio.replace(':', 'x')}.png`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/10 text-slate-100 hover:bg-white/15"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar</span>
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 space-y-2">
                <ImageIcon className="w-10 h-10 text-slate-600" />
                <p className="text-sm">Configura resolución (1K–4K) y relación de aspecto para generar.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleGenerateVideo}
            className="lg:col-span-5 bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4 h-fit"
          >
            <div>
              <label htmlFor="vid-prompt" className="block text-xs text-slate-400 mb-1.5">
                Guion o instrucción de movimiento (gemini-omni-1.2-flash)
              </label>
              <textarea
                id="vid-prompt"
                rows={4}
                value={vidPrompt}
                onChange={(e) => setVidPrompt(e.target.value)}
                placeholder="Ej. La cámara orbita lentamente alrededor de un observatorio alpino bajo auroras boreales..."
                className="w-full bg-[#0A0D12] border border-white/10 rounded-lg p-3 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">
                Imagen inicial opcional (Animar foto a video)
              </span>
              <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#0A0D12] border border-white/10 text-xs text-slate-300 cursor-pointer hover:border-amber-500/40">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {vidImage ? vidImage.name : 'Subir foto para animar (opcional)'}
                  </span>
                </span>
                {vidImage && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setVidImage(null);
                    }}
                    className="text-slate-400 hover:text-red-400"
                  >
                    Quitar
                  </button>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const encoded = await fileToBase64(f);
                      setVidImage({ ...encoded, name: f.name });
                    }
                  }}
                />
              </label>
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Formato de video</span>
              <div className="grid grid-cols-2 gap-2">
                {(['16:9', '9:16'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setVidRatio(ratio)}
                    className={`py-2 text-xs font-mono rounded-lg border transition-colors ${
                      vidRatio === ratio
                        ? 'bg-cyan-500 text-slate-950 border-cyan-500 font-semibold'
                        : 'bg-[#0A0D12] text-slate-300 border-white/10'
                    }`}
                  >
                    {ratio === '16:9' ? '16:9 Horizontal' : '9:16 Vertical'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={vidLoading || !vidPrompt.trim()}
              className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 text-sm font-medium hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {vidLoading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generando video con Omni Flash...
                </span>
              ) : vidImage ? (
                'Animar imagen a video'
              ) : (
                'Generar video desde texto'
              )}
            </button>

            {vidError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {vidError}
              </div>
            )}
          </form>

          <div className="lg:col-span-7 bg-[#121720] border border-white/10 rounded-xl p-5 flex flex-col justify-center min-h-[400px]">
            {vidUrl ? (
              <div className="space-y-3">
                <video
                  controls
                  src={vidUrl}
                  className="w-full max-h-[480px] rounded-lg bg-black"
                />
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-mono">gemini-omni-1.2-flash · {vidRatio}</span>
                  <a
                    href={vidUrl}
                    download="gameta-video.mp4"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-slate-100 hover:bg-white/15"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar MP4</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center text-slate-500 space-y-2">
                <Film className="w-10 h-10 text-slate-600" />
                <p className="text-sm">
                  Genera videos 16:9 o 9:16 desde texto o animando una fotografía.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'music' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleGenerateMusic}
            className="lg:col-span-5 bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4 h-fit"
          >
            <div>
              <label htmlFor="music-prompt" className="block text-xs text-slate-400 mb-1.5">
                Estilo, instrumentación y ritmo
              </label>
              <textarea
                id="music-prompt"
                rows={4}
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                placeholder="Ej. Banda sonora electrónica cinematográfica con sintetizadores cálidos, cuerdas suaves y pulso de 110 BPM..."
                className="w-full bg-[#0A0D12] border border-white/10 rounded-lg p-3 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Duración y modelo Lyria</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMusicMode('clip')}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                    musicMode === 'clip'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#0A0D12] text-slate-300 border-white/10'
                  }`}
                >
                  Clip 30s (lyria-3-clip)
                </button>
                <button
                  type="button"
                  onClick={() => setMusicMode('pro')}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                    musicMode === 'pro'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#0A0D12] text-slate-300 border-white/10'
                  }`}
                >
                  Pista completa (lyria-3-pro)
                </button>
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/10 text-xs text-slate-300 cursor-pointer">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="truncate">
                    {musicImage ? musicImage.name : 'Imagen de inspiración (opcional)'}
                  </span>
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const encoded = await fileToBase64(f);
                      setMusicImage({ ...encoded, name: f.name });
                    }
                  }}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={musicLoading || !musicPrompt.trim()}
              className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 text-sm font-medium hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {musicLoading ? 'Componiendo pista...' : 'Componer música'}
            </button>

            {musicError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {musicError}
              </div>
            )}
          </form>

          <div className="lg:col-span-7 bg-[#121720] border border-white/10 rounded-xl p-5 space-y-4 min-h-[360px] flex flex-col justify-center">
            {musicUrl ? (
              <div className="space-y-4">
                <audio controls src={musicUrl} className="w-full" />
                {musicLyrics && (
                  <div className="bg-[#0A0D12] border border-white/10 rounded-lg p-4 text-xs text-slate-300 whitespace-pre-wrap max-h-72 overflow-y-auto">
                    {musicLyrics}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center text-slate-500 space-y-2">
                <Music className="w-10 h-10 text-slate-600" />
                <p className="text-sm">Compón clips de 30s o pistas completas con Lyria 3.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
