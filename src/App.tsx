import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Bell, ExternalLink, Globe2, LogOut, X } from 'lucide-react';
import {
  CreationRecord,
  KeepNoteRecord,
  deleteCreation,
  deleteKeepNote,
  getAccessToken,
  googleSignIn,
  initAuth,
  listCreations,
  listKeepNotes,
  logout,
  saveCreation,
  saveKeepNote,
  saveNodeTelemetry,
  updateKeepNote,
} from './lib/firebase';
import type { NodeRegistryEntry } from './utils/gametaMath';
import {
  AVATAR_ASSET_PATH,
  GAMETA_CORE_MEMORIES,
} from './data/gametaMemories';
import { ConfirmModal } from './components/ConfirmModal';
import { IntelligenceStudio } from './components/IntelligenceStudio';
import { DeveloperLaptopWorkspace } from './components/DeveloperLaptopWorkspace';
import { EmailNotificationDrawer } from './components/EmailNotificationDrawer';
import { SuperAgentGlobe } from './components/SuperAgentGlobe';
import { SxcanrCubeBackdrop } from './components/SxcanrCubeBackdrop';
import { ThreeSceneViewport } from './components/ThreeSceneViewport';
import { MultimediaStudio } from './components/MultimediaStudio';
import { VoiceAudioStudio } from './components/VoiceAudioStudio';
import { NodeMonitorWorkspace } from './components/NodeMonitorWorkspace';
import { SolarisCubeWorkspace } from './components/SolarisCubeWorkspace';
import { MsnAccessGate } from './components/MsnAccessGate';
import { MsnProfileMenu } from './components/MsnProfileMenu';
import {
  MsnLocalProfile,
  MsnLocalSession,
  loadActiveMsnSession,
  signOutLocalMsnSession,
} from './utils/msnLocalAuth';
import {
  AvatarScenarioId,
  EmailNotificationRecord,
  VisionSourceMode,
  pickScenarioForTab,
} from './utils/superAgent';

type TabId = 'studio' | 'laptop' | '3d' | 'media' | 'voice' | 'nodes' | 'solaris';

interface NavTab {
  id: TabId;
  label: string;
}

const NAV_TABS: NavTab[] = [
  { id: 'studio', label: 'Estudio IA' },
  { id: 'laptop', label: 'Laptop Dev' },
  { id: '3d', label: 'Escena 3D' },
  { id: 'media', label: 'Multimedia' },
  { id: 'voice', label: 'Voz y Audio' },
  { id: 'nodes', label: 'Monitor Nodos' },
  { id: 'solaris', label: 'Núcleo Solaris · Cubo' },
];

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

function parseInitialTab(): TabId {
  if (typeof window === 'undefined') return 'studio';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (param && NAV_TABS.some((t) => t.id === param)) {
    return param as TabId;
  }
  return 'studio';
}

export default function App() {
  const [msnAuth, setMsnAuth] = useState<{
    session: MsnLocalSession;
    profile: MsnLocalProfile;
  } | null>(() => loadActiveMsnSession());

  const [activeTab, setActiveTab] = useState<TabId>(parseInitialTab);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [nodes, setNodes] = useState<NodeRegistryEntry[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState('node-hydrogen');
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);
  const [gametaApiKeyConfigured, setGametaApiKeyConfigured] = useState(false);
  const [lastApiResponse, setLastApiResponse] = useState<Record<string, unknown> | null>(null);

  const [creations, setCreations] = useState<CreationRecord[]>([]);
  const [notes, setNotes] = useState<KeepNoteRecord[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [activeMemoryIds, setActiveMemoryIds] = useState<string[]>(() =>
    GAMETA_CORE_MEMORIES.map((m) => m.id),
  );
  const [avatarScenario, setAvatarScenario] = useState<AvatarScenarioId>(() =>
    pickScenarioForTab(parseInitialTab()),
  );
  const [globeOpen, setGlobeOpen] = useState(false);
  const [globeExpanded, setGlobeExpanded] = useState(true);
  const [globeSource, setGlobeSource] = useState<VisionSourceMode>('avatar');

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState<EmailNotificationRecord[]>([]);
  const [unreadMailCount, setUnreadMailCount] = useState(0);
  const [webhookProtected, setWebhookProtected] = useState(false);
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState(false);
  const lastUnreadRef = useRef(0);

  const [bridgeStatus, setBridgeStatus] = useState<string | null>(null);

  const callPostApi = useCallback(
    async (payload: {
      action: 'sync' | 'ping' | 'dispatch' | 'bridge';
      nodeId?: string;
      prompt?: string;
      bridgeTarget?: string;
    }) => {
      const res = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(String(data.error || 'Error al comunicar con POST /api'));
      }
      if (Array.isArray(data.nodes)) {
        setNodes(data.nodes as NodeRegistryEntry[]);
      }
      if (typeof data.apiKeyConfigured === 'boolean') {
        setApiKeyConfigured(data.apiKeyConfigured);
      }
      if (typeof data.gametaApiKeyConfigured === 'boolean') {
        setGametaApiKeyConfigured(data.gametaApiKeyConfigured);
      }
      setLastApiResponse(data);
      return data;
    },
    [],
  );

  const syncNodes = useCallback(async () => {
    try {
      await callPostApi({ action: 'sync' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo sincronizar con POST /api',
      });
    }
  }, [callPostApi]);

  const pingNode = useCallback(
    async (nodeId: string) => {
      try {
        setSelectedNodeId(nodeId);
        const data = await callPostApi({ action: 'ping', nodeId });
        const pinged = data.pingedNode as NodeRegistryEntry | undefined;
        if (pinged && user) {
          void saveNodeTelemetry({
            nodeId: pinged.id,
            model: pinged.model,
            status: pinged.status,
            latencyMs: pinged.latencyMs,
            summary: pinged.lastError || `Ping OK (${pinged.latencyMs} ms)`,
          }).catch(() => {});
        }
      } catch (err) {
        setNotice({
          type: 'error',
          text: err instanceof Error ? err.message : 'Error al probar nodo',
        });
      }
    },
    [callPostApi, user],
  );

  const dispatchNode = useCallback(
    async (nodeId: string, prompt: string) => {
      try {
        setSelectedNodeId(nodeId);
        const data = await callPostApi({ action: 'dispatch', nodeId, prompt });
        const dispatched = data.dispatchedNode as NodeRegistryEntry | undefined;
        if (dispatched && user) {
          void saveNodeTelemetry({
            nodeId: dispatched.id,
            model: dispatched.model,
            status: dispatched.status,
            latencyMs: dispatched.latencyMs,
            summary: String(data.output || '').slice(0, 300) || 'Despacho POST /api',
          }).catch(() => {});
        }
      } catch (err) {
        setNotice({
          type: 'error',
          text: err instanceof Error ? err.message : 'Error al despachar prueba a POST /api',
        });
      }
    },
    [callPostApi, user],
  );

  const syncBridge = useCallback(
    async (bridgeId: 'sistemobile' | 'centro-familiar' | 'msn-digital') => {
      try {
        const data = await callPostApi({ action: 'bridge', bridgeTarget: bridgeId });
        const bridgeInfo = data.connectedBridge as { name?: string; url?: string } | undefined;
        setBridgeStatus(
          `Puente enlazado con ${bridgeInfo?.name || bridgeId} vía POST /api (${new Date().toLocaleTimeString()})`,
        );
      } catch (err) {
        setBridgeStatus(
          err instanceof Error ? err.message : 'No se pudo registrar el puente en POST /api',
        );
      }
    },
    [callPostApi],
  );

  const openGlobeWithSource = useCallback((source: VisionSourceMode = 'avatar') => {
    setGlobeSource(source);
    setGlobeOpen(true);
    setGlobeExpanded(true);
  }, []);

  const refreshEmailNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/email');
      if (!res.ok) return;
      const data = (await res.json()) as {
        notifications?: EmailNotificationRecord[];
        unreadCount?: number;
        webhookProtected?: boolean;
      };
      const nextList = Array.isArray(data.notifications) ? data.notifications : [];
      const nextUnread = typeof data.unreadCount === 'number' ? data.unreadCount : 0;
      setEmailNotifications(nextList);
      setUnreadMailCount(nextUnread);
      setWebhookProtected(Boolean(data.webhookProtected));

      if (
        browserAlertsEnabled &&
        nextUnread > lastUnreadRef.current &&
        nextList[0] &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const newest = nextList[0];
        new Notification(
          newest.source === 'msn-digital' ? 'Nuevo correo MSN Digital' : 'Nuevo correo Gmail',
          { body: `${newest.sender}: ${newest.subject}` },
        );
      }
      lastUnreadRef.current = nextUnread;
    } catch {
      // Ignore transient poll errors silently
    }
  }, [browserAlertsEnabled]);

  const handleToggleBrowserAlerts = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotice({
        type: 'error',
        text: 'Tu navegador actual no soporta notificaciones emergentes.',
      });
      return;
    }
    if (browserAlertsEnabled) {
      setBrowserAlertsEnabled(false);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setBrowserAlertsEnabled(true);
      setNotice({
        type: 'success',
        text: 'Alertas emergentes activadas para Gmail y MSN Digital.',
      });
    } else {
      setNotice({
        type: 'error',
        text: 'Permiso de notificaciones denegado en el navegador.',
      });
    }
  }, [browserAlertsEnabled]);

  const handleMarkAllNotificationsRead = useCallback(async () => {
    const res = await fetch('/api/notifications/email/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'all' }),
    });
    if (res.ok) {
      await refreshEmailNotifications();
    }
  }, [refreshEmailNotifications]);

  const handleSendTestMsnAlert = useCallback(async () => {
    const res = await fetch('/api/notifications/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'msn-digital',
        sender: 'sistema@msndigital.com',
        subject: 'Confirmación de canal de alertas MSN Digital',
        snippet: 'El canal de notificaciones hacia Gameta está activo y verificado.',
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'No se pudo enviar la alerta de prueba.');
    }
    await refreshEmailNotifications();
  }, [refreshEmailNotifications]);

  const toggleMemory = useCallback((memoryId: string) => {
    setActiveMemoryIds((prev) =>
      prev.includes(memoryId) ? prev.filter((id) => id !== memoryId) : [...prev, memoryId],
    );
  }, []);

  const loadUserRecords = useCallback(async () => {
    try {
      const [loadedCreations, loadedNotes] = await Promise.all([
        listCreations(),
        listKeepNotes(),
      ]);
      setCreations(loadedCreations);
      setNotes(loadedNotes);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error al cargar datos de Firestore',
      });
    }
  }, []);

  useEffect(() => {
    if (!msnAuth) return;
    void syncNodes();
    void refreshEmailNotifications();
    const timer = window.setInterval(() => {
      void refreshEmailNotifications();
    }, 25000);
    return () => window.clearInterval(timer);
  }, [msnAuth, syncNodes, refreshEmailNotifications]);

  const handleMsnSignOut = useCallback(() => {
    signOutLocalMsnSession();
    setMsnAuth(null);
    setGlobeOpen(false);
    setNotificationsOpen(false);
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth((authUser) => {
      setUser(authUser);
      if (authUser) {
        void loadUserRecords();
      } else {
        setCreations([]);
        setNotes([]);
      }
    });
    return () => unsubscribe();
  }, [loadUserRecords]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setNotice(null);
    try {
      const { user: signedInUser } = await googleSignIn();
      setUser(signedInUser);
      await loadUserRecords();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setCreations([]);
    setNotes([]);
  };

  const handleSaveCreation = async (item: Omit<CreationRecord, 'id' | 'ownerId'>) => {
    const saved = await saveCreation(item);
    setCreations((prev) => [saved, ...prev]);
  };

  const handleRequestDeleteCreation = (id: string) => {
    setPendingConfirm({
      title: 'Eliminar creación guardada',
      description: 'Esta acción eliminará el registro de tu biblioteca personal en Firestore.',
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        await deleteCreation(id);
        setCreations((prev) => prev.filter((c) => c.id !== id));
      },
    });
  };

  const handleSaveNote = async (title: string, body: string) => {
    const saved = await saveKeepNote({
      title,
      body,
      category: 'prompt',
      pinned: false,
    });
    setNotes((prev) => [saved, ...prev]);
  };

  const handleCreateNoteFromWorkspace = async (note: Omit<KeepNoteRecord, 'id' | 'ownerId'>) => {
    const saved = await saveKeepNote(note);
    setNotes((prev) => [saved, ...prev]);
  };

  const handleRequestTogglePin = (note: KeepNoteRecord) => {
    setPendingConfirm({
      title: note.pinned ? 'Desfijar nota' : 'Fijar nota en Workspace',
      description: `¿Deseas ${note.pinned ? 'desfijar' : 'fijar'} "${note.title}" en tu lista de notas?`,
      confirmLabel: note.pinned ? 'Desfijar' : 'Fijar',
      onConfirm: async () => {
        await updateKeepNote(note.id, { pinned: !note.pinned });
        setNotes((prev) =>
          prev.map((n) => (n.id === note.id ? { ...n, pinned: !n.pinned } : n)),
        );
      },
    });
  };

  const handleRequestDeleteNote = (note: KeepNoteRecord) => {
    setPendingConfirm({
      title: 'Eliminar nota',
      description: `Se eliminará permanentemente la nota "${note.title}" de tu espacio en Firestore.`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        await deleteKeepNote(note.id);
        setNotes((prev) => prev.filter((n) => n.id !== note.id));
      },
    });
  };

  const handleRequestCreateMeet = (
    onCreated: (space: { name: string; meetingUri: string; meetingCode: string }) => void,
  ) => {
    setPendingConfirm({
      title: 'Crear sala en Google Meet',
      description:
        'Gameta solicitará a Google Meet API la creación de un nuevo espacio de reunión asociado a tu cuenta de Google.',
      confirmLabel: 'Crear sala Meet',
      onConfirm: async () => {
        const token = getAccessToken();
        if (!token) {
          throw new Error(
            'Tu token de Google Meet no está activo en esta sesión. Cierra sesión y vuelve a iniciar sesión con Google para autorizar Meet.',
          );
        }
        const res = await fetch('https://meet.googleapis.com/v2/spaces', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        });
        const data = (await res.json()) as {
          name?: string;
          meetingUri?: string;
          meetingCode?: string;
          error?: { message?: string };
        };
        if (!res.ok || !data.meetingUri) {
          throw new Error(
            data.error?.message || `Google Meet API respondió con estado ${res.status}`,
          );
        }
        onCreated({
          name: data.name || `meet-${Date.now()}`,
          meetingUri: data.meetingUri,
          meetingCode: data.meetingCode || 'Sala activa',
        });
        setNotice({
          type: 'success',
          text: `Sala de Google Meet creada: ${data.meetingCode || data.meetingUri}`,
        });
      },
    });
  };

  if (!msnAuth) {
    return (
      <div className="relative min-h-screen bg-[#050207] text-slate-100 flex flex-col">
        <SxcanrCubeBackdrop />
        <MsnAccessGate onAuthenticated={(auth) => setMsnAuth(auth)} />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#050207] text-slate-100 flex flex-col">
      {activeTab !== '3d' && <SxcanrCubeBackdrop />}

      {/* Top Bar: 3 clearly separated zones (Brand / Nav / Auth + Profile) */}
      <header className="sticky top-0 z-30 bg-[#08040B]/84 border-b border-red-500/25">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-5 min-h-[4.25rem] py-2 flex flex-wrap md:flex-nowrap items-center justify-between gap-3 md:gap-4">
          {/* Zone 1: Brand Wordmark + Pink-Haired Musa Avatar */}
          <div className="flex items-center gap-2 shrink-0">
            <img
              src={AVATAR_ASSET_PATH}
              alt="Perfil Gameta"
              className="w-8 h-8 rounded-full object-cover object-top ring-2 ring-fuchsia-400/75 shadow-[0_0_16px_rgba(217,70,239,0.45)]"
            />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              Gameta
            </span>
          </div>

          {/* Zone 2: Primary Navigation (single-line per button, wraps cleanly on narrow viewports) */}
          <nav
            aria-label="Módulos principales de Gameta"
            className="order-3 md:order-2 w-full md:w-auto flex flex-wrap md:flex-nowrap items-center gap-1"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setAvatarScenario(pickScenarioForTab(tab.id));
                  }}
                  className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] xl:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-slate-950 font-semibold shadow-[0_0_14px_rgba(34,211,238,0.28)]'
                      : 'text-slate-200 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Globe Superagent, Mail Notifications, MSN Local Profile & Google Account */}
          <div className="order-2 md:order-3 w-full md:w-auto flex flex-wrap md:flex-nowrap items-center justify-end gap-2 md:shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!globeOpen) {
                  openGlobeWithSource('avatar');
                } else {
                  setGlobeExpanded((v) => !v);
                }
              }}
              aria-label="Activar globo en vivo de superagente"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                globeOpen
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-[#140D28] border-fuchsia-400/40 text-fuchsia-200 hover:border-cyan-400/70'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">Globo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotificationsOpen(true);
                void refreshEmailNotifications();
              }}
              aria-label="Abrir alertas de correo Gmail y MSN Digital"
              className="relative p-2 rounded-lg bg-[#140D28] border border-white/15 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200 transition-colors shrink-0"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadMailCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadMailCount > 9 ? '9+' : unreadMailCount}
                </span>
              )}
            </button>

            <a
              href="https://sistemobile.ai.studio/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void syncBridge('sistemobile')}
              className="hidden 2xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#140D28] border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:border-fuchsia-400/70 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>Sistemobile</span>
              <ExternalLink className="w-3.5 h-3.5 text-cyan-300" />
            </a>

            <MsnProfileMenu profile={msnAuth.profile} onSignOut={handleMsnSignOut} />

            {user ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-300 max-w-[140px] truncate hidden sm:inline">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121720] border border-white/10 text-xs font-medium text-slate-200 hover:border-white/25 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-400" />
                  <span>Salir</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authLoading}
                aria-label="Iniciar sesión con Google"
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {authLoading ? (
                      'Conectando...'
                    ) : (
                      <>
                        <span className="hidden 2xl:inline">Iniciar sesión con </span>Google
                      </>
                    )}
                  </span>
                </div>
              </button>
            )}
          </div>
        </div>
      </header>

      {notice && (
        <div className="relative z-10 max-w-[1360px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
              notice.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Cerrar notificación"
              className="p-1 hover:opacity-80"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="relative z-10 flex-1">
        {activeTab === 'studio' && (
          <IntelligenceStudio
            creations={creations}
            isSignedIn={Boolean(user)}
            activeMemoryIds={activeMemoryIds}
            onSaveCreation={handleSaveCreation}
            onDeleteCreation={handleRequestDeleteCreation}
            onSaveNote={handleSaveNote}
            onRefreshNodes={syncNodes}
          />
        )}

        {activeTab === 'laptop' && (
          <DeveloperLaptopWorkspace
            activeMemoryIds={activeMemoryIds}
            onToggleMemory={toggleMemory}
            onSyncBridge={syncBridge}
            bridgeStatus={bridgeStatus}
            scenario={avatarScenario}
            onSelectScenario={setAvatarScenario}
            onOpenGlobe={openGlobeWithSource}
            onOpenNotifications={() => {
              setNotificationsOpen(true);
              void refreshEmailNotifications();
            }}
            unreadMailCount={unreadMailCount}
            isSignedIn={Boolean(user)}
            onSaveToMemory={handleSaveNote}
            onRefreshNodes={syncNodes}
          />
        )}

        {activeTab === '3d' && (
          <ThreeSceneViewport
            nodes={nodes}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onPingNode={pingNode}
          />
        )}

        {activeTab === 'media' && (
          <MultimediaStudio
            isSignedIn={Boolean(user)}
            onSaveCreation={handleSaveCreation}
            onRefreshNodes={syncNodes}
          />
        )}

        {activeTab === 'voice' && <VoiceAudioStudio onRefreshNodes={syncNodes} />}

        {activeTab === 'nodes' && (
          <NodeMonitorWorkspace
            nodes={nodes}
            apiKeyConfigured={apiKeyConfigured}
            gametaApiKeyConfigured={gametaApiKeyConfigured}
            lastApiResponse={lastApiResponse}
            onSyncNodes={syncNodes}
            onPingNode={pingNode}
            onDispatchNode={dispatchNode}
            isSignedIn={Boolean(user)}
            notes={notes}
            onCreateNote={handleCreateNoteFromWorkspace}
            onRequestTogglePin={handleRequestTogglePin}
            onRequestDeleteNote={handleRequestDeleteNote}
            onRequestCreateMeet={handleRequestCreateMeet}
          />
        )}

        {activeTab === 'solaris' && <SolarisCubeWorkspace />}
      </main>

      <SuperAgentGlobe
        open={globeOpen}
        expanded={globeExpanded}
        scenario={avatarScenario}
        activeMemoryIds={activeMemoryIds}
        initialSource={globeSource}
        onToggleExpand={() => setGlobeExpanded((v) => !v)}
        onClose={() => setGlobeOpen(false)}
        onScenarioChange={setAvatarScenario}
        onRefreshNodes={syncNodes}
      />

      <EmailNotificationDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={emailNotifications}
        unreadCount={unreadMailCount}
        webhookProtected={webhookProtected}
        isSignedIn={Boolean(user)}
        userEmail={user?.email ?? null}
        browserAlertsEnabled={browserAlertsEnabled}
        onToggleBrowserAlerts={handleToggleBrowserAlerts}
        onRefresh={refreshEmailNotifications}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onSendTestMsnAlert={handleSendTestMsnAlert}
        onSyncMsnBridge={() => syncBridge('msn-digital')}
      />

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        destructive={pendingConfirm?.destructive}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm;
          setPendingConfirm(null);
          if (action) {
            void action.onConfirm().catch((err) => {
              setNotice({
                type: 'error',
                text: err instanceof Error ? err.message : 'No se pudo completar la acción',
              });
            });
          }
        }}
      />
    </div>
  );
}
