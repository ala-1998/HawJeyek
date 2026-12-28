import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import { useToastStore } from '../store/toast.store';
import Avatar from '../components/Avatar';
import ImageUploader from '../components/ImageUploader';
import {
  fetchNotificationDiagnosticUser,
  type NotificationDiagnosticUser,
  updateMyAvatar,
} from '../api/user.api';
import { getFcmTokenAndRegister } from '../utils/notifications';
import { isIOS, isSafariTab, isStandalone } from '../utils/platformDetect';
import { showWebNotification } from '../utils/webNotification';
import { usePersistentRingtone } from '../hooks/usePersistentRingtone';

type ProfileIconName = 'person' | 'email' | 'phone' | 'bell' | 'language' | 'help' | 'logout';

function ProfileIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: ProfileIconName;
  className?: string;
}) {
  const paths: Record<ProfileIconName, ReactNode> = {
    person: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c.7-4.1 3.5-6 8-6s7.3 1.9 8 6" />
      </>
    ),
    email: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    phone: <path d="M7 3h10v18H7zM11 18h2" />,
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    language: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.6 9a2.5 2.5 0 1 1 4.7 1.2c-.8 1.2-2.3 1.4-2.3 3.3M12 17h.01" />
      </>
    ),
    logout: <path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />,
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function ProfileSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-6">
      <h2 className="text-base font-black">{title}</h2>
      <div className="mt-3 overflow-hidden rounded-[24px] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
        {children}
      </div>
    </section>
  );
}

function InfoRow({
  icon,
  label,
  value,
  last = false,
}: {
  icon: ProfileIconName;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-4 px-4 py-4 ${
        last ? '' : 'border-b border-surface'
      }`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bg text-text-secondary">
        <ProfileIcon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-text-tertiary">{label}</p>
        <p className="mt-0.5 truncate text-[15px] font-bold">{value}</p>
      </div>
    </div>
  );
}

export default function CourierProfilePage({
  roleLabel = 'LIVREUR',
  fallbackName = 'Livreur',
}: {
  roleLabel?: string;
  fallbackName?: string;
}) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateUser = useAuthStore((state) => state.updateUser);
  const showToast = useToastStore((state) => state.show);
  const navigate = useNavigate();
  const { enableSound, audioUnlocked } = usePersistentRingtone();
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    typeof Notification !== 'undefined' &&
      Notification.permission === 'granted',
  );
  const [notificationsBusy, setNotificationsBusy] = useState(false);
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [serviceWorkersActive, setServiceWorkersActive] = useState(false);
  const [fcmTokenRegistered, setFcmTokenRegistered] = useState(false);
  const [fcmTokenCount, setFcmTokenCount] = useState(0);
  const [fcmTokenPreview, setFcmTokenPreview] = useState('');
  const [showIosInstallInstructions, setShowIosInstallInstructions] =
    useState(false);

  const applyFcmDiagnostics = useCallback(
    (diagnosticUser: NotificationDiagnosticUser) => {
      const tokens = [
        ...new Set(
          [diagnosticUser.fcmToken, ...(diagnosticUser.fcmTokens ?? [])].filter(
            (value): value is string => Boolean(value),
          ),
        ),
      ];
      setFcmTokenRegistered(tokens.length > 0);
      setFcmTokenCount(tokens.length);
      const token = tokens[0] ?? '';
      setFcmTokenPreview(
        token.length > 18 ? `${token.slice(0, 9)}…${token.slice(-6)}` : token,
      );
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const loadDiagnostics = async () => {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        if (active) setServiceWorkersActive(registrations.length > 0);
      }
      try {
        const diagnosticUser = await fetchNotificationDiagnosticUser();
        if (active) applyFcmDiagnostics(diagnosticUser);
      } catch {
        if (active) {
          setFcmTokenRegistered(false);
          setFcmTokenCount(0);
          setFcmTokenPreview('');
        }
      }
    };
    void loadDiagnostics();
    return () => {
      active = false;
    };
  }, [applyFcmDiagnostics]);

  async function enableNotifications() {
    if (notificationsBusy) return;
    setNotificationsBusy(true);
    try {
      if (typeof Notification === 'undefined') {
        throw new Error('Les notifications Web ne sont pas prises en charge.');
      }
      const permissionRequest =
        Notification.permission === 'granted'
          ? Promise.resolve(Notification.permission)
          : Notification.requestPermission();
      const permission = await permissionRequest;
      if (permission !== 'granted') {
        setNotificationsEnabled(false);
        showToast('Autorisation de notification refusée.', 'error');
        return;
      }

      const token = await getFcmTokenAndRegister();
      if (token) {
        setNotificationsEnabled(true);
        applyFcmDiagnostics(await fetchNotificationDiagnosticUser());
        showToast('Notifications activées.');
      } else {
        setNotificationsEnabled(false);
        showToast('Autorisation de notification refusée.', 'error');
      }
    } catch (error) {
      setNotificationsEnabled(false);
      showToast(
        error instanceof Error
          ? error.message
          : "Impossible d'activer les notifications.",
        'error',
      );
    } finally {
      setNotificationsBusy(false);
    }
  }

  async function saveAvatar(avatar: string) {
    setAvatarSaving(true);
    try {
      const updatedUser = await updateMyAvatar(avatar);
      updateUser(updatedUser);
      showToast('Photo de profil mise à jour.');
    } catch (error) {
      const message =
        typeof error === 'object' &&
        error !== null &&
        'response' in error &&
        typeof error.response === 'object' &&
        error.response !== null &&
        'data' in error.response &&
        typeof error.response.data === 'object' &&
        error.response.data !== null &&
        'message' in error.response.data &&
        typeof error.response.data.message === 'string'
          ? error.response.data.message
          : error instanceof Error
            ? error.message
            : 'Impossible de mettre à jour la photo de profil.';
      showToast(message, 'error');
      throw error;
    } finally {
      setAvatarSaving(false);
    }
  }

  function confirmLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  async function testRingtone() {
    const enabled = await enableSound();
    showToast(
      enabled ? 'Sonnerie testée.' : 'Le son n’a pas pu être activé.',
      enabled ? 'success' : 'error',
    );
  }

  async function testNotification() {
    const sent = await showWebNotification('Test', { body: 'Test' });
    showToast(sent ? 'Notification testée.' : 'Permission ou PWA requise.', sent ? 'success' : 'error');
  }

  return (
    <main className="min-h-screen bg-bg pb-8 text-ink-black">
      <header className="rounded-b-[40px] bg-white px-5 pb-[30px] pt-[70px] shadow-[0_10px_20px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <div className="rounded-full bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark p-1 shadow-[0_6px_20px_rgba(255,193,7,0.35)]">
            <Avatar
              src={user?.avatar}
              name={user?.name ?? fallbackName}
              size="lg"
              className="bg-white text-brand-dark"
            />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight">
            {user?.name ?? fallbackName}
          </h1>
          <p className="mt-1 text-sm font-medium text-text-secondary">
            {user?.email ?? ''}
          </p>
          <span className="mt-4 rounded-full bg-ink-black px-4 py-2 text-xs font-black tracking-wider text-brand-yellow">
            {roleLabel}
          </span>
          <div className="mt-5 w-full max-w-xs text-left">
            <ImageUploader
              imageUrl={user?.avatar}
              onUploadSuccess={saveAvatar}
              buttonLabel="Changer ma photo"
            />
            {avatarSaving && (
              <p className="mt-2 text-center text-xs font-semibold text-text-secondary" role="status">
                Mise à jour du profil...
              </p>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-5">
        <ProfileSection title="Informations personnelles">
          <InfoRow icon="person" label="Nom complet" value={user?.name ?? ''} />
          <InfoRow icon="email" label="Email" value={user?.email ?? ''} />
          <InfoRow
            icon="phone"
            label="Téléphone"
            value={user?.phone ?? 'Non renseigné'}
            last
          />
        </ProfileSection>

        <ProfileSection title="Paramètres">
          <div className="flex items-center gap-4 px-4 py-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bg">
              <ProfileIcon name="bell" />
            </span>
            <span className="flex-1 text-[15px] font-bold">Notifications</span>
            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              aria-label={notificationsEnabled ? 'Notifications activées' : 'Autoriser les notifications'}
              disabled={notificationsBusy || notificationsEnabled}
              onClick={() => void enableNotifications()}
              className={`min-h-8 rounded-full px-3 text-xs font-black transition-colors disabled:cursor-default ${
                notificationsEnabled
                  ? 'bg-success/10 text-success'
                  : 'bg-brand-yellow text-ink-black'
              }`}
            >
              {notificationsBusy
                ? 'Activation...'
                : notificationsEnabled
                  ? 'Notifications activées'
                  : 'Autoriser les notifications'}
            </button>
          </div>
          <div className="flex w-full items-center gap-4 border-t border-surface px-4 py-4 text-left">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bg">
              <ProfileIcon name="language" />
            </span>
            <span className="flex-1 text-[15px] font-bold">Langue</span>
            <span className="text-sm font-semibold text-text-tertiary">
              Français
            </span>
            <span className="text-xl text-text-tertiary">›</span>
          </div>
        </ProfileSection>

        <ProfileSection title="Diagnostic des notifications">
          {[
            ['PWA installée', isStandalone()],
            [
              'Permission notifications',
              typeof Notification !== 'undefined' &&
                Notification.permission === 'granted',
            ],
            ['Service Worker actif', serviceWorkersActive],
            [
              'Son autorisé',
              audioUnlocked,
            ],
            ['FCM token enregistré', fcmTokenRegistered],
          ].map(([label, enabled]) => (
            <div
              key={String(label)}
              className="flex items-center justify-between border-b border-surface px-4 py-3"
            >
              <span className="text-sm font-bold">{String(label)}</span>
              <span className={enabled ? 'font-black text-success' : 'font-black text-danger'}>
                {enabled ? '✓' : '✗'}
              </span>
            </div>
          ))}
          <div className="border-b border-surface px-4 py-3">
            <p className="text-sm font-bold">
              Tokens FCM côté serveur : {fcmTokenCount}
            </p>
            <p className="mt-1 break-all text-xs font-semibold text-text-secondary">
              Token : {fcmTokenPreview || 'Aucun'}
            </p>
          </div>
          {isSafariTab() && (
            <p className="mx-4 my-3 rounded-xl border border-brand-orange/30 bg-brand-yellow/10 p-3 text-xs font-bold text-brand-dark">
              Ouvrez HawJeyek depuis l’icône sur votre écran d’accueil (pas
              depuis Safari). Pour installer : Partager → Sur l’écran d’accueil.
            </p>
          )}
          {isIOS() && !isStandalone() && (
            <p className="mx-4 my-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-black text-danger">
              Notifications indisponibles dans Safari. Installez la PWA.
            </p>
          )}
          {(!isIOS() || isStandalone()) && (
            <button
              type="button"
              onClick={() => void enableNotifications()}
              disabled={notificationsBusy}
              className="mx-4 my-3 min-h-11 rounded-xl border border-brand-dark/20 px-4 text-xs font-black disabled:opacity-60"
            >
              {notificationsBusy
                ? 'Réenregistrement...'
                : !notificationsEnabled
                  ? 'Autoriser les notifications'
                  : fcmTokenRegistered
                    ? 'Réenregistrer les notifications'
                    : 'Enregistrer les notifications'}
            </button>
          )}
          {isIOS() && !isStandalone() && (
            <button
              type="button"
              onClick={() =>
                setShowIosInstallInstructions((visible) => !visible)
              }
              className="mx-4 my-2 min-h-11 rounded-xl border border-brand-dark/20 px-4 text-xs font-black"
            >
              Installer sur l’écran d’accueil
            </button>
          )}
          <div className="flex gap-2 p-4">
            <button
              type="button"
              onClick={() => void testRingtone()}
              className="min-h-11 flex-1 rounded-[12px] border border-brand-yellow bg-brand-yellow/10 text-xs font-black"
            >
              Tester la sonnerie
            </button>
            <button
              type="button"
              onClick={() => void testNotification()}
              className="min-h-11 flex-1 rounded-[12px] border border-brand-dark/20 bg-bg text-xs font-black"
            >
              Tester la notification
            </button>
          </div>
          <button
            type="button"
            onClick={() => void enableSound()}
            className="mx-4 mb-4 min-h-11 rounded-[12px] border border-brand-yellow bg-brand-yellow/10 text-xs font-black"
          >
            Activer le son
          </button>
        </ProfileSection>

        {isIOS() && showIosInstallInstructions && (
          <ProfileSection title="Comment recevoir les notifications sur iPhone">
            {[
              'Ouvrir Safari (pas Chrome)',
              'Aller sur haw-jeyek.vercel.app',
              'Appuyer sur l’icône Partager (carré avec flèche)',
              'Choisir « Sur l’écran d’accueil »',
              'Ouvrir HawJeyek depuis l’icône',
              'Autoriser les notifications',
            ].map((step, index) => (
              <div
                key={step}
                className="flex items-start gap-3 border-b border-surface px-4 py-3.5 last:border-0"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-yellow text-xs font-black">
                  {index + 1}
                </span>
                <span className="pt-1 text-sm font-bold">{step}</span>
              </div>
            ))}
          </ProfileSection>
        )}

        <ProfileSection title="Support">
          <button
            type="button"
            onClick={() => showToast('Centre d’aide bientôt disponible.')}
            className="flex w-full items-center gap-4 px-4 py-4 text-left"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bg">
              <ProfileIcon name="help" />
            </span>
            <span className="flex-1 text-[15px] font-bold">Centre d’aide</span>
            <span className="text-xl text-text-tertiary">›</span>
          </button>
        </ProfileSection>

        <button
          type="button"
          onClick={() => setShowLogoutConfirmation(true)}
          className="mt-8 flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-danger/10 font-extrabold text-danger"
        >
          <ProfileIcon name="logout" />
          Déconnexion
        </button>
        <p className="mt-6 text-center text-xs font-semibold text-text-tertiary">
          HawJeyek v1.0.0
        </p>
      </div>

      {showLogoutConfirmation && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-black/40 px-5"
          onClick={() => setShowLogoutConfirmation(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            className="w-full max-w-sm rounded-[18px] bg-white p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="logout-title" className="text-lg font-extrabold">
              Déconnexion
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              Voulez-vous vraiment vous déconnecter ?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLogoutConfirmation(false)}
                className="rounded-[14px] px-4 py-2.5 font-bold text-text-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmLogout}
                className="rounded-[14px] bg-danger px-4 py-2.5 font-bold text-white"
              >
                Oui
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
