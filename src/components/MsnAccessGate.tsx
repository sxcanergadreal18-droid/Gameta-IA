import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { AVATAR_ASSET_PATH } from '../data/gametaMemories';
import {
  MSN_DIGITAL_SIGNUP_URL,
  MSN_LOCAL_HONEST_NOTICE,
  MsnLocalProfile,
  MsnLocalSession,
  authenticateOrConfirmLocalMsnProfile,
  getEmailProfileName,
  loadLocalMsnProfiles,
  normalizeMsnEmail,
  validateMsnEmail,
  validateMsnPassword,
} from '../utils/msnLocalAuth';

interface MsnAccessGateProps {
  onAuthenticated: (result: { profile: MsnLocalProfile; session: MsnLocalSession }) => void;
}

export const MsnAccessGate: React.FC<MsnAccessGateProps> = ({ onAuthenticated }) => {
  const [savedProfiles, setSavedProfiles] = useState<MsnLocalProfile[]>(() =>
    loadLocalMsnProfiles(),
  );
  const [email, setEmail] = useState(() => loadLocalMsnProfiles()[0]?.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedEmail = normalizeMsnEmail(email);
  const matchedProfile = useMemo(
    () =>
      savedProfiles.find((p) => normalizeMsnEmail(p.email) === normalizedEmail) ?? null,
    [savedProfiles, normalizedEmail],
  );
  const needsFirstTimeConfirmation = !matchedProfile;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const emailCheck = validateMsnEmail(email);
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error || 'El correo debe terminar exactamente en @msndigital.com.');
      return;
    }

    if (needsFirstTimeConfirmation) {
      const passCheck = validateMsnPassword(password, confirmPassword, true);
      if (!passCheck.valid) {
        setErrorMsg(passCheck.error || 'Revisa tu contraseña y su confirmación.');
        return;
      }
    } else if (!password) {
      setErrorMsg('Ingresa tu contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await authenticateOrConfirmLocalMsnProfile({
        email,
        password,
        confirmPassword: needsFirstTimeConfirmation ? confirmPassword : undefined,
      });
      if (!result.ok || !result.profile || !result.session) {
        setErrorMsg(result.error || 'No se pudo confirmar el acceso en este navegador.');
        return;
      }
      setSavedProfiles(loadLocalMsnProfiles());
      setPassword('');
      setConfirmPassword('');
      onAuthenticated({ profile: result.profile, session: result.session });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo procesar el acceso local en este navegador.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-[520px] rounded-2xl bg-[#0B0817]/95 border border-cyan-500/35 shadow-[0_0_50px_rgba(34,211,238,0.14)] p-6 sm:p-7 space-y-5">
        {/* Identity Header */}
        <div className="flex items-center gap-3.5">
          <img
            src={AVATAR_ASSET_PATH}
            alt="Gadrael · Gameta IA"
            className="w-12 h-12 rounded-full object-cover object-top ring-2 ring-fuchsia-400/75 shadow-[0_0_18px_rgba(217,70,239,0.4)] shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-white">
              Iniciar sesión
            </h1>
            <p className="text-xs text-cyan-300 font-mono">
              Gameta IA · Cuenta @msndigital.com
            </p>
          </div>
        </div>

        {/* Mode Badge / Clarification */}
        <div className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500/15 to-cyan-500/15 border border-cyan-400/30 px-3.5 py-2.5 text-xs text-slate-200">
          <KeyRound className="w-4 h-4 text-cyan-300 shrink-0" />
          <span>
            {needsFirstTimeConfirmation
              ? 'Tu perfil ya existe en MSN: confirma tu contraseña la primera vez en este navegador para guardar el acceso.'
              : 'Perfil MSN guardado en este navegador: ingresa tu contraseña para entrar.'}
          </span>
        </div>

        {/* Visible MSN Account Notice */}
        <div className="rounded-xl bg-[#120D24] border border-cyan-400/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs text-slate-200 leading-relaxed">
            ¿No tienes cuenta <span className="font-mono text-cyan-300">@msndigital.com</span>? Crea
            tu cuenta en <span className="font-semibold text-white">MSN correo digital</span>
          </p>
          <a
            href={MSN_DIGITAL_SIGNUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/45 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <span>MSN correo digital</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Validation / Auth Error */}
        {errorMsg && (
          <div
            role="alert"
            data-testid="msn-auth-error"
            className="rounded-xl bg-red-500/15 border border-red-400/50 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Unified Sign-in Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          {savedProfiles.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-slate-400">
                Perfiles guardados en este navegador:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {savedProfiles.map((p) => {
                  const selected = normalizedEmail === normalizeMsnEmail(p.email);
                  return (
                    <button
                      key={p.email}
                      type="button"
                      onClick={() => {
                        setEmail(p.email);
                        setConfirmPassword('');
                        setErrorMsg(null);
                      }}
                      className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                        selected
                          ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                          : 'bg-[#070512] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <img
                        src={AVATAR_ASSET_PATH}
                        alt=""
                        aria-hidden="true"
                        className="w-5 h-5 rounded-full object-cover object-top ring-1 ring-fuchsia-400/60 shrink-0"
                      />
                      <span className="font-medium text-white">{getEmailProfileName(p.email)}</span>
                      <span className="text-slate-400 truncate max-w-[165px]">({p.email})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="msn-login-email" className="block text-xs font-medium text-slate-200">
              Correo @msndigital.com
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="msn-login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu.usuario@msndigital.com"
                className="w-full rounded-lg bg-[#070512] border border-white/15 pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Debe terminar exactamente en <span className="font-mono text-cyan-300">@msndigital.com</span>.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="msn-login-password"
              className="block text-xs font-medium text-slate-200"
            >
              {needsFirstTimeConfirmation ? 'Contraseña (mínimo 8 caracteres)' : 'Contraseña'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="msn-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsFirstTimeConfirmation ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  needsFirstTimeConfirmation ? 'Mínimo 8 caracteres' : 'Tu contraseña guardada'
                }
                className="w-full rounded-lg bg-[#070512] border border-white/15 pl-9 pr-10 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsFirstTimeConfirmation && (
            <div className="space-y-1.5">
              <label
                htmlFor="msn-login-confirm"
                className="block text-xs font-medium text-slate-200"
              >
                Confirmar contraseña (solo la primera vez en este navegador)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="msn-login-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña para confirmar"
                  className="w-full rounded-lg bg-[#070512] border border-white/15 pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-slate-950 text-sm font-bold hover:opacity-95 disabled:opacity-50 transition-opacity shadow-[0_0_20px_rgba(34,211,238,0.25)]"
          >
            {submitting
              ? 'Verificando acceso...'
              : needsFirstTimeConfirmation
                ? 'Confirmar y entrar'
                : 'Iniciar sesión'}
          </button>
        </form>

        {/* Honest Local Storage & Cryptography Disclosure */}
        <div className="pt-3 border-t border-white/10 flex items-start gap-2.5 text-[11px] text-slate-400 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-slate-300">{MSN_LOCAL_HONEST_NOTICE}</p>
            <p>
              La credencial se procesa en este navegador con salt aleatorio y hash SHA-256; nunca
              se guarda la contraseña en texto plano.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
