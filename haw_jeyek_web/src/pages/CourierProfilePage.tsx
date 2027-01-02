import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  fetchActiveCourierOnDemandDelivery,
  fetchCourierStats,
  setCourierAvailability,
  type CourierStats,
} from '../api/courier.api';
import {
  fetchNotificationDiagnosticUser,
  updateMyAvatar,
  updateMyPhone,
} from '../api/user.api';
import Avatar from '../components/Avatar';
import ImageUploader from '../components/ImageUploader';
import { usePersistentRingtone } from '../hooks/usePersistentRingtone';
import { useAuthStore } from '../store/auth.store';
import { useCartStore } from '../store/cart.store';
import { useToastStore } from '../store/toast.store';
import { requestNotificationPermissionAndGetToken } from '../utils/notifications';
import { isIOS, isSafariTab, isStandalone } from '../utils/platformDetect';
import { showWebNotification } from '../utils/webNotification';

type ProfileIconName =
  | 'back'
  | 'camera'
  | 'edit'
  | 'person'
  | 'email'
  | 'phone'
  | 'delivery'
  | 'wallet'
  | 'star'
  | 'availability'
  | 'requests'
  | 'history'
  | 'bell'
  | 'language'
  | 'help'
  | 'logout'
  | 'chevron';

function ProfileIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: ProfileIconName;
  className?: string;
}) {
  const paths: Record<ProfileIconName, ReactNode> = {
    back: <path d="m15 18-6-6 6-6" />,
    camera: (
      <>
        <path d="M4 7h3l2-3h6l2 3h3v12H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </>
    ),
    edit: (
      <>
        <path d="M13.5 6.5 17.5 10.5M4 20l4.5-1 10-10a2.8 2.8 0 0 0-4-4l-10 10z" />
      </>
    ),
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
    delivery: (
      <>
        <path d="M2.5 5h12v11h-12zM14.5 9h4l3 4v3h-7V9Z" />
        <circle cx="6.5" cy="18" r="2" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="2" />
        <path d="M3 9h18m-5 5h2" />
      </>
    ),
    star: (
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z" />
    ),
    availability: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    requests: (
      <>
        <rect x="4" y="4" width="16" height="17" rx="2" />
        <path d="M8 9h8m-8 4h8m-8 4h5M9 2v4m6-4v4" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
        <path d="M3 3v5h5m4-1v5l3 2" />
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
    chevron: <path d="m9 18 6-6-6-6" />,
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

function ProfileStat({
  icon,
  value,
  label,
}: {
  icon: ProfileIconName;
  value: string;
  label: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-black/[0.04] bg-white p-3.5 shadow-sm sm:p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-yellow/20 text-brand-dark">
        <ProfileIcon name={icon} />
      </span>
      <span className="min-w-0">
        <strong className="block truncate text-xl font-black leading-none">
          {value}
        </strong>
        <span className="mt-1 block truncate text-[11px] font-semibold text-text-secondary">
          {label}
        </span>
      </span>
    </div>
  );
}

function SectionCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3 px-1">
        <h2 className="text-[15px] font-black">{title}</h2>
        {action}
      </div>
      <div className="overflow-hidden rounded-2xl border border-black/[0.04] bg-white shadow-sm">
        {children}
      </div>
    </section>
  );
}

function getErrorMessage(error: unknown): string {
  if (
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
  ) {
    return error.response.data.message;
  }
  return error instanceof Error ? error.message : 'Une erreur est survenue.';
}

export default function CourierProfilePage({
  roleLabel = 'LIVREUR',
  fallbackName = 'Livreur',
}: {
  roleLabel?: string;
  fallbackName?: string;
}) {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateUser = useAuthStore((state) => state.updateUser);
  const clearCart = useCartStore((state) => state.clear);
  const showToast = useToastStore((state) => state.show);
  const navigate = useNavigate();
  const { enableSound, audioUnlocked } = usePersistentRingtone();
  const isCourier = user?.role === 'courier';
  const [stats, setStats] = useState<CourierStats | null>(null);
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [statsError, setStatsError] = useState('');
  const [activeOnDemand, setActiveOnDemand] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    typeof Notification !== 'undefined' &&
      Notification.permission === 'granted',
  );
  const [notificationsBusy, setNotificationsBusy] = useState(false);
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [phoneEditOpen, setPhoneEditOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar);
  const [serviceWorkersActive, setServiceWorkersActive] = useState(false);
  const [fcmTokenRegistered, setFcmTokenRegistered] = useState(false);
  const [fcmTokenCount, setFcmTokenCount] = useState(0);
  const [fcmTokenPreview, setFcmTokenPreview] = useState('');
  const [showIosInstallInstructions, setShowIosInstallInstructions] =
    useState(false);
  const statsLoading = isCourier && !statsLoaded;

  const applyFcmDiagnostics = useCallback(
    (diagnosticUser: {
      fcmToken?: string | null;
      fcmTokens?: string[];
    }) => {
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
    if (!isCourier) {
      return;
    }

    let active = true;
    Promise.all([fetchCourierStats(), fetchActiveCourierOnDemandDelivery()])
      .then(([nextStats, onDemandDelivery]) => {
        if (!active) return;
        setStats(nextStats);
        setActiveOnDemand(Boolean(onDemandDelivery));
        setStatsError('');
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = getErrorMessage(error);
        setStatsError(message);
        showToast(message, 'error');
      })
      .finally(() => {
        if (active) setStatsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [isCourier, showToast]);

  useEffect(() => {
    let active = true;
    const loadDiagnostics = async () => {
      try {
        if ('serviceWorker' in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          if (active) setServiceWorkersActive(registrations.length > 0);
        }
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
      const token = await requestNotificationPermissionAndGetToken();
      if (token) {
        setNotificationsEnabled(true);
        applyFcmDiagnostics(await fetchNotificationDiagnosticUser());
        showToast('Notifications activées.');
      } else {
        setNotificationsEnabled(false);
        showToast('Autorisation de notification refusée.', 'error');
      }
    } catch (error: unknown) {
      setNotificationsEnabled(false);
      showToast(getErrorMessage(error), 'error');
    } finally {
      setNotificationsBusy(false);
    }
  }

  function toggleNotifications() {
    if (!notificationsEnabled) {
      void enableNotifications();
      return;
    }
    setNotificationsEnabled(false);
    showToast('Notifications désactivées dans cette application.');
  }

  async function saveAvatar(avatar: string) {
    const previousAvatar = user?.avatar;
    setAvatarPreview(avatar);
    setAvatarSaving(true);
    try {
      const updatedUser = await updateMyAvatar(avatar);
      updateUser(updatedUser);
      setAvatarPreview(updatedUser.avatar);
      setPhotoOpen(false);
      showToast('Photo de profil mise à jour.');
    } catch (error: unknown) {
      setAvatarPreview(previousAvatar);
      showToast(getErrorMessage(error), 'error');
      throw error;
    } finally {
      setAvatarSaving(false);
    }
  }

  async function savePhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedPhone = phone.replace(/\s/g, '');
    if (!/^\+?[0-9]{8,15}$/.test(normalizedPhone)) {
      showToast('Saisissez un numéro valide (8 à 15 chiffres).', 'error');
      return;
    }

    setPhoneSaving(true);
    try {
      const updatedUser = await updateMyPhone(normalizedPhone);
      updateUser(updatedUser);
      setPhoneEditOpen(false);
      showToast('Téléphone mis à jour.');
    } catch (error: unknown) {
      showToast(getErrorMessage(error), 'error');
    } finally {
      setPhoneSaving(false);
    }
  }

  async function toggleAvailability() {
    if (!stats || availabilityBusy || activeOnDemand) return;
    const nextAvailability = !stats.isAvailable;
    setAvailabilityBusy(true);
    setStatsError('');
    try {
      let location: { lat: number; lng: number } | undefined;
      let locationUnavailable = false;

      if (nextAvailability) {
        if (
          typeof navigator === 'undefined' ||
          !navigator.geolocation
        ) {
          locationUnavailable = true;
        } else {
          try {
            const position = await new Promise<GeolocationPosition>(
              (resolve, reject) => {
                navigator.geolocation.getCurrentPosition(resolve, reject, {
                  enableHighAccuracy: true,
                  maximumAge: 30_000,
                  timeout: 15_000,
                });
              },
            );
            location = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            };
          } catch {
            locationUnavailable = true;
          }
        }
      }

      await setCourierAvailability(nextAvailability, location);
      setStats((current) =>
        current ? { ...current, isAvailable: nextAvailability } : current,
      );
      if (nextAvailability && locationUnavailable) {
        showToast(
          'Vous êtes en ligne. Autorisez la localisation pour améliorer le suivi.',
        );
      } else {
        showToast(
          nextAvailability ? 'Vous êtes en ligne.' : 'Vous êtes hors ligne.',
        );
      }
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      setStatsError(message);
      showToast(message, 'error');
    } finally {
      setAvailabilityBusy(false);
    }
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
    showToast(
      sent ? 'Notification testée.' : 'Permission ou PWA requise.',
      sent ? 'success' : 'error',
    );
  }

  function confirmLogout() {
    clearCart();
    logout();
    navigate('/login', { replace: true });
  }

  const currentLanguage = i18n.resolvedLanguage ?? i18n.language ?? 'fr';
  const isAvailable = stats?.isAvailable ?? false;
  const roleBadgeClass =
    user?.role === 'courier'
      ? 'bg-success/15 text-success'
      : 'bg-brand-yellow/25 text-brand-dark';

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#F7F7F7] pb-10 text-ink-black">
      <header className="relative h-[180px] overflow-visible rounded-b-[32px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark">
        <div className="mx-auto flex max-w-2xl items-start justify-between px-5 pt-5">
          <button
            type="button"
            onClick={() => navigate(isCourier ? '/courier' : '/merchant')}
            aria-label="Retour au tableau de bord"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/90 shadow-md backdrop-blur"
          >
            <ProfileIcon name="back" className="rtl-mirror h-6 w-6" />
          </button>
          <span className="rounded-full bg-white/90 px-3 py-2 text-[11px] font-black tracking-wide shadow-md">
            {t('profile.myProfile').toUpperCase()}
          </span>
        </div>
      </header>

      <section className="relative z-10 mx-auto -mt-[88px] max-w-2xl px-4 text-center">
        <div className="mx-auto w-fit rounded-full border-[5px] border-[#F7F7F7] bg-white shadow-md">
          <Avatar
            src={avatarPreview ?? user?.avatar}
            name={user?.name ?? fallbackName}
            size="lg"
            className="h-[96px] w-[96px] bg-brand-yellow text-2xl"
          />
        </div>
        <button
          type="button"
          onClick={() => setPhotoOpen(true)}
          className="relative mx-auto -mt-3 flex h-9 items-center gap-1.5 rounded-full border-4 border-[#F7F7F7] bg-ink-black px-3 text-xs font-black text-white shadow-sm"
        >
          <ProfileIcon name="camera" className="h-4 w-4" />
          Modifier ma photo
        </button>
        {avatarSaving && (
          <p className="mt-2 text-xs font-semibold text-text-secondary" role="status">
            Mise à jour du profil...
          </p>
        )}
        <h1 className="mt-3 truncate px-4 text-2xl font-black tracking-tight">
          {user?.name ?? fallbackName}
        </h1>
        <p className="mt-1 truncate px-4 text-sm font-medium text-text-secondary">
          {user?.email ?? ''}
        </p>
        <span
          className={`mt-3 inline-flex rounded-full px-3.5 py-1.5 text-[10px] font-black tracking-[0.14em] ${roleBadgeClass}`}
        >
          {roleLabel}
        </span>
      </section>

      <div className="mx-auto max-w-2xl px-4">
        {isCourier && (
          <>
            <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <ProfileStat
                icon="delivery"
                value={
                  statsLoading
                    ? '…'
                    : String(stats?.deliveriesToday ?? '—')
                }
                label="Livraisons aujourd’hui"
              />
              <ProfileStat
                icon="wallet"
                value={
                  statsLoading
                    ? '…'
                    : stats
                      ? `${stats.earningsToday.toFixed(2)} DT`
                      : '—'
                }
                label="Gains aujourd’hui"
              />
              <ProfileStat
                icon="star"
                value={
                  statsLoading
                    ? '…'
                    : stats?.ratingCount
                      ? stats.ratingAvg.toFixed(1)
                      : '—'
                }
                label="Note moyenne"
              />
            </section>
            <p className="mt-2 px-1 text-right text-[11px] font-semibold text-text-secondary">
              {stats?.totalDeliveries ?? 0} livraisons au total
            </p>
          </>
        )}

        <SectionCard
          title={t('profile.personalInfo')}
          action={
            <button
              type="button"
              onClick={() => {
                setPhone(user?.phone ?? '');
                setPhoneEditOpen(true);
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand-yellow/25 px-3 text-xs font-black text-brand-dark"
            >
              <ProfileIcon name="edit" className="h-4 w-4" />
              Modifier
            </button>
          }
        >
          {[
            {
              icon: 'person' as ProfileIconName,
              label: 'Nom complet',
              value: user?.name ?? '',
            },
            {
              icon: 'email' as ProfileIconName,
              label: 'Email',
              value: user?.email ?? '',
            },
          ].map((row) => (
            <div
              key={row.label}
              className="flex items-center gap-3 border-b border-surface px-4 py-3.5"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5] text-text-secondary">
                <ProfileIcon name={row.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-text-tertiary">
                  {row.label}
                </span>
                <span className="mt-0.5 block truncate text-sm font-bold">
                  {row.value}
                </span>
              </span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              setPhone(user?.phone ?? '');
              setPhoneEditOpen(true);
            }}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
          >
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                user?.phone
                  ? 'bg-[#F5F5F5] text-text-secondary'
                  : 'bg-brand-orange/10 text-brand-dark'
              }`}
            >
              <ProfileIcon name="phone" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-text-tertiary">
                {t('profile.phone')}
              </span>
              <span
                className={`mt-0.5 block truncate text-sm font-bold ${
                  user?.phone ? '' : 'text-brand-dark'
                }`}
              >
                {user?.phone || t('profile.addPhone')}
              </span>
            </span>
            <ProfileIcon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
          </button>
        </SectionCard>

        {isCourier && (
          <>
            <SectionCard title="Ma disponibilité">
              <div className="flex items-center gap-3 px-4 py-4">
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                    isAvailable
                      ? 'bg-success/10 text-success'
                      : 'bg-[#F5F5F5] text-text-secondary'
                  }`}
                >
                  <ProfileIcon name="availability" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-black">
                    {isAvailable ? 'En ligne' : 'Hors ligne'}
                  </span>
                  <span className="mt-0.5 block text-xs font-medium text-text-secondary">
                    {isAvailable
                      ? 'Vous recevez des commandes'
                      : 'Vous ne recevez pas de commandes'}
                  </span>
                  {activeOnDemand && (
                    <span className="mt-1 block text-[11px] font-semibold text-text-tertiary">
                      La disponibilité est verrouillée pendant une livraison à la demande.
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAvailable}
                  aria-label={isAvailable ? 'Passer hors ligne' : 'Passer en ligne'}
                  disabled={
                    statsLoading ||
                    availabilityBusy ||
                    !stats ||
                    activeOnDemand
                  }
                  onClick={() => void toggleAvailability()}
                  className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    isAvailable ? 'bg-success' : 'bg-gray-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[left] ${
                      isAvailable ? 'start-[25px]' : 'start-1'
                    }`}
                  />
                </button>
              </div>
              {availabilityBusy && (
                <p className="border-t border-surface px-4 py-2 text-xs font-semibold text-text-secondary">
                  Mise à jour...
                </p>
              )}
              {statsError && (
                <p
                  className="border-t border-danger/10 bg-danger/5 px-4 py-2 text-xs font-semibold text-danger"
                  role="alert"
                >
                  {statsError}
                </p>
              )}
            </SectionCard>

            <SectionCard title="Mes activités">
              <button
                type="button"
                onClick={() => navigate('/courier/requests')}
                className="flex w-full items-center gap-3 border-b border-surface px-4 py-3.5 text-left"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-yellow/20 text-brand-dark">
                  <ProfileIcon name="requests" />
                </span>
                <span className="flex-1 text-sm font-bold">Mes demandes</span>
                <ProfileIcon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/courier/history')}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-orange/10 text-brand-dark">
                  <ProfileIcon name="history" />
                </span>
                <span className="flex-1 text-sm font-bold">Historique</span>
                <ProfileIcon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
              </button>
            </SectionCard>
          </>
        )}

        <SectionCard title={t('profile.settings')}>
          <div className="flex items-center gap-3 border-b border-surface px-4 py-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5]">
              <ProfileIcon name="bell" />
            </span>
            <span className="flex-1 text-sm font-bold">
              {t('profile.notifications')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              aria-label={
                notificationsEnabled
                  ? 'Notifications activées'
                  : 'Activer les notifications'
              }
              disabled={notificationsBusy}
              onClick={toggleNotifications}
              className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-60 ${
                notificationsEnabled ? 'bg-success' : 'bg-gray-300'
              }`}
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[left] ${
                  notificationsEnabled ? 'start-[25px]' : 'start-1'
                }`}
              />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setLanguageOpen(true)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5]">
              <ProfileIcon name="language" />
            </span>
            <span className="flex-1 text-sm font-bold">
              {t('profile.language')}
            </span>
            <span className="text-xs font-black text-text-secondary">
              {currentLanguage.toUpperCase()}
            </span>
            <ProfileIcon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
          </button>
        </SectionCard>

        <SectionCard title="Diagnostic des notifications">
          {[
            ['PWA installée', isStandalone()],
            [
              'Permission notifications',
              typeof Notification !== 'undefined' &&
                Notification.permission === 'granted',
            ],
            ['Service Worker actif', serviceWorkersActive],
            ['Son autorisé', audioUnlocked],
            ['FCM token enregistré', fcmTokenRegistered],
          ].map(([label, enabled]) => (
            <div
              key={String(label)}
              className="flex items-center justify-between gap-3 border-b border-surface px-4 py-3"
            >
              <span className="text-sm font-bold">{String(label)}</span>
              <span
                className={
                  enabled
                    ? 'shrink-0 font-black text-success'
                    : 'shrink-0 font-black text-danger'
                }
              >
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
                  ? 'Activer les notifications'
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
          <div className="flex flex-col gap-2 p-4 sm:flex-row">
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
            className="mx-4 mb-4 min-h-11 rounded-[12px] border border-brand-yellow bg-brand-yellow/10 px-4 text-xs font-black"
          >
            Activer le son
          </button>
        </SectionCard>

        {isIOS() && showIosInstallInstructions && (
          <SectionCard title="Comment recevoir les notifications sur iPhone">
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
          </SectionCard>
        )}

        <SectionCard title="Support">
          <button
            type="button"
            onClick={() => showToast('Centre d’aide bientôt disponible.')}
            className="flex w-full items-center gap-3 px-4 py-4 text-left"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5]">
              <ProfileIcon name="help" />
            </span>
            <span className="flex-1 text-sm font-bold">Centre d’aide</span>
            <ProfileIcon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
          </button>
        </SectionCard>

        <section className="mt-6">
          <button
            type="button"
            onClick={() => setShowLogoutConfirmation(true)}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-danger/20 bg-white text-sm font-black text-danger shadow-sm"
          >
            <ProfileIcon name="logout" />
            {t('profile.logout')}
          </button>
          <p className="mt-5 text-center text-xs font-semibold text-text-tertiary">
            HawJeyek v1.0.0
          </p>
        </section>
      </div>

      {photoOpen && (
        <div
          className="fixed inset-0 z-[70] grid place-items-end bg-black/45 sm:place-items-center"
          onMouseDown={(event) =>
            event.target === event.currentTarget &&
            !avatarSaving &&
            setPhotoOpen(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="photo-title"
            className="w-full max-w-md rounded-t-[28px] bg-white p-5 pb-8 shadow-2xl sm:rounded-[28px]"
          >
            <h2 id="photo-title" className="text-lg font-black">
              Modifier ma photo
            </h2>
            <div className="mt-4">
              <ImageUploader
                imageUrl={avatarPreview}
                onUploadSuccess={saveAvatar}
                buttonLabel="Choisir une photo"
              />
            </div>
            <button
              type="button"
              onClick={() => setPhotoOpen(false)}
              disabled={avatarSaving}
              className="mt-4 h-12 w-full rounded-[14px] border border-gray-200 text-sm font-bold disabled:opacity-60"
            >
              {t('common.close')}
            </button>
          </section>
        </div>
      )}

      {phoneEditOpen && (
        <div
          className="fixed inset-0 z-[70] grid place-items-end bg-black/45 px-0 sm:place-items-center sm:px-5"
          onMouseDown={(event) =>
            event.target === event.currentTarget &&
            !phoneSaving &&
            setPhoneEditOpen(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-title"
            className="w-full max-w-md rounded-t-[28px] bg-white p-5 pb-8 shadow-2xl sm:rounded-[28px]"
          >
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
            <h2 id="phone-title" className="text-xl font-black">
              Modifier le téléphone
            </h2>
            <form onSubmit={savePhone} className="mt-5 space-y-4">
              <label className="block text-xs font-black text-text-secondary">
                {t('profile.phone')}
                <input
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+216 12 345 678"
                  required
                  className="mt-2 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm font-bold text-ink-black outline-none focus:border-brand-orange"
                />
              </label>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPhoneEditOpen(false)}
                  disabled={phoneSaving}
                  className="h-12 flex-1 rounded-[14px] border border-gray-200 text-sm font-bold"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={phoneSaving}
                  className="h-12 flex-[2] rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark text-sm font-black text-ink-black disabled:opacity-60"
                >
                  {phoneSaving ? t('common.loading') : t('common.save')}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {languageOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end bg-black/45 sm:items-center sm:px-5"
          onMouseDown={(event) =>
            event.target === event.currentTarget && setLanguageOpen(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="language-title"
            className="w-full rounded-t-[28px] bg-white px-5 pb-8 pt-4 shadow-2xl sm:mx-auto sm:max-w-md sm:rounded-[28px]"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
            <h2 id="language-title" className="mt-5 text-center text-lg font-black">
              {t('profile.chooseLanguage')}
            </h2>
            <div className="mx-auto mt-3 max-w-md">
              {(['fr', 'ar', 'en'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    localStorage.setItem('hawjeyek_lang', option);
                    void i18n.changeLanguage(option);
                    setLanguageOpen(false);
                    showToast(
                      `${t('profile.language')} : ${option.toUpperCase()}`,
                    );
                  }}
                  className="flex h-12 w-full items-center justify-between border-b border-surface px-2 text-sm font-bold"
                >
                  {option === 'fr'
                    ? 'Français'
                    : option === 'ar'
                      ? 'العربية'
                      : 'English'}
                  {currentLanguage.startsWith(option) && (
                    <span className="text-brand-dark">✓</span>
                  )}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {showLogoutConfirmation && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/45 px-5"
          onMouseDown={(event) =>
            event.target === event.currentTarget &&
            setShowLogoutConfirmation(false)
          }
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            className="w-full max-w-sm rounded-[20px] bg-white p-5 shadow-2xl"
          >
            <h2 id="logout-title" className="text-lg font-black">
              {t('profile.logoutConfirm')}
            </h2>
            <p className="mt-2 text-sm font-medium text-text-secondary">
              {t('profile.logoutDescription')}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutConfirmation(false)}
                className="h-12 flex-1 rounded-[14px] border border-gray-200 text-sm font-bold"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmLogout}
                className="h-12 flex-1 rounded-[14px] bg-danger text-sm font-black text-white"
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
