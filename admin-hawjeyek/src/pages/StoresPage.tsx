import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchStores,
  deleteStore,
  createStore,
  fetchUsers,
} from '../api/admin.api';
import type { Store, User } from '../api/types';
import { Trash2, Plus, X } from 'lucide-react';
import ImageUpload from '../components/ImageUpload';
import { getErrorMessage } from '../api/errorMessage';

const STORE_TYPES = [
  { value: 'bakery', label: 'Boulangerie', emoji: '🥖' },
  { value: 'pharmacy', label: 'Pharmacie', emoji: '💊' },
  { value: 'greengrocer', label: 'Primeur', emoji: '🥬' },
  { value: 'supermarket', label: 'Supermarché', emoji: '🛒' },
  { value: 'shop', label: 'Boutique', emoji: '🏪' },
];

export default function StoresPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [merchants, setMerchants] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([fetchStores(), fetchUsers({ role: 'merchant' })])
      .then(([data, merchantsData]) => {
        if (!active) return;
        setStores(data);
        setMerchants(merchantsData);
      })
      .catch((err: unknown) => {
        if (active) console.error('Load error:', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  function refresh() {
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Supprimer "${name}" ?`)) return;
    await deleteStore(id);
    refresh();
  }

  const depots = stores.filter((s) => s.type !== 'restaurant');
  const restaurants = stores.filter((s) => s.type === 'restaurant');

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-black">Boutiques</h1>
          <p className="text-gray-500 mt-1">
            Dépôts HawJeyek + Restaurants partenaires
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-black text-brand-yellow font-black px-5 py-3 rounded-xl hover:bg-ink-soft transition-colors"
        >
          <Plus size={20} />
          Nouveau dépôt
        </button>
      </div>

      {/* ====== DÉPÔTS ====== */}
      <div className="mb-10">
        <h2 className="text-lg font-black mb-3">Dépôts HawJeyek</h2>
        {loading ? (
          <div className="text-center py-8 text-gray-500">Chargement...</div>
        ) : depots.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border-2 border-dashed border-gray-200">
            <p className="text-gray-500 font-semibold">
              Aucun dépôt encore. Cliquez sur "Nouveau dépôt".
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {depots.map((store) => {
              const typeInfo = STORE_TYPES.find((t) => t.value === store.type);
              return (
                <div
                  key={store._id}
                  className="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow border border-gray-100"
                >
                  <div className="flex gap-4">
                    <img
                      src={store.image}
                      alt={store.name}
                      className="w-20 h-20 rounded-xl object-cover bg-gray-100"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          'https://via.placeholder.com/80?text=?';
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-black truncate">{store.name}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        🛵 {store.deliveryFee.toFixed(2)} DT
                      </p>
                      <span className="inline-block mt-2 px-2 py-1 bg-yellow-100 text-yellow-700 text-xs font-bold rounded">
                        {typeInfo?.emoji} {typeInfo?.label}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4 pt-4 border-t">
                    <Link
                      to={`/stores/${store._id}`}
                      className="flex-1 text-center py-2 bg-black text-brand-yellow rounded-lg font-bold text-sm hover:bg-ink-soft transition-colors"
                    >
                      Gérer les articles
                    </Link>
                    <button
                      onClick={() => handleDelete(store._id, store.name)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ====== RESTAURANTS ====== */}
      <div>
        <h2 className="text-lg font-black mb-3">
          Restaurants partenaires ({restaurants.length})
        </h2>
        {restaurants.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border-2 border-dashed border-gray-200">
            <p className="text-gray-500 font-semibold">
              Aucun restaurant encore.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {restaurants.map((store) => (
              <div
                key={store._id}
                className="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow border border-gray-100"
              >
                <div className="flex gap-4">
                  <img
                    src={store.image}
                    alt={store.name}
                    className="w-20 h-20 rounded-xl object-cover bg-gray-100"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        'https://via.placeholder.com/80?text=?';
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-black truncate">{store.name}</p>
                    <p className="text-xs text-gray-500 truncate">
                      {store.address || "Pas d'adresse"}
                    </p>
                    <span className="inline-block mt-2 px-2 py-1 bg-yellow-100 text-yellow-700 text-xs font-bold rounded">
                      🍔 Restaurant
                    </span>
                  </div>
                </div>
                <div className="flex gap-2 mt-4 pt-4 border-t">
                  <Link
                    to={`/stores/${store._id}`}
                    className="flex-1 text-center py-2 bg-gray-100 hover:bg-gray-200 rounded-lg font-bold text-sm"
                  >
                    Voir items
                  </Link>
                  <button
                    onClick={() => handleDelete(store._id, store.name)}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <CreateStoreModal
          merchants={merchants}
          onClose={() => setShowCreate(false)}
          onSuccess={() => {
            setShowCreate(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}

// ---------- Modal création ----------

function CreateStoreModal({
  merchants,
  onClose,
  onSuccess,
}: {
  merchants: User[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState({
    name: '',
    description: '',
    image: '',
    category: 'general',
    type: 'supermarket',
    address: '',
    phone: '',
    lat: 36.8065,
    lng: 10.1815,
    deliveryFee: 3,
    deliveryTimeMin: 30,
    prepTimeAvg: 10,
    ownerId: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isRestaurant = form.type === 'restaurant';

  async function handleSubmit() {
    if (!form.name.trim()) {
      setError('Nom requis');
      return;
    }
    if (isRestaurant && !form.ownerId) {
      setError('Sélectionnez un propriétaire pour ce restaurant');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await createStore({ ...form, ownerId: isRestaurant ? form.ownerId : '' });
      onSuccess();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erreur'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-auto">
      <div className="bg-white rounded-3xl w-full max-w-lg my-8">
        <div className="px-6 py-4 border-b flex justify-between items-center">
          <h2 className="text-xl font-black">Nouveau dépôt</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Nom */}
          <div>
            <label className="block text-sm font-bold mb-2">Nom *</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
              placeholder="Ex: Supermarché HawJeyek"
            />
          </div>

          {/* Type */}
          <div>
            <label className="block text-sm font-bold mb-2">Type *</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none font-semibold"
            >
              <option value="restaurant">🍔 Restaurant</option>
              {STORE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.emoji} {t.label}
                </option>
              ))}
            </select>
          </div>

          {/* Image */}
          <ImageUpload
            value={form.image}
            onChange={(url) => setForm({ ...form, image: url })}
            label="Image"
            height="h-32"
          />

          {/* Frais livraison (toujours) */}
          <div>
            <label className="block text-sm font-bold mb-2">
              Frais livraison (DT) *
            </label>
            <input
              type="number"
              min="0"
              step="0.1"
              value={form.deliveryFee}
              onChange={(e) =>
                setForm({
                  ...form,
                  deliveryFee: Math.abs(parseFloat(e.target.value)) || 0,
                })
              }
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none font-bold"
            />
            <p className="text-xs text-gray-500 mt-1">
              Ce que le livreur touche pour cette course
            </p>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-bold mb-2">
              Description (optionnel)
            </label>
            <input
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
              placeholder="Ex: Produits d'épicerie"
            />
          </div>

          {/* Adresse pour NON-RESTAURANTS (dépôt) */}
          {!isRestaurant && (
            <div>
              <label className="block text-sm font-bold mb-2">
                Adresse du dépôt *
              </label>
              <input
                value={form.address}
                onChange={(e) =>
                  setForm({ ...form, address: e.target.value })
                }
                className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
                placeholder="Ex: Avenue de Rome, Tunis"
              />
              <p className="text-xs text-gray-500 mt-1">
                Le livreur ira à cette adresse pour récupérer les articles.
              </p>
            </div>
          )}

          {/* ===== RESTAURANT UNIQUEMENT ===== */}
          {isRestaurant && (
            <>
              <div>
                <label className="block text-sm font-bold mb-2">
                  Propriétaire *
                </label>
                <select
                  value={form.ownerId}
                  onChange={(e) =>
                    setForm({ ...form, ownerId: e.target.value })
                  }
                  className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
                >
                  <option value="">-- Sélectionner --</option>
                  {merchants.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name} ({m.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold mb-2">
                    Adresse
                  </label>
                  <input
                    value={form.address}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
                    placeholder="Av. Habib Bourguiba"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold mb-2">
                    Téléphone
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
                    placeholder="+216 XX XXX XXX"
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="bg-red-50 text-red-600 px-4 py-3 rounded-xl text-sm font-semibold">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl border-2 border-gray-200 font-bold"
          >
            Annuler
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 py-3 rounded-xl bg-black text-brand-yellow font-black disabled:opacity-50"
          >
            {saving ? 'Création...' : 'Créer'}
          </button>
        </div>
      </div>
    </div>
  );
}