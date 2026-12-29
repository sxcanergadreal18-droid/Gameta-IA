import React, { useState } from 'react';
import { Bell, CheckCheck, ExternalLink, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { EmailNotificationRecord } from '../utils/superAgent';

interface EmailNotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: EmailNotificationRecord[];
  unreadCount: number;
  webhookProtected: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  browserAlertsEnabled: boolean;
  onToggleBrowserAlerts: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onSendTestMsnAlert: () => Promise<void>;
  onSyncMsnBridge: () => Promise<void>;
}

export const EmailNotificationDrawer: React.FC<EmailNotificationDrawerProps> = ({
  open,
  onClose,
  notifications,
  unreadCount,
  webhookProtected,
  isSignedIn,
  userEmail,
  browserAlertsEnabled,
  onToggleBrowserAlerts,
  onRefresh,
  onMarkAllRead,
  onSendTestMsnAlert,
  onSyncMsnBridge,
}) => {
  const [testing, setTesting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setStatusMessage(null);
    try {
      await onSendTestMsnAlert();
      setStatusMessage('Alerta de prueba recibida por el canal /api/notifications/email.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'No se pudo probar la notificación.');
    } finally {
      setTesting(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Centro de notificaciones de correo"
      data-testid="email-notification-drawer"
      className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-[#0B0716]/98 border-l border-cyan-400/35 shadow-2xl flex flex-col"
    >
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-cyan-300" />
          <div>
            <h2 className="text-sm font-display font-semibold text-white">
              Alertas de Correo · Gmail y MSN Digital
            </h2>
            <p className="text-[11px] text-slate-400">
              {unreadCount > 0 ? `${unreadCount} sin leer` : 'Sin alertas pendientes'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de notificaciones"
          className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Security note */}
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 flex items-start gap-2.5 text-xs text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Por seguridad, Gameta nunca guarda ni rellena contraseñas. Inicia sesión directamente en Gmail con Google o en el portal oficial de MSN Digital.
          </p>
        </div>

        {/* Account Cards */}
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-[#120D24] border border-cyan-400/30 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <Mail className="w-3.5 h-3.5 text-cyan-300" />
                <span>MSN Digital Correo</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-300">
                {webhookProtected ? 'Webhook con llave' : 'Webhook listo'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Portal conectado: <span className="font-mono text-cyan-200">msn-digital.ai.studio</span>. Cualquier alerta enviada a <span className="font-mono text-fuchsia-300">POST /api/notifications/email</span> aparece aquí al instante.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <a
                href="https://msn-digital.ai.studio"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void onSyncMsnBridge()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors"
              >
                <span>Abrir MSN Digital</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={testing || webhookProtected}
                title={webhookProtected ? 'Requiere encabezado x-webhook-secret externo' : 'Enviar aviso de verificación'}
                className="py-1.5 px-3 rounded-lg bg-[#090512] border border-white/15 text-xs text-slate-200 hover:border-cyan-400/50 disabled:opacity-45"
              >
                {testing ? 'Enviando...' : 'Probar alerta'}
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#120D24] border border-fuchsia-400/30 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <Mail className="w-3.5 h-3.5 text-fuchsia-300" />
                <span>Gmail</span>
              </span>
              <span className="text-[10px] font-mono text-fuchsia-300">
                {isSignedIn ? 'Sesión Google' : 'Desconectado'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              {isSignedIn
                ? `Cuenta activa: ${userEmail || 'Google'}. Autoriza lectura de Gmail en el panel de integración para recibir avisos reales de mensajes nuevos.`
                : 'Inicia sesión con Google en la barra superior para conectar avisos seguros de Gmail sin compartir contraseñas.'}
            </p>
          </div>
        </div>

        {/* Browser Push Alert Toggle */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#070512] border border-white/10">
          <div className="text-xs text-slate-200">
            Alertas emergentes del dispositivo
            <div className="text-[10px] text-slate-400">Confirma al instante cuando llegue un aviso</div>
          </div>
          <button
            type="button"
            onClick={() => void onToggleBrowserAlerts()}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              browserAlertsEnabled
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-[#120D24] border-white/15 text-slate-300 hover:border-cyan-400/50'
            }`}
          >
            {browserAlertsEnabled ? 'Activas' : 'Activar'}
          </button>
        </div>

        {statusMessage && (
          <div className="text-xs text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 rounded-lg px-3 py-2">
            {statusMessage}
          </div>
        )}

        {/* Notifications List */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Bandeja de alertas</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
              >
                <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void onMarkAllRead()}
                  className="inline-flex items-center gap-1 text-[11px] text-fuchsia-300 hover:text-fuchsia-200"
                >
                  <CheckCheck className="w-3 h-3" />
                  <span>Marcar leídas</span>
                </button>
              )}
            </div>
          </div>

          {notifications.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#070512] border border-white/10 text-xs text-slate-400 text-center">
              Aún no han llegado notificaciones de Gmail o MSN Digital en esta sesión.
            </div>
          ) : (
            <div className="space-y-2">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3 rounded-xl border space-y-1 ${
                    n.read
                      ? 'bg-[#070512] border-white/10 opacity-75'
                      : 'bg-[#120D24] border-cyan-400/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase text-cyan-300">
                      {n.source === 'msn-digital' ? 'MSN Digital' : 'Gmail'}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(n.receivedAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white">{n.subject}</div>
                  <div className="text-[11px] text-fuchsia-200 truncate">{n.sender}</div>
                  {n.snippet && <p className="text-[11px] text-slate-300 leading-snug">{n.snippet}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
