// RTL-ready: logical properties migrated
import axios from 'axios';
import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { updateMyAvatar, updateMyProfile } from '../api/user.api';
import { fetchClientOrders } from '../api/order.api';
import Avatar from '../components/Avatar';
import ImageUploader from '../components/ImageUploader';
import { useAuthStore } from '../store/auth.store';
import { useCartStore } from '../store/cart.store';
import { useToastStore } from '../store/toast.store';
import { requestNotificationPermissionAndGetToken } from '../utils/notifications';
import { useTranslation } from 'react-i18next';

type IconName =
  | 'back'
  | 'camera'
  | 'person'
  | 'email'
  | 'phone'
  | 'orders'
  | 'pin'
  | 'bell'
  | 'language'
  | 'edit'
  | 'star'
  | 'box'
  | 'logout'
  | 'chevron';

function Icon({
  name,
  className = 'h-5 w-5',
}: {
  name: IconName;
  className?: string;
}) {
  const paths: Record<IconName, ReactNode> = {
    back: <path d="m15 18-6-6 6-6" />,
    camera: (
      <>
        <path d="M4 7h3l2-3h6l2 3h3v12H4z" />
        <circle cx="12" cy="13" r="3.5" />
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
    orders: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M8 3v3m8-3v3M3 9h18m-13 4h8m-8 4h5" />
      </>
    ),
    pin: (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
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
    edit: (
      <>
        <path d="M13.5 6.5 17.5 10.5M4 20l4.5-1 10-10a2.8 2.8 0 0 0-4-4l-10 10z" />
      </>
    ),
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z" />,
    box: (
      <>
        <path d="m4 7 8-4 8 4-8 4zM4 7v10l8 4 8-4V7M12 11v10" />
      </>
    ),
    logout: <path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />,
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

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
  }
  return error instanceof Error ? error.message : 'Une erreur est survenue.';
}

function ProfileStat({
  icon,
  value,
  label,
}: {
  icon: IconName;
  value: string;
  label: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-black/[0.04] bg-white p-3.5 shadow-sm sm:p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-yellow/20 text-brand-dark">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <strong className="block text-xl font-black leading-none">{value}</strong>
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
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[15px] font-black">{title}</h2>
        {action}
      </div>
      <div className="overflow-hidden rounded-2xl border border-black/[0.04] bg-white shadow-sm">
        {children}
      </div>
    </section>
  );
}

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateUser = useAuthStore((state) => state.updateUser);
  const clearCart = useCartStore((state) => state.clear);
  const showToast = useToastStore((state) => state.show);

  const [orderCount, setOrderCount] = useState(0);
  const [deliveredCount, setDeliveredCount] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted',
  );
  const [notificationsBusy, setNotificationsBusy] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetchClientOrders()
      .then((orders) => {
        if (!active) return;
        setOrderCount(orders.length);
        setDeliveredCount(orders.filter((order) => order.status === 'DELIVERED').length);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function saveAvatar(avatar: string) {
    setAvatarSaving(true);
    try {
      const updatedUser = await updateMyAvatar(avatar);
      updateUser(updatedUser);
      showToast(t('profile.photoUpdated'));
      setPhotoOpen(false);
    } catch (error) {
      showToast(getErrorMessage(error), 'error');
      throw error;
    } finally {
      setAvatarSaving(false);
    }
  }

  async function toggleNotifications() {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      showToast('Notifications désactivées dans cette application.');
      return;
    }
    if (notificationsBusy) return;
    setNotificationsBusy(true);
    try {
      const token = await requestNotificationPermissionAndGetToken();
      setNotificationsEnabled(Boolean(token));
      showToast(
        token ? 'Notifications activées.' : 'Autorisation de notification refusée.',
        token ? 'success' : 'error',
      );
    } catch (error) {
      setNotificationsEnabled(false);
      showToast(getErrorMessage(error), 'error');
    } finally {
      setNotificationsBusy(false);
    }
  }

  function confirmLogout() {
    clearCart();
    logout();
    navigate('/login', { replace: true });
  }

  const roleLabel =
    user?.role === 'merchant'
      ? 'MARCHAND'
      : user?.role === 'courier'
        ? 'LIVREUR'
        : 'CLIENT';

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#F7F7F7] pb-28 text-ink-black">
      <header className="relative h-[212px] overflow-visible rounded-b-[32px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark">
        <div className="mx-auto flex max-w-2xl items-start justify-between px-5 pt-5">
          <button
            type="button"
            onClick={() => navigate('/home')}
            aria-label="Retour à l’accueil"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/90 shadow-md backdrop-blur"
          >
            <Icon name="back" className="rtl-mirror h-6 w-6" />
          </button>
          <span className="rounded-full bg-white/90 px-3 py-2 text-[11px] font-black tracking-wide shadow-md">
            {t('profile.myProfile').toUpperCase()}
          </span>
        </div>
      </header>

      <section className="relative z-10 mx-auto -mt-[102px] max-w-2xl px-4 text-center">
        <div className="mx-auto w-fit rounded-full border-[5px] border-[#F7F7F7] bg-white shadow-md">
          <Avatar
            src={user?.avatar}
            name={user?.name ?? 'Client'}
            size="lg"
            className="h-[96px] w-[96px] bg-brand-yellow text-2xl"
          />
        </div>

        <button
          type="button"
          onClick={() => setPhotoOpen(true)}
          className="-mt-3 relative mx-auto flex h-9 items-center gap-1.5 rounded-full border-4 border-[#F7F7F7] bg-ink-black px-3 text-xs font-black text-white shadow-sm"
        >
          <Icon name="camera" className="h-4 w-4" />
          Modifier
        </button>

        <h1 className="mt-3 truncate px-4 text-2xl font-black tracking-tight">
          {user?.name ?? 'Client'}
        </h1>
        <p className="mt-1 truncate px-4 text-sm font-medium text-text-secondary">
          {user?.email ?? ''}
        </p>
        <span className="mt-3 inline-flex rounded-full bg-ink-black px-3.5 py-1.5 text-[10px] font-black tracking-[0.14em] text-brand-yellow">
          {roleLabel}
        </span>
      </section>

      <div className="mx-auto max-w-2xl px-4">
        <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <ProfileStat icon="orders" value={String(orderCount)} label="Commandes" />
          <ProfileStat icon="box" value={String(deliveredCount)} label="Livrées" />
          <ProfileStat icon="star" value="—" label="Note moyenne" />
        </section>

        <SectionCard
          title={t('profile.personalInfo')}
          action={
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand-yellow/25 px-3 text-xs font-black text-brand-dark"
            >
              <Icon name="edit" className="h-4 w-4" />
              {t('profile.editProfile')}
            </button>
          }
        >
          {[
            { icon: 'person' as IconName, label: 'Nom complet', value: user?.name ?? '' },
            { icon: 'email' as IconName, label: 'Email', value: user?.email ?? '' },
          ].map((row) => (
            <div key={row.label} className="flex items-center gap-3 border-b border-surface px-4 py-3.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5] text-text-secondary">
                <Icon name={row.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-text-tertiary">{row.label}</span>
                <span className="mt-0.5 block truncate text-sm font-bold">{row.value}</span>
              </span>
            </div>
          ))}
          <div className="flex items-center gap-3 border-b border-surface px-4 py-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5] text-text-secondary">
              <Icon name="box" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-text-tertiary">Taille</span>
              <span className="mt-0.5 block truncate text-sm font-bold">{user?.size ?? 'M'}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
          >
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
              user?.phone ? 'bg-[#F5F5F5] text-text-secondary' : 'bg-brand-orange/10 text-brand-dark'
            }`}>
              <Icon name="phone" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-text-tertiary">{t('profile.phone')}</span>
              <span className={`mt-0.5 block truncate text-sm font-bold ${
                user?.phone ? '' : 'text-brand-dark'
              }`}>
                {user?.phone || t('profile.addPhone')}
              </span>
            </span>
            <Icon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
          </button>
        </SectionCard>

        <SectionCard title={t('profile.myActivities')}>
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className="flex w-full items-center gap-3 border-b border-surface px-4 py-3.5 text-left"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-yellow/20 text-brand-dark">
              <Icon name="orders" />
            </span>
            <span className="flex-1 text-sm font-bold">{t('profile.myOrders')}</span>
            {orderCount > 0 && (
              <span className="rounded-full bg-ink-black px-2.5 py-1 text-[10px] font-black text-brand-yellow">
                {orderCount}
              </span>
            )}
            <Icon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
          </button>
          <button
            type="button"
            onClick={() => showToast('Gestion des adresses bientôt disponible.')}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-orange/10 text-brand-dark">
              <Icon name="pin" />
            </span>
            <span className="flex-1 text-sm font-bold">{t('profile.addresses')}</span>
            <Icon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
          </button>
        </SectionCard>

        <SectionCard title={t('profile.settings')}>
          <div className="flex items-center gap-3 border-b border-surface px-4 py-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5]">
              <Icon name="bell" />
            </span>
            <span className="flex-1 text-sm font-bold">{t('profile.notifications')}</span>
            <button
              type="button"
              role="switch"
              aria-checked={notificationsEnabled}
              onClick={() => void toggleNotifications()}
              disabled={notificationsBusy}
              className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-60 ${
                notificationsEnabled ? 'bg-success' : 'bg-gray-300'
              }`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[left] ${
                notificationsEnabled ? 'start-[25px]' : 'start-1'
              }`} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setLanguageOpen(true)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F5F5]">
              <Icon name="language" />
            </span>
            <span className="flex-1 text-sm font-bold">{t('profile.language')}</span>
            <span className="text-xs font-black text-text-secondary">
              {(i18n.resolvedLanguage ?? i18n.language ?? 'fr').toUpperCase()}
            </span>
            <Icon name="chevron" className="rtl-mirror h-5 w-5 text-text-tertiary" />
          </button>
        </SectionCard>

        <section className="mt-6">
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-danger/20 bg-white text-sm font-black text-danger shadow-sm"
          >
            <Icon name="logout" className="h-5 w-5" />
            {t('profile.logout')}
          </button>
          <p className="mt-5 text-center text-xs font-semibold text-text-tertiary">
            HawJeyek v1.0.0
          </p>
        </section>
      </div>

      {editOpen && (
        <EditProfileModal
          onClose={() => setEditOpen(false)}
          onSaved={() => setEditOpen(false)}
        />
      )}

      {photoOpen && (
        <div
          className="fixed inset-0 z-[70] grid place-items-end bg-black/45 sm:place-items-center"
          onMouseDown={(event) => event.target === event.currentTarget && !avatarSaving && setPhotoOpen(false)}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="photo-title" className="w-full max-w-md rounded-t-[28px] bg-white p-5 pb-8 shadow-2xl sm:rounded-[28px]">
            <h2 id="photo-title" className="text-lg font-black">{t('profile.changePhoto')}</h2>
            <div className="mt-4">
              <ImageUploader
                imageUrl={user?.avatar}
                onUploadSuccess={saveAvatar}
                buttonLabel={t('profile.changePhoto')}
              />
            </div>
            <button type="button" onClick={() => setPhotoOpen(false)} disabled={avatarSaving} className="mt-4 h-12 w-full rounded-[14px] border border-gray-200 text-sm font-bold">
              {t('common.close')}
            </button>
          </section>
        </div>
      )}

      {languageOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end bg-black/45"
          onMouseDown={(event) => event.target === event.currentTarget && setLanguageOpen(false)}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="language-title" className="w-full rounded-t-[28px] bg-white px-5 pb-8 pt-4 shadow-2xl">
            <div className="mx-auto h-1 w-10 rounded-full bg-gray-300" />
            <h2 id="language-title" className="mt-5 text-center text-lg font-black">{t('profile.chooseLanguage')}</h2>
            <div className="mx-auto mt-3 max-w-md">
              {(['fr', 'ar', 'en'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    localStorage.setItem('hawjeyek_lang', option);
                    void i18n.changeLanguage(option);
                    setLanguageOpen(false);
                    showToast(`${t('profile.language')} : ${option.toUpperCase()}`);
                  }}
                  className="flex h-12 w-full items-center justify-between border-b border-surface px-2 text-sm font-bold"
                >
                  {option === 'fr' ? 'Français' : option === 'ar' ? 'العربية' : 'English'}
                  {(i18n.resolvedLanguage ?? i18n.language).startsWith(option) && <span className="text-brand-dark">✓</span>}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {logoutOpen && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/45 px-5"
          onMouseDown={(event) => event.target === event.currentTarget && setLogoutOpen(false)}
        >
          <section role="alertdialog" aria-modal="true" aria-labelledby="logout-title" className="w-full max-w-sm rounded-[20px] bg-white p-5 shadow-2xl">
            <h2 id="logout-title" className="text-lg font-black">{t('profile.logoutConfirm')}</h2>
            <p className="mt-2 text-sm font-medium text-text-secondary">
              {t('profile.logoutDescription')}
            </p>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setLogoutOpen(false)} className="h-12 flex-1 rounded-[14px] border border-gray-200 text-sm font-bold">
                {t('common.cancel')}
              </button>
              <button type="button" onClick={confirmLogout} className="h-12 flex-1 rounded-[14px] bg-danger text-sm font-black text-white">
                Oui
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function EditProfileModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);
  const showToast = useToastStore((state) => state.show);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [size, setSize] = useState<'S' | 'M' | 'L' | 'XL' | 'XXL'>(
    user?.size ?? 'M',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updatedUser = await updateMyProfile({
        name: name.trim(),
        email: email.trim(),
        phone: phone.replace(/\s/g, ''),
        size,
      });
      updateUser(updatedUser);
      showToast('Profil mis à jour.');
      onSaved();
    } catch (saveError: unknown) {
      const message = getErrorMessage(saveError);
      setError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-end bg-black/45 px-0 sm:place-items-center sm:px-5"
      onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="edit-profile-title" className="w-full max-w-md rounded-t-[28px] bg-white p-5 pb-8 shadow-2xl sm:rounded-[28px]">
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
        <h2 id="edit-profile-title" className="text-xl font-black">{t('profile.editProfile')}</h2>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-xs font-black text-text-secondary">
            {t('auth.fullName')}
            <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} required className="mt-2 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm font-bold text-ink-black outline-none focus:border-brand-orange" />
          </label>
          <label className="block text-xs font-black text-text-secondary">
            {t('auth.email')}
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="mt-2 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm font-bold text-ink-black outline-none focus:border-brand-orange" />
          </label>
          <label className="block text-xs font-black text-text-secondary">
            {t('auth.phone')}
            <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+216 12 345 678" required className="mt-2 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm font-bold text-ink-black outline-none focus:border-brand-orange" />
          </label>
          <label className="block text-xs font-black text-text-secondary">
            Taille
            <select
              value={size}
              onChange={(event) =>
                setSize(event.target.value as 'S' | 'M' | 'L' | 'XL' | 'XXL')
              }
              className="mt-2 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm font-bold text-ink-black outline-none focus:border-brand-orange"
            >
              {(['S', 'M', 'L', 'XL', 'XXL'] as const).map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-semibold text-danger">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={saving} className="h-12 flex-1 rounded-[14px] border border-gray-200 text-sm font-bold">
              {t('common.back')}
            </button>
            <button type="submit" disabled={saving} className="h-12 flex-[2] rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark text-sm font-black text-ink-black disabled:opacity-60">
              {saving ? t('common.loading') : t('common.save')}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
