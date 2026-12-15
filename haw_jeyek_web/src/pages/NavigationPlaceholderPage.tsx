import { Link, useLocation } from 'react-router-dom';

const sections: Record<string, { title: string; description: string }> = {
  '/shops': {
    title: 'Boutiques',
    description: 'La découverte des boutiques sera bientôt disponible.',
  },
  '/orders': {
    title: 'Commandes',
    description: 'Votre historique et vos commandes en cours apparaîtront ici.',
  },
  '/on-demand': {
    title: 'Livraison à la demande',
    description: 'Les demandes de livraison à la demande seront bientôt disponibles.',
  },
  '/profile': {
    title: 'Profil',
    description: 'La gestion de votre profil sera bientôt disponible.',
  },
  '/courier/requests': {
    title: 'Demandes',
    description: 'Les demandes de livraison disponibles apparaîtront ici.',
  },
  '/courier/history': {
    title: 'Historique',
    description: 'L’historique de vos livraisons apparaîtra ici.',
  },
  '/courier/profile': {
    title: 'Profil',
    description: 'La gestion de votre profil sera bientôt disponible.',
  },
};

export default function NavigationPlaceholderPage() {
  const { pathname } = useLocation();
  const section = sections[pathname] ?? {
    title: 'Section',
    description: 'Cette section sera bientôt disponible.',
  };
  const homePath = pathname.startsWith('/courier') ? '/courier' : '/home';

  return (
    <main className="flex min-h-[65vh] items-center justify-center bg-bg px-6 py-10 text-ink-black">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-yellow/20 text-brand-dark">
          <svg
            className="h-8 w-8"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </div>
        <h1 className="mt-5 text-2xl font-black">{section.title}</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {section.description}
        </p>
        <Link
          to={homePath}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-ink-black px-5 py-3 text-sm font-bold text-white"
        >
          Retour à l’accueil
        </Link>
      </section>
    </main>
  );
}
