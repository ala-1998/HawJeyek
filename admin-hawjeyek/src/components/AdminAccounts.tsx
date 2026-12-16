import { useEffect, useState, type FormEvent } from 'react';
import {
  createAdminCourier,
  createAdminMerchant,
  fetchAdminCouriers,
  fetchAdminMerchants,
  type AdminMerchant,
  type CreateCourierInput,
  type CreateMerchantInput,
} from '../api/users.api';
import type { Store, User } from '../api/types';
import ImageUpload from './ImageUpload';
import Avatar from './Avatar';

type AccountKind = 'merchant' | 'courier';
type AccountForm = {
  name: string;
  email: string;
  phone: string;
  password: string;
};
type StoreForm = {
  name: string;
  description: string;
  category: string;
  type: Store['type'];
  deliveryFee: string;
  address: string;
  lat: string;
  lng: string;
  image: string;
};

const INITIAL_ACCOUNT: AccountForm = {
  name: '',
  email: '',
  phone: '',
  password: '',
};
const INITIAL_STORE: StoreForm = {
  name: '',
  description: '',
  category: '',
  type: 'restaurant',
  deliveryFee: '0',
  address: '',
  lat: '36.8065',
  lng: '10.1815',
  image: '',
};

function generatePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const randomValues = new Uint32Array(16);
  window.crypto.getRandomValues(randomValues);
  return Array.from(randomValues, (value) => alphabet[value % alphabet.length]).join('');
}

function errorMessage(error: unknown): string {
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

function AccountField({
  label,
  value,
  onChange,
  type = 'text',
  required = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-bold">
      {label}
      <input
        type={type}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 font-medium outline-none focus:border-brand-yellow"
      />
    </label>
  );
}

export default function AdminAccounts({
  onCreated,
}: {
  onCreated: () => void;
}) {
  const [merchants, setMerchants] = useState<AdminMerchant[]>([]);
  const [couriers, setCouriers] = useState<User[]>([]);
  const [kind, setKind] = useState<AccountKind | null>(null);
  const [account, setAccount] = useState<AccountForm>(INITIAL_ACCOUNT);
  const [courierAvatar, setCourierAvatar] = useState('');
  const [store, setStore] = useState<StoreForm>(INITIAL_STORE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAdminMerchants(), fetchAdminCouriers()])
      .then(([merchantList, courierList]) => {
        if (active) {
          setMerchants(merchantList);
          setCouriers(courierList);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  function openForm(accountKind: AccountKind) {
    setAccount({ ...INITIAL_ACCOUNT, password: generatePassword() });
    setStore(INITIAL_STORE);
    setCourierAvatar('');
    setError('');
    setKind(accountKind);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!kind) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (kind === 'merchant') {
        const payload: CreateMerchantInput = {
          ...account,
          name: account.name.trim(),
          email: account.email.trim().toLowerCase(),
          phone: account.phone.trim(),
          store: {
            ...store,
            name: store.name.trim(),
            description: store.description.trim(),
            category: store.category.trim(),
            deliveryFee: Number(store.deliveryFee),
            address: store.address.trim(),
            lat: Number(store.lat),
            lng: Number(store.lng),
            image: store.image.trim(),
          },
        };
        await createAdminMerchant(payload);
        setNotice(`Compte marchand et restaurant créés. Mot de passe temporaire à communiquer : ${account.password}`);
      } else {
        if (!courierAvatar) {
          setError('La photo de profil est obligatoire pour un livreur.');
          setSaving(false);
          return;
        }
        const payload: CreateCourierInput = {
          ...account,
          name: account.name.trim(),
          email: account.email.trim().toLowerCase(),
          phone: account.phone.trim(),
          avatar: courierAvatar,
        };
        await createAdminCourier(payload);
        setNotice(`Compte livreur créé. Mot de passe temporaire à communiquer : ${account.password}`);
      }
      setKind(null);
      setReloadKey((key) => key + 1);
      onCreated();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setSaving(false);
    }
  }

  function updateAccount(field: keyof AccountForm, value: string) {
    setAccount((current) => ({ ...current, [field]: value }));
  }

  function updateStore(field: keyof StoreForm, value: string) {
    setStore((current) => ({ ...current, [field]: value }));
  }

  return (
    <section className="mb-8 rounded-2xl bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-black">Marchands &amp; Restaurants</h2>
          <p className="mt-1 text-sm text-gray-500">
            Les comptes professionnels sont créés uniquement par l’administration.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm('merchant')}
          className="min-h-11 rounded-xl bg-ink-black px-4 py-2 text-sm font-bold text-brand-yellow"
        >
          Nouveau marchand
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-700" role="status">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-gray-500">Chargement des comptes…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="admin-responsive-table w-full min-w-[560px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">Marchand</th>
                <th className="px-4 py-3">Email / téléphone</th>
                <th className="px-4 py-3">Restaurant</th>
                <th className="px-4 py-3">Catégorie</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {merchants.map(({ user, store: merchantStore }) => (
                <tr key={user._id}>
                  <td data-label="Marchand" className="px-4 py-3 font-bold">{user.name}</td>
                  <td data-label="Email / téléphone" className="break-all px-4 py-3 text-gray-600">
                    {user.email}<br />{user.phone}
                  </td>
                  <td data-label="Restaurant" className="px-4 py-3">{merchantStore?.name ?? 'Non associé'}</td>
                  <td data-label="Catégorie" className="px-4 py-3">{merchantStore?.category ?? '—'}</td>
                </tr>
              ))}
              {merchants.length === 0 && (
                <tr><td className="px-4 py-6 text-center text-gray-500" colSpan={4}>Aucun marchand.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="mb-5 mt-10 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-black">Livreurs</h2>
          <p className="mt-1 text-sm text-gray-500">Comptes créés et gérés par l’administration.</p>
        </div>
        <button
          type="button"
          onClick={() => openForm('courier')}
          className="min-h-11 rounded-xl bg-ink-black px-4 py-2 text-sm font-bold text-brand-yellow"
        >
          Nouveau livreur
        </button>
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-gray-500">Chargement des comptes…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="admin-responsive-table w-full min-w-[420px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">Livreur</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Téléphone</th>
                <th className="px-4 py-3">Disponibilité</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {couriers.map((courier) => (
                <tr key={courier._id}>
                  <td data-label="Livreur" className="px-4 py-3 font-bold">
                    <span className="flex items-center gap-3">
                      <Avatar src={courier.avatar} name={courier.name} size="md" />
                      {courier.name}
                    </span>
                  </td>
                  <td data-label="Email" className="break-all px-4 py-3">{courier.email}</td>
                  <td data-label="Téléphone" className="px-4 py-3">{courier.phone}</td>
                  <td data-label="Disponibilité" className="px-4 py-3">{courier.isAvailable ? 'Disponible' : 'Indisponible'}</td>
                </tr>
              ))}
              {couriers.length === 0 && (
                <tr><td className="px-4 py-6 text-center text-gray-500" colSpan={4}>Aucun livreur.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {kind && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-dialog-title"
            className="h-[100dvh] w-full overflow-y-auto rounded-none bg-white p-4 shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl sm:p-6"
          >
            <h2 id="account-dialog-title" className="mb-5 text-xl font-black">
              {kind === 'merchant' ? 'Nouveau marchand et restaurant' : 'Nouveau livreur'}
            </h2>
            <form onSubmit={(event) => void submit(event)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <AccountField label="Nom complet" value={account.name} onChange={(value) => updateAccount('name', value)} />
                <AccountField label="Email" type="email" value={account.email} onChange={(value) => updateAccount('email', value)} />
                <AccountField label="Téléphone" type="tel" value={account.phone} onChange={(value) => updateAccount('phone', value)} />
                <label className="block text-sm font-bold">
                  Mot de passe
                  <span className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={account.password}
                      onChange={(event) => updateAccount('password', event.target.value)}
                      className="min-h-11 min-w-0 flex-1 rounded-lg border border-gray-200 px-3 font-medium outline-none focus:border-brand-yellow"
                    />
                    <button
                      type="button"
                      onClick={() => updateAccount('password', generatePassword())}
                      className="rounded-lg border border-gray-200 px-3 text-xs font-bold"
                    >
                      Générer
                    </button>
                  </span>
                </label>
              </div>

              {kind === 'merchant' && (
                <fieldset className="space-y-4 rounded-xl border border-gray-200 p-4">
                  <legend className="px-2 font-black">Restaurant associé</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <AccountField label="Nom du restaurant" value={store.name} onChange={(value) => updateStore('name', value)} />
                    <AccountField label="Catégorie" value={store.category} onChange={(value) => updateStore('category', value)} />
                    <label className="block text-sm font-bold">
                      Type
                      <select
                        value={store.type}
                        onChange={(event) => updateStore('type', event.target.value)}
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-200 px-3 font-medium"
                      >
                        <option value="restaurant">Restaurant</option>
                        <option value="bakery">Boulangerie</option>
                        <option value="pharmacy">Pharmacie</option>
                        <option value="greengrocer">Primeur</option>
                        <option value="shop">Boutique</option>
                        <option value="supermarket">Supermarché</option>
                      </select>
                    </label>
                    <AccountField label="Frais de livraison" type="number" value={store.deliveryFee} onChange={(value) => updateStore('deliveryFee', value)} />
                    <AccountField label="Latitude" type="number" value={store.lat} onChange={(value) => updateStore('lat', value)} />
                    <AccountField label="Longitude" type="number" value={store.lng} onChange={(value) => updateStore('lng', value)} />
                    <AccountField label="Image (URL)" required={false} value={store.image} onChange={(value) => updateStore('image', value)} />
                    <AccountField label="Description" required={false} value={store.description} onChange={(value) => updateStore('description', value)} />
                  </div>
                  <ImageUpload
                    value={store.image}
                    onChange={(url) => updateStore('image', url)}
                    label="Ou téléverser une image depuis le PC"
                    height="h-32"
                  />
                  <AccountField label="Adresse" value={store.address} onChange={(value) => updateStore('address', value)} />
                </fieldset>
              )}

              {kind === 'courier' && (
                <div>
                  <ImageUpload
                    value={courierAvatar}
                    onChange={setCourierAvatar}
                    label="Photo de profil du livreur (obligatoire)"
                    height="h-40"
                  />
                  {!courierAvatar && (
                    <p className="mt-2 text-xs font-semibold text-text-secondary">
                      Téléversez une photo pour pouvoir créer le compte.
                    </p>
                  )}
                </div>
              )}

              {error && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{error}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setKind(null)} className="min-h-11 rounded-lg border border-gray-200 px-4 font-bold">
                  Annuler
                </button>
                <button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-ink-black px-5 font-bold text-brand-yellow disabled:opacity-50">
                  {saving ? 'Création…' : 'Créer le compte'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
