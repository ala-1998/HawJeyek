import { useCallback, useEffect, useState } from 'react';
import { fetchNotificationDiagnosticUser } from '../api/user.api';
import { isIOS, isSafariTab, isStandalone } from '../utils/platformDetect';
import { showWebNotification } from '../utils/webNotification';
import {
  getFcmTokenAndRegister,
  requestNotificationPermissionAndGetToken,
} from '../utils/notifications';
import { usePersistentRingtone } from '../hooks/usePersistentRingtone';

export default function NotificationsDebugPage() {
  const [registrations, setRegistrations] = useState(0);
  const [fcmRegistered, setFcmRegistered] = useState(false);
  const [fcmTokenCount, setFcmTokenCount] = useState(0);
  const [fcmTokenPreview, setFcmTokenPreview] = useState('');
  const [permission, setPermission] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const [showInstallInstructions, setShowInstallInstructions] = useState(false);
  const [actionError, setActionError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(
    localStorage.getItem('hawjeyek_audio_unlocked') === 'true',
  );
  const { enableSound } = usePersistentRingtone();

  const applyFcmDiagnostics = useCallback(
    (diagnosticUser: Awaited<ReturnType<typeof fetchNotificationDiagnosticUser>>) => {
      const tokens = [
        ...new Set(
          [diagnosticUser.fcmToken, ...(diagnosticUser.fcmTokens ?? [])].filter(
            (value): value is string => Boolean(value),
          ),
        ),
      ];
      setFcmRegistered(tokens.length > 0);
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
    void navigator.serviceWorker?.getRegistrations().then((items) => {
      if (active) setRegistrations(items.length);
    });
    void fetchNotificationDiagnosticUser()
      .then((user) => {
        if (active) applyFcmDiagnostics(user);
      })
      .catch(() => {
        if (active) {
          setFcmRegistered(false);
          setFcmTokenCount(0);
          setFcmTokenPreview('');
        }
      });
    return () => {
      active = false;
    };
  }, [applyFcmDiagnostics]);

  const rows: Array<[string, string]> = [
    ['User-Agent', navigator.userAgent],
    ['iOS', String(isIOS())],
    ['PWA installée', String(isStandalone())],
    ['Onglet Safari iOS', String(isSafariTab())],
    [
      'Permission notifications',
      permission,
    ],
    ['Service Workers', String(registrations)],
    ['Son autorisé', String(audioUnlocked)],
    ['FCM token', fcmRegistered ? 'Enregistré' : 'Absent'],
    ['Nombre de tokens FCM', String(fcmTokenCount)],
    ['Token FCM tronqué', fcmTokenPreview || 'Aucun'],
  ];

  async function enableNotifications() {
    setActionError('');
    setIsRegistering(true);
    try {
      if (typeof Notification === 'undefined') {
        throw new Error('Les notifications Web ne sont pas prises en charge.');
      }
      const permissionRequest =
        Notification.permission === 'granted'
          ? Promise.resolve(Notification.permission)
          : Notification.requestPermission();
      const nextPermission = await permissionRequest;
      setPermission(nextPermission);
      if (nextPermission !== 'granted') {
        throw new Error('Autorisation de notification refusée.');
      }

      const token = await getFcmTokenAndRegister();
      if (!token) {
        throw new Error('Firebase n’a pas retourné de jeton de notification.');
      }
      applyFcmDiagnostics(await fetchNotificationDiagnosticUser());
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Impossible d’activer les notifications.',
      );
    } finally {
      setIsRegistering(false);
    }
  }

  async function activateSound() {
    setActionError('');
    const enabled = await enableSound();
    setAudioUnlocked(enabled);
    if (!enabled) setActionError('Le son n’a pas pu être activé.');
  }

  return (
    <main className="min-h-screen bg-bg px-5 py-6 text-ink-black">
      <section className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-black">Diagnostic des notifications</h1>
        {isIOS() && !isStandalone() && (
          <p className="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm font-black text-danger" role="alert">
            Notifications indisponibles dans Safari. Installez la PWA.
          </p>
        )}
        {isSafariTab() && isIOS() && (
          <p className="mt-3 rounded-xl border border-brand-orange/30 bg-brand-yellow/10 p-4 text-sm font-bold text-brand-dark">
            Ouvrez HawJeyek depuis l’icône sur votre écran d’accueil (pas
            depuis Safari). Pour installer : Partager → Sur l’écran d’accueil.
          </p>
        )}
        {isIOS() && !isStandalone() && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowInstallInstructions((visible) => !visible)}
              className="min-h-11 rounded-xl border border-brand-dark/20 bg-white px-4 text-sm font-black"
            >
              Installer sur l’écran d’accueil
            </button>
            {showInstallInstructions && (
              <p className="mt-2 rounded-xl bg-white p-4 text-sm font-semibold">
                Dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».
                Ensuite, ouvrez HawJeyek depuis la nouvelle icône.
              </p>
            )}
          </div>
        )}
        <div className="mt-5 overflow-hidden rounded-2xl bg-white shadow-sm">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="border-b border-surface px-4 py-3 last:border-0"
            >
              <p className="text-xs font-bold text-text-secondary">{label}</p>
              <p className="mt-1 break-all text-sm font-semibold">{value}</p>
            </div>
          ))}
        </div>
        {(!isIOS() || isStandalone()) && (
          <button
            type="button"
            onClick={() => void enableNotifications()}
            disabled={isRegistering}
            className="mt-4 min-h-12 w-full rounded-[14px] border border-brand-orange bg-brand-yellow/10 text-sm font-black disabled:opacity-60"
          >
            {isRegistering
              ? 'Réenregistrement...'
              : permission === 'granted'
                ? 'Réenregistrer les notifications'
                : 'Autoriser les notifications'}
          </button>
        )}
        {actionError && (
          <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">
            {actionError}
          </p>
        )}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => void activateSound()}
            className="min-h-12 rounded-[14px] bg-brand-yellow text-sm font-black"
          >
            Activer le son
          </button>
          <button
            type="button"
            onClick={() => void showWebNotification('Test', { body: 'Test' })}
            className="min-h-12 rounded-[14px] border border-brand-orange text-sm font-black"
          >
            Tester notification
          </button>
          <button
            type="button"
            onClick={() => void requestNotificationPermissionAndGetToken()}
            className="min-h-12 rounded-[14px] bg-ink-black text-sm font-black text-white"
          >
            Tester FCM
          </button>
        </div>
      </section>
    </main>
  );
}
