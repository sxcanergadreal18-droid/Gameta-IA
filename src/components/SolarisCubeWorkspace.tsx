import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shield,
} from 'lucide-react';
import {
  SOLARIS_DICTIONARY,
  SOLARIS_IDENTITY,
  SOLARIS_INTERNAL_DOORS,
  SOLARIS_VAULT_RULES,
  decodeSolarisCodes,
  encodeSolarisText,
} from '../utils/solarisCodec';
import { validateEcosystemBridgeUrl } from '../utils/gametaMath';

type CubeOrientation = 'auto' | 'front' | 'side' | 'top';
type DictionaryFilter =
  | 'all'
  | 'Serie 1'
  | 'Serie 11'
  | 'Serie 111'
  | 'Serie 1111'
  | 'Serie 0 y 9'
  | 'Modificador x'
  | 'Control';

const CUBE_FACES: Array<{
  label: string;
  hex: string;
  code: string;
  transform: string;
}> = [
  {
    label: 'NÚCLEO 0x01',
    hex: '0x1618',
    code: '11110000',
    transform: 'translateZ(72px)',
  },
  {
    label: 'MATRIZ 0x02',
    hex: '0x004D',
    code: '111000x',
    transform: 'rotateY(180deg) translateZ(72px)',
  },
  {
    label: 'SOLARIS 0x03',
    hex: '0x77B0',
    code: '1110x',
    transform: 'rotateY(90deg) translateZ(72px)',
  },
  {
    label: 'BÓVEDA 0x04',
    hex: '0xA161',
    code: '1110000',
    transform: 'rotateY(-90deg) translateZ(72px)',
  },
  {
    label: 'EJE 0x05',
    hex: '0x0111',
    code: '0111',
    transform: 'rotateX(90deg) translateZ(72px)',
  },
  {
    label: 'BASE 0x06',
    hex: '0x9001',
    code: '9 · 1',
    transform: 'rotateX(-90deg) translateZ(72px)',
  },
];

const ORIENTATION_TRANSFORMS: Record<Exclude<CubeOrientation, 'auto'>, string> = {
  front: 'rotateX(-14deg) rotateY(-24deg)',
  side: 'rotateX(-12deg) rotateY(-114deg)',
  top: 'rotateX(-76deg) rotateY(-24deg)',
};

const DICTIONARY_FILTERS: Array<{ id: DictionaryFilter; label: string }> = [
  { id: 'all', label: 'Todo (28)' },
  { id: 'Serie 1', label: 'a–e' },
  { id: 'Serie 11', label: 'f–j' },
  { id: 'Serie 111', label: 'k–o' },
  { id: 'Serie 1111', label: 'p–t' },
  { id: 'Serie 0 y 9', label: 'u–y' },
  { id: 'Modificador x', label: 'ñ / ll' },
  { id: 'Control', label: 'Salto (.)' },
];

export const SolarisCubeWorkspace: React.FC = () => {
  const [cubeSpinning, setCubeSpinning] = useState(true);
  const [cubeOrientation, setCubeOrientation] = useState<CubeOrientation>('auto');

  const [plainInput, setPlainInput] = useState('hola ñandu.lluvia solaris');
  const [codeInput, setCodeInput] = useState(
    '1100 1110000 1110 1 / 111000x 1 111000 1000 0\n1110x 0 01 11000 1 / 1111000 1110000 1110 1 111100 11000 1111000',
  );
  const [dictFilter, setDictFilter] = useState<DictionaryFilter>('all');
  const [copiedEncoded, setCopiedEncoded] = useState(false);
  const [copiedDecoded, setCopiedDecoded] = useState(false);

  const encodedResult = useMemo(() => encodeSolarisText(plainInput), [plainInput]);
  const decodedResult = useMemo(() => decodeSolarisCodes(codeInput), [codeInput]);

  const visibleDictionary = useMemo(() => {
    if (dictFilter === 'all') return SOLARIS_DICTIONARY;
    return SOLARIS_DICTIONARY.filter((entry) => entry.group === dictFilter);
  }, [dictFilter]);

  const handleCopy = async (text: string, target: 'encoded' | 'decoded') => {
    if (!text) return;
    try {
      await navigator.clipboard?.writeText(text);
      if (target === 'encoded') {
        setCopiedEncoded(true);
        window.setTimeout(() => setCopiedEncoded(false), 1600);
      } else {
        setCopiedDecoded(true);
        window.setTimeout(() => setCopiedDecoded(false), 1600);
      }
    } catch {
      // Ignore clipboard permission denials cleanly
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* 1. Identity + Cubo Hexadecimal Matrix */}
      <section className="rounded-2xl bg-[#0B0817]/95 border border-cyan-500/35 p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Interactive 3D CSS Hexadecimal Matrix Cube */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center py-4 px-4 rounded-xl bg-[#070512] border border-purple-400/25">
            <div className="solaris-cube-stage w-[200px] h-[200px] flex items-center justify-center">
              <div
                data-testid="solaris-hex-cube"
                className={`solaris-cube-body relative w-[144px] h-[144px] ${
                  cubeSpinning && cubeOrientation === 'auto' ? 'solaris-cube-spinning' : ''
                }`}
                style={
                  cubeOrientation === 'auto'
                    ? undefined
                    : { transform: ORIENTATION_TRANSFORMS[cubeOrientation] }
                }
              >
                {CUBE_FACES.map((face) => (
                  <div
                    key={face.label}
                    style={{ transform: face.transform }}
                    className="solaris-cube-face absolute inset-0 rounded-lg bg-[#0D0A1A]/90 border border-cyan-400/60 shadow-[inset_0_0_18px_rgba(34,211,238,0.18)] flex flex-col items-center justify-center p-2 text-center select-none"
                  >
                    <span className="text-[10px] font-mono tracking-wider text-fuchsia-300">
                      {face.label}
                    </span>
                    <span className="text-lg font-mono font-bold text-cyan-300 tabular-nums mt-1">
                      {face.hex}
                    </span>
                    <span className="text-[11px] font-mono text-slate-300 tabular-nums mt-1">
                      {face.code}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCubeOrientation('auto');
                  setCubeSpinning((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#140D28] border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:border-cyan-300 transition-colors whitespace-nowrap shrink-0"
              >
                {cubeSpinning && cubeOrientation === 'auto' ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pausar giro</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Girar cubo</span>
                  </>
                )}
              </button>
              {(
                [
                  { id: 'front', label: 'Frente' },
                  { id: 'side', label: 'Lateral' },
                  { id: 'top', label: 'Superior' },
                ] as const
              ).map((view) => {
                const selected = cubeOrientation === view.id;
                return (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => {
                      setCubeOrientation(view.id);
                      setCubeSpinning(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200'
                        : 'bg-[#120D24] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                    }`}
                  >
                    {view.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Identity Specification */}
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-mono text-cyan-300">
                Núcleo central · Cerebro operativo
              </div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white">
                {SOLARIS_IDENTITY.brand}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                {SOLARIS_IDENTITY.coreName} como núcleo de codificación decimal y gobierno de
                reglas del ecosistema Solaris dentro de Gameta.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl bg-[#070512] border border-white/10 p-3.5">
                <div className="text-xs text-slate-400">Arquitectura</div>
                <div className="text-sm font-semibold text-white mt-1">
                  {SOLARIS_IDENTITY.coreName}
                </div>
              </div>
              <div className="rounded-xl bg-[#070512] border border-white/10 p-3.5">
                <div className="text-xs text-slate-400">Constante y ancho</div>
                <div className="text-sm font-mono font-semibold text-cyan-300 tabular-nums mt-1">
                  {SOLARIS_IDENTITY.goldenRatio} · {SOLARIS_IDENTITY.bitWidth} bits
                </div>
              </div>
              <div className="rounded-xl bg-[#070512] border border-white/10 p-3.5">
                <div className="text-xs text-slate-400">Regla por bloque</div>
                <div className="text-sm font-semibold text-fuchsia-300 mt-1">
                  Máx. 4 unos / 4 ceros
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Codec: Texto <-> Códigos + Validación de 4 unos/4 ceros */}
      <section className="rounded-2xl bg-[#0B0817]/95 border border-purple-400/30 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-semibold text-white">
              Codificador y Decodificador Decimal Solaris
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Conversión bidireccional exacta con separador « / » entre palabras, punto (.) como
              enter/salto y validación de racha máxima de 4 unos o 4 ceros por bloque.
            </p>
          </div>
          <div className="text-xs font-mono text-cyan-300 tabular-nums">
            Modificador x: ñ=111000x · ll=1110x · .=salto
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Encoder: Text -> Codes */}
          <div className="rounded-xl bg-[#070512] border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="solaris-plain-input" className="text-sm font-semibold text-white">
                Texto a Códigos
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlainInput('hola ñandu.lluvia solaris')}
                  className="px-2.5 py-1 rounded-md bg-[#140D28] border border-white/10 text-xs text-slate-300 hover:text-white hover:border-cyan-400/40 whitespace-nowrap"
                >
                  Ejemplo
                </button>
                <button
                  type="button"
                  onClick={() => setPlainInput('')}
                  aria-label="Limpiar texto de entrada"
                  className="p-1.5 rounded-md bg-[#140D28] border border-white/10 text-slate-300 hover:text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <textarea
              id="solaris-plain-input"
              rows={3}
              value={plainInput}
              onChange={(e) => setPlainInput(e.target.value)}
              placeholder="Escribe texto (usa '.' para enter/salto de línea)..."
              className="w-full rounded-lg bg-[#0D0A1A] border border-white/15 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />

            {encodedResult.unmappedCharacters.length > 0 && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-400/40 px-3 py-2 text-xs text-amber-200"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                <span>
                  Caracteres sin correspondencia omitidos:{' '}
                  <span className="font-mono">
                    {encodedResult.unmappedCharacters.join(', ')}
                  </span>
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono tabular-nums">
                  Resultado codificado · {encodedResult.blockCount} bloques ·{' '}
                  {encodedResult.lineCount} líneas
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (encodedResult.encoded) setCodeInput(encodedResult.encoded);
                    }}
                    disabled={!encodedResult.encoded}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 border border-cyan-400/40 text-xs text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>Decodificar esto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(encodedResult.encoded, 'encoded')}
                    disabled={!encodedResult.encoded}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#140D28] border border-white/10 text-xs text-slate-200 hover:border-cyan-400/40 disabled:opacity-40 whitespace-nowrap"
                  >
                    {copiedEncoded ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedEncoded ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>

              <pre
                data-testid="solaris-encoded-output"
                className="min-h-[84px] max-h-44 overflow-auto rounded-lg bg-[#0D0A1A] border border-cyan-400/25 p-3 text-xs font-mono text-cyan-200 tabular-nums whitespace-pre-wrap break-words"
              >
                {encodedResult.encoded || 'Escribe arriba para generar bloques Solaris.'}
              </pre>
            </div>
          </div>

          {/* Decoder: Codes -> Text + 4-Streak Rule Validation */}
          <div className="rounded-xl bg-[#070512] border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="solaris-code-input" className="text-sm font-semibold text-white">
                Códigos a Texto
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCodeInput('1100 1110000 1110 1.11111 00000 9')}
                  className="px-2.5 py-1 rounded-md bg-[#140D28] border border-amber-400/35 text-xs text-amber-200 hover:border-amber-300 whitespace-nowrap"
                >
                  Probar error 5+
                </button>
                <button
                  type="button"
                  onClick={() => setCodeInput('')}
                  aria-label="Limpiar códigos de entrada"
                  className="p-1.5 rounded-md bg-[#140D28] border border-white/10 text-slate-300 hover:text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <textarea
              id="solaris-code-input"
              rows={3}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Ingresa bloques separados por espacio, '/' para espacio de palabra y '.' o Enter para salto..."
              className="w-full rounded-lg bg-[#0D0A1A] border border-white/15 px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-fuchsia-400 tabular-nums"
            />

            {decodedResult.ruleViolations.length > 0 && (
              <div
                role="alert"
                data-testid="solaris-rule-warning"
                className="rounded-lg bg-red-500/15 border border-red-400/50 px-3 py-2.5 text-xs text-red-200 space-y-1"
              >
                <div className="flex items-center gap-1.5 font-semibold text-red-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Alerta de validación: se rompió la regla de máximo 4 unos o 4 ceros seguidos
                    por bloque
                  </span>
                </div>
                <ul className="space-y-0.5 pl-5 list-disc font-mono text-[11px]">
                  {decodedResult.ruleViolations.map((v, idx) => (
                    <li key={`${v.block}-${idx}`}>{v.reason}</li>
                  ))}
                </ul>
              </div>
            )}

            {decodedResult.unknownBlocks.length > 0 && (
              <div
                role="status"
                data-testid="solaris-unknown-warning"
                className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-400/40 px-3 py-2 text-xs text-amber-200"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                <span>
                  Bloques fuera del diccionario:{' '}
                  <span className="font-mono">
                    {decodedResult.unknownBlocks.map((u) => u.block).join(', ')}
                  </span>
                </span>
              </div>
            )}

            {!decodedResult.hasErrors && decodedResult.blockCount > 0 && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-400/35 px-3 py-2 text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
                <span>
                  Validación correcta: todos los bloques cumplen máximo 4 unos y 4 ceros seguidos.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono tabular-nums">
                  Texto decodificado · {decodedResult.blockCount} bloques evaluados
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (decodedResult.decoded) setPlainInput(decodedResult.decoded);
                    }}
                    disabled={!decodedResult.decoded}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-fuchsia-500/15 border border-fuchsia-400/40 text-xs text-fuchsia-200 hover:bg-fuchsia-500/25 disabled:opacity-40 whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>Enviar a texto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(decodedResult.decoded, 'decoded')}
                    disabled={!decodedResult.decoded}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#140D28] border border-white/10 text-xs text-slate-200 hover:border-fuchsia-400/40 disabled:opacity-40 whitespace-nowrap"
                  >
                    {copiedDecoded ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedDecoded ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>

              <pre
                data-testid="solaris-decoded-output"
                className="min-h-[84px] max-h-44 overflow-auto rounded-lg bg-[#0D0A1A] border border-fuchsia-400/25 p-3 text-sm text-slate-100 whitespace-pre-wrap break-words"
              >
                {decodedResult.decoded || 'Ingresa códigos Solaris para decodificar.'}
              </pre>
            </div>
          </div>
        </div>

        {/* Full Visible Corrected Decimal Dictionary Table */}
        <div className="pt-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-display font-semibold text-white">
                Diccionario Decimal Corregido Completo
              </h3>
              <p className="text-xs text-slate-400">
                Regla: máximo 4 unos o 4 ceros seguidos por bloque. El modificador x forma ñ y ll.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#070512] border border-white/10">
              {DICTIONARY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDictFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    dictFilter === f.id
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {(visibleDictionary.length > 14
              ? [
                  visibleDictionary.slice(0, Math.ceil(visibleDictionary.length / 2)),
                  visibleDictionary.slice(Math.ceil(visibleDictionary.length / 2)),
                ]
              : [visibleDictionary]
            ).map((chunk, tableIndex) => (
              <div
                key={`dict-chunk-${tableIndex}`}
                className="overflow-x-auto rounded-xl border border-white/10 bg-[#070512]"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#120D24] text-slate-300 border-b border-white/10">
                      <th className="py-2.5 px-3 font-medium">Símbolo</th>
                      <th className="py-2.5 px-3 font-medium">Código Decimal</th>
                      <th className="py-2.5 px-3 font-medium">Serie</th>
                      <th className="py-2.5 px-3 font-medium">Regla / Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {chunk.map((entry) => (
                      <tr
                        key={entry.symbol}
                        className="hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-2 px-3 font-mono font-semibold text-fuchsia-300">
                          {entry.label}
                        </td>
                        <td className="py-2 px-3 font-mono text-cyan-300 tabular-nums">
                          {entry.code}
                        </td>
                        <td className="py-2 px-3 text-slate-300">{entry.group}</td>
                        <td className="py-2 px-3 text-slate-400">
                          {entry.note || 'Máx. 4 unos / 4 ceros'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Reglas de la bóveda (Solo lectura estricta, sin inputs ni botones de edición) */}
      <section
        aria-labelledby="solaris-vault-rules-heading"
        data-testid="solaris-vault-rules"
        className="rounded-2xl bg-[#0B0817]/95 border border-cyan-500/30 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-cyan-300 shrink-0" />
            <h2
              id="solaris-vault-rules-heading"
              className="text-lg font-display font-semibold text-white"
            >
              Reglas de la bóveda
            </h2>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <Lock className="w-3.5 h-3.5 text-fuchsia-300" />
            <span>Solo lectura · No editable desde la interfaz</span>
          </div>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {SOLARIS_VAULT_RULES.map((rule, index) => (
            <li
              key={rule}
              className="rounded-xl bg-[#070512] border border-white/10 p-4 space-y-1.5"
            >
              <div className="text-xs font-mono text-cyan-300 tabular-nums">
                {String(index + 1).padStart(2, '0')}. Regla activa
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">{rule}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. Puertas internas del ecosistema */}
      <section
        aria-labelledby="solaris-doors-heading"
        className="rounded-2xl bg-[#0B0817]/95 border border-purple-400/30 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="solaris-doors-heading"
              className="text-lg font-display font-semibold text-white"
            >
              Puertas internas
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Accesos del ecosistema Solaris con enlaces públicos verificados hacia cada puerta
              interna.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-400 tabular-nums">
            6 puertas conectadas
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {SOLARIS_INTERNAL_DOORS.map((door) => {
            const isAllowedUrl = Boolean(door.url && validateEcosystemBridgeUrl(door.url));
            return (
              <article
                key={door.id}
                data-testid={`solaris-door-${door.id}`}
                className="rounded-xl bg-[#070512] border border-white/10 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-display font-semibold text-white">{door.name}</h3>
                    <span
                      className={`text-xs font-medium ${
                        isAllowedUrl ? 'text-cyan-300' : 'text-slate-400'
                      }`}
                    >
                      {isAllowedUrl ? door.statusLabel : 'URL por conectar'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{door.description}</p>
                </div>

                {door.url && isAllowedUrl ? (
                  <div className="pt-1 flex items-center justify-between gap-2 border-t border-white/10">
                    <span className="text-[11px] font-mono text-slate-300 truncate">{door.url}</span>
                    <a
                      href={door.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-white/10 text-xs font-mono text-slate-400">
                    URL por conectar
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
