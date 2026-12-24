import { useEffect, useState } from 'react';
import { fetchNotificationDiagnosticUser } from '../api/user.api';
import { isIOS, isSafariTab, isStandalone } from '../utils/platformDetect';
import { showWebNotification } from '../utils/webNotification';
import { requestNotificationPermissionAndGetToken } from '../utils/notifications';

export default function NotificationsDebugPage() {
  const [registrations, setRegistrations] = useState(0);
  const [fcmRegistered, setFcmRegistered] = useState(false);

  useEffect(() => {
    let active = true;
    void navigator.serviceWorker?.getRegistrations().then((items) => {
      if (active) setRegistrations(items.length);
    });
    void fetchNotificationDiagnosticUser()
      .then((user) => {
        if (active) {
          setFcmRegistered(
            Boolean(user.fcmToken) || (user.fcmTokens?.length ?? 0) > 0,
          );
        }
      })
      .catch(() => {
        if (active) setFcmRegistered(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const rows: Array<[string, string]> = [
    ['User-Agent', navigator.userAgent],
    ['iOS', String(isIOS())],
    ['PWA installée', String(isStandalone())],
    ['Onglet Safari iOS', String(isSafariTab())],
    [
      'Permission notifications',
      typeof Notification === 'undefined'
        ? 'unsupported'
        : Notification.permission,
    ],
    ['Service Workers', String(registrations)],
    ['FCM token', fcmRegistered ? 'Enregistré' : 'Absent'],
  ];

  return (
    <main className="min-h-screen bg-bg px-5 py-6 text-ink-black">
      <section className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-black">Diagnostic des notifications</h1>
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
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => void new Audio('/sounds/new-order.mp3').play()}
            className="min-h-12 rounded-[14px] bg-brand-yellow text-sm font-black"
          >
            Tester son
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
