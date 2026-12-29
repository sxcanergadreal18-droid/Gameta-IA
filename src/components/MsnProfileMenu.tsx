import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ExternalLink, LogOut, ShieldCheck, X } from 'lucide-react';
import { AVATAR_ASSET_PATH } from '../data/gametaMemories';
import {
  MSN_DIGITAL_SIGNUP_URL,
  MSN_LOCAL_HONEST_NOTICE,
  MsnLocalProfile,
  getEmailProfileName,
} from '../utils/msnLocalAuth';

interface MsnProfileMenuProps {
  profile: MsnLocalProfile;
  onSignOut: () => void;
}

function formatCreatedAt(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export const MsnProfileMenu: React.FC<MsnProfileMenuProps> = ({ profile, onSignOut }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const profileName = getEmailProfileName(profile.email);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Ver perfil MSN ${profileName}`}
        data-testid="msn-profile-trigger"
        className={`inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border text-xs transition-colors whitespace-nowrap shrink-0 ${
          open
            ? 'bg-cyan-500/15 border-cyan-400 text-white'
            : 'bg-[#140D28] border-cyan-400/35 text-slate-100 hover:border-cyan-300'
        }`}
      >
        <img
          src={AVATAR_ASSET_PATH}
          alt={profileName}
          className="w-6 h-6 rounded-full object-cover object-top ring-1 ring-fuchsia-400/75 shrink-0"
        />
        <span className="max-w-[96px] sm:max-w-[140px] truncate font-medium text-white">
          {profileName}
        </span>
      </button>

      <a
        href={MSN_DIGITAL_SIGNUP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#140D28] border border-cyan-400/35 text-xs font-medium text-cyan-200 hover:border-cyan-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
      >
        <span>MSN correo digital</span>
        <ExternalLink className="w-3 h-3 text-cyan-300" />
      </a>

      <button
        type="button"
        onClick={onSignOut}
        data-testid="msn-sign-out-button"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#140D28] border border-fuchsia-400/40 text-xs font-medium text-fuchsia-200 hover:border-fuchsia-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
      >
        <LogOut className="w-3.5 h-3.5" />
        <span>Cerrar sesión</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Perfil de MSN"
          data-testid="msn-profile-panel"
          className="absolute right-0 top-full mt-2 w-[310px] sm:w-[340px] rounded-xl bg-[#0B0817] border border-cyan-400/40 shadow-[0_12px_40px_rgba(0,0,0,0.65)] p-4 space-y-3 z-50"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={AVATAR_ASSET_PATH}
                alt={profileName}
                className="w-10 h-10 rounded-full object-cover object-top ring-2 ring-fuchsia-400/75 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-display font-semibold text-white truncate">
                  {profileName}
                </div>
                <div className="text-xs font-mono text-cyan-300 truncate">{profile.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar panel de perfil"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-lg bg-[#070512] border border-white/10 p-2.5 flex items-center gap-2 text-xs text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
            <span>Confirmado: {formatCreatedAt(profile.createdAt)}</span>
          </div>

          <a
            href={MSN_DIGITAL_SIGNUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-between gap-2 rounded-lg bg-cyan-500/15 border border-cyan-400/40 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 transition-colors"
          >
            <span>MSN correo digital</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>

          <div className="rounded-lg bg-cyan-500/10 border border-cyan-400/30 p-3 flex items-start gap-2 text-xs text-cyan-100 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
            <span>{MSN_LOCAL_HONEST_NOTICE}</span>
          </div>
        </div>
      )}
    </div>
  );
};
