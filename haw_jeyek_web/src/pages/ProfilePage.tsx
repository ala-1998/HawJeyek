import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import { useCartStore } from '../store/cart.store';
import { useToastStore } from '../store/toast.store';
import Avatar from '../components/Avatar';
import ImageUploader from '../components/ImageUploader';
import { updateMyAvatar } from '../api/user.api';

type ProfileIconName =
  | 'person'
  | 'email'
  | 'phone'
  | 'orders'
  | 'bell'
  | 'language'
  | 'help'
  | 'logout';

const iconPaths: Record<ProfileIconName, ReactNode> = {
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
  orders: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 3v3m8-3v3M3 9h18m-13 4h8m-8 4h5" />
    </>
  ),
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
  logout: (
    <path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
  ),
};

const languages = [
  { code: 'fr', flag: '🇫🇷', label: 'Français' },
  { code: 'ar', flag: '🇹🇳', label: 'العربية' },
  { code: 'en', flag: '🇬🇧', label: 'English' },
] as const;

function ProfileIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: ProfileIconName;
  className?: string;
}) {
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
      {iconPaths[name]}
    </svg>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-base font-black text-ink-black">{children}</h2>;
}

function InfoTile({
  icon,
  label,
  value,
}: {
  icon: ProfileIconName;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-4 px-4 py-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bg text-text-secondary">
        <ProfileIcon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-text-tertiary">
          {label}
        </span>
        <span className="mt-0.5 block truncate text-[15px] font-bold text-ink-black">
          {value}
        </span>
      </span>
    </div>
  );
}

function ActionTile({
  icon,
  label,
  onClick,
  trailing,
}: {
  icon: ProfileIconName;
  label: string;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-4 px-4 py-4 text-left transition-transform active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand-dark"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bg text-ink-black">
        <ProfileIcon name={icon} />
      </span>
      <span className="flex-1 text-[15px] font-bold">{label}</span>
      {trailing ?? (
        <svg
          aria-hidden="true"
          className="h-5 w-5 shrink-0 text-text-tertiary"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      )}
    </button>
  );
}

function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 overflow-hidden rounded-[24px] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
      {children}
    </div>
  );
}

export default function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateUser = useAuthStore((state) => state.updateUser);
  const clearCart = useCartStore((state) => state.clear);
  const showToast = useToastStore((state) => state.show);
  const navigate = useNavigate();
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [language, setLanguage] = useState<(typeof languages)[number]['code']>(
    'fr',
  );
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);

  const selectedLanguage =
    languages.find((option) => option.code === language) ?? languages[0];

  function toggleNotifications() {
    const nextValue = !notificationsEnabled;
    setNotificationsEnabled(nextValue);
    showToast(
      nextValue ? 'Notifications activées' : 'Notifications désactivées',
    );
  }

  function confirmLogout() {
    clearCart();
    logout();
    navigate('/login', { replace: true });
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

  return (
    <main className="min-h-screen bg-bg pb-8 text-ink-black">
      <header className="rounded-b-[40px] bg-white px-5 pb-[30px] pt-[70px] shadow-[0_10px_20px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <div className="rounded-full bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark p-1 shadow-[0_6px_20px_rgba(255,193,7,0.35)]">
            <Avatar
              src={user?.avatar}
              name={user?.name ?? 'Client'}
              size="lg"
              className="bg-white text-brand-dark"
            />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight">
            {user?.name ?? 'Client'}
          </h1>
          <p className="mt-1 text-sm font-medium text-text-secondary">
            {user?.email ?? ''}
          </p>
          <span className="mt-4 rounded-full bg-ink-black px-4 py-2 text-xs font-black tracking-wider text-brand-yellow">
            CLIENT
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
        <section className="mt-6">
          <SectionTitle>Informations personnelles</SectionTitle>
          <SettingsCard>
            <InfoTile
              icon="person"
              label="Nom complet"
              value={user?.name ?? ''}
            />
            <div className="ml-[60px] mr-5 h-px bg-surface" />
            <InfoTile icon="email" label="Email" value={user?.email ?? ''} />
            <div className="ml-[60px] mr-5 h-px bg-surface" />
            <InfoTile
              icon="phone"
              label="Téléphone"
              value={user?.phone || 'Non renseigné'}
            />
          </SettingsCard>
        </section>

        <section className="mt-6">
          <SectionTitle>Mes activités</SectionTitle>
          <SettingsCard>
            <ActionTile
              icon="orders"
              label="Mes commandes"
              onClick={() => navigate('/orders')}
            />
          </SettingsCard>
        </section>

        <section className="mt-6">
          <SectionTitle>Paramètres</SectionTitle>
          <SettingsCard>
            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              aria-label="Notifications"
              onClick={toggleNotifications}
              className="flex w-full items-center gap-4 px-4 py-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand-dark"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-bg text-ink-black">
                <ProfileIcon name="bell" />
              </span>
              <span className="flex-1 text-[15px] font-bold">
                Notifications
              </span>
              <span
                className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${
                  notificationsEnabled ? 'bg-brand-dark' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[left] ${
                    notificationsEnabled ? 'left-[25px]' : 'left-1'
                  }`}
                />
              </span>
            </button>
            <div className="ml-[60px] mr-5 h-px bg-surface" />
            <ActionTile
              icon="language"
              label="Langue"
              onClick={() => setLanguageSheetOpen(true)}
              trailing={
                <span className="flex items-center gap-2 text-sm font-semibold text-text-tertiary">
                  {selectedLanguage.label}
                  <svg
                    aria-hidden="true"
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </span>
              }
            />
          </SettingsCard>
        </section>

        <section className="mt-6">
          <SectionTitle>Support</SectionTitle>
          <SettingsCard>
            <ActionTile
              icon="help"
              label="Centre d’aide"
              onClick={() => showToast('Centre d’aide bientôt disponible.')}
            />
          </SettingsCard>
        </section>

        <button
          type="button"
          onClick={() => setLogoutDialogOpen(true)}
          className="mt-8 flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-danger/10 font-extrabold text-danger"
        >
          <ProfileIcon name="logout" />
          Se déconnecter
        </button>
        <p className="mt-6 text-center text-xs font-semibold text-text-tertiary">
          HawJeyek v1.0.0
        </p>
      </div>

      {languageSheetOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end bg-black/40"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setLanguageSheetOpen(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-language-title"
            className="w-full rounded-t-[30px] bg-white pb-[max(20px,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto w-full max-w-2xl">
              <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-gray-300" />
              <h2
                id="profile-language-title"
                className="mt-5 text-center text-lg font-black"
              >
                Choisir la langue
              </h2>
              <div className="mt-3">
                {languages.map((option) => {
                  const isSelected = option.code === language;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      onClick={() => {
                        setLanguage(option.code);
                        setLanguageSheetOpen(false);
                      }}
                      className="flex w-full items-center gap-4 px-4 py-3 text-left"
                    >
                      <span className="text-2xl" aria-hidden="true">
                        {option.flag}
                      </span>
                      <span
                        className={`flex-1 ${
                          isSelected
                            ? 'font-black text-ink-black'
                            : 'font-semibold text-text-secondary'
                        }`}
                      >
                        {option.label}
                      </span>
                      {isSelected && (
                        <span className="text-lg font-black text-brand-dark">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {logoutDialogOpen && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/40 px-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setLogoutDialogOpen(false);
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="profile-logout-title"
            className="w-full max-w-sm rounded-[18px] bg-white p-5 shadow-2xl"
          >
            <h2
              id="profile-logout-title"
              className="text-lg font-extrabold"
            >
              Se déconnecter ?
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              Vous serez redirigé vers l’écran de connexion.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLogoutDialogOpen(false)}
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
