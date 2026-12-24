import { useState } from 'react';
import { isSafariTab } from '../utils/platformDetect';

export default function IosPwaBanner() {
  const [dismissed, setDismissed] = useState(
    localStorage.getItem('ios_pwa_banner_dismissed') === 'true',
  );
  if (
    dismissed ||
    !isSafariTab() ||
    localStorage.getItem('ios_pwa_banner_dismissed') === 'true'
  ) {
    return null;
  }

  return (
    <aside
      role="status"
      className="mx-4 mt-3 rounded-2xl border border-brand-orange/30 bg-gradient-to-r from-brand-yellow/30 via-brand-orange/15 to-brand-dark/10 p-4 shadow-sm"
    >
      <p className="text-sm font-black text-ink-black">
        Pour recevoir les notifications, ajoutez HawJeyek à votre écran d'accueil
      </p>
      <ol className="mt-2 space-y-1 text-xs font-semibold text-text-secondary">
        <li>1. Appuyez sur l&apos;icône Partager</li>
        <li>2. Choisissez « Sur l&apos;écran d&apos;accueil »</li>
        <li>3. Ouvrez HawJeyek depuis son icône</li>
      </ol>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem('ios_pwa_banner_dismissed', 'true');
          setDismissed(true);
        }}
        className="mt-3 min-h-10 rounded-xl bg-ink-black px-4 text-xs font-black text-white"
      >
        J&apos;ai compris
      </button>
    </aside>
  );
}
