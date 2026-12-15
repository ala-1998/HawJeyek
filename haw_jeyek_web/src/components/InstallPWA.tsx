import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function isIosDevice(): boolean {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator &&
      (navigator as Navigator & { standalone?: boolean }).standalone === true)
  );
}

export default function InstallPWA() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosInstructions, setShowIosInstructions] = useState(
    () => isIosDevice() && !isStandalone(),
  );

  useEffect(() => {
    if (isStandalone()) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setShowIosInstructions(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;

    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch (error) {
      console.error("Impossible d'afficher l'invite d'installation.", error);
    } finally {
      setInstallPrompt(null);
    }
  };

  if (installPrompt) {
    return (
      <aside className="fixed bottom-24 left-4 right-4 z-50 flex items-center justify-between gap-4 rounded-xl bg-white p-4 shadow-lg sm:bottom-6 sm:left-auto sm:max-w-sm">
        <p className="text-sm font-medium text-gray-900">
          Installer HawJeyek sur cet appareil ?
        </p>
        <button
          className="shrink-0 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-amber-500"
          onClick={install}
          type="button"
        >
          Installer
        </button>
      </aside>
    );
  }

  if (!showIosInstructions) return null;

  return (
    <aside className="fixed bottom-24 left-4 right-4 z-50 flex items-start justify-between gap-4 rounded-xl bg-white p-4 shadow-lg sm:bottom-6 sm:left-auto sm:max-w-sm">
      <p className="text-sm text-gray-900">
        Pour installer HawJeyek, touchez <strong>Partager</strong>, puis{' '}
        <strong>Sur l’écran d’accueil</strong>.
      </p>
      <button
        aria-label="Fermer les instructions d’installation"
        className="text-sm font-semibold text-gray-600"
        onClick={() => setShowIosInstructions(false)}
        type="button"
      >
        Fermer
      </button>
    </aside>
  );
}
