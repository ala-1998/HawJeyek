import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { fetchStoreItems, createItem, fetchStores } from '../api/admin.api';
import type { MenuItem, Store } from '../api/types';
import { Plus, Trash2, ArrowLeft, X } from 'lucide-react';
import ImageUpload from '../components/ImageUpload';
import { getErrorMessage } from '../api/errorMessage';

export default function StoreDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [store, setStore] = useState<Store | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  async function load() {
    if (!id) return;
    setLoading(true);
    try {
      const [allStores, itemsData] = await Promise.all([
        fetchStores(),
        fetchStoreItems(id),
      ]);
      setStore(allStores.find((s) => s._id === id) ?? null);
      setItems(itemsData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    if (!id) return;

    Promise.all([fetchStores(), fetchStoreItems(id)])
      .then(([allStores, itemsData]) => {
        if (!active) return;
        setStore(allStores.find((s) => s._id === id) ?? null);
        setItems(itemsData);
      })
      .catch((error: unknown) => {
        if (active) console.error(error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="text-center py-12 text-gray-500">Chargement...</div>
    );
  }

  if (!store) {
    return (
      <div className="text-center py-12 text-red-500">
        Boutique introuvable.
      </div>
    );
  }

  return (
    <div>
      <Link
        to="/stores"
        className="inline-flex items-center gap-2 text-gray-500 hover:text-black mb-4 font-bold"
      >
        <ArrowLeft size={18} />
        Retour
      </Link>

      <div className="flex justify-between items-start mb-8">
        <div className="flex gap-4 items-center">
          <img
            src={store.image}
            alt={store.name}
            className="w-16 h-16 rounded-2xl object-cover bg-gray-100"
            onError={(e) => {
              (e.target as HTMLImageElement).src =
                'https://via.placeholder.com/60?text=?';
            }}
          />
          <div>
            <h1 className="text-3xl font-black">{store.name}</h1>
            <p className="text-gray-500 text-sm">
              {items.length} article(s)
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-black text-brand-yellow font-black px-5 py-3 rounded-xl hover:bg-ink-soft"
        >
          <Plus size={20} />
          Ajouter un article
        </button>
      </div>

      {/* Grid items */}
      {items.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border-2 border-dashed border-gray-200">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-yellow-100 mb-4">
            <span className="text-3xl">📦</span>
          </div>
          <p className="text-gray-500 font-semibold">
            Aucun article pour le moment.
          </p>
          <p className="text-gray-400 text-sm mt-1">
            Cliquez sur "Ajouter un article" pour commencer.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div
              key={item._id}
              className="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow border border-gray-100"
            >
              <div className="flex gap-4">
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-20 h-20 rounded-xl object-cover bg-gray-100"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        'https://via.placeholder.com/80?text=?';
                    }}
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-gray-100 flex items-center justify-center text-2xl">
                    📦
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-black truncate">{item.name}</p>
                  <p className="text-xs text-gray-500 truncate mt-1">
                    {item.category}
                  </p>
                  <p className="font-black text-brand-dark text-lg mt-2">
                    {item.price.toFixed(2)} DT
                  </p>
                </div>
              </div>
              <div className="flex justify-end mt-3 pt-3 border-t">
                <button className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <CreateItemModal
          storeId={store._id}
          onClose={() => setShowCreate(false)}
          onSuccess={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}
    </div>
  );
}

// ---------- Modal création article ----------

function CreateItemModal({
  storeId,
  onClose,
  onSuccess,
}: {
  storeId: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState({
    name: '',
    description: '',
    price: 0,
    image: '',
    category: 'general',
    isAvailable: true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit() {
    if (!form.name.trim()) {
      setError('Nom requis');
      return;
    }
    if (form.price <= 0) {
      setError('Prix doit être supérieur à 0');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await createItem({
        storeId,
        name: form.name,
        description: form.description || form.name,
        price: form.price,
        image: form.image,
        category: form.category || 'general',
        isAvailable: form.isAvailable,
      });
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
          <h2 className="text-xl font-black">Nouvel article</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <ImageUpload
            value={form.image}
            onChange={(url) => setForm({ ...form, image: url })}
            label="Image"
            height="h-40"
          />

          <div>
            <label className="block text-sm font-bold mb-2">Nom *</label>
            <input
              placeholder="Ex: Brownies Moul D'or"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold mb-2">
                Prix (DT) *
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                placeholder="2.5"
                value={form.price || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    price: Math.abs(parseFloat(e.target.value)) || 0,
                  })
                }
                className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none font-bold"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-2">Catégorie</label>
              <input
                placeholder="Ex: gâteaux"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value })
                }
                className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">
              Description (optionnel)
            </label>
            <input
              placeholder="Ex: Gâteau au chocolat"
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
            />
          </div>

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
            {saving ? '...' : 'Ajouter'}
          </button>
        </div>
      </div>
    </div>
  );
}