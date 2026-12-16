import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pencil, Plus, RefreshCw, Store as StoreIcon, Trash2 } from 'lucide-react';
import {
  deleteAdminStoreMenuItem,
  fetchAdminStoreMenu,
  fetchStores,
} from '../api/admin.api';
import type { MenuItem, Store } from '../api/types';
import { getErrorMessage } from '../api/errorMessage';
import AdminMenuItemFormModal from '../components/AdminMenuItemFormModal';

function storeTypeLabel(type: Store['type']): string {
  const labels: Record<Store['type'], string> = {
    restaurant: 'Restaurant',
    bakery: 'Boulangerie',
    pharmacy: 'Pharmacie',
    greengrocer: 'Primeur',
    shop: 'Boutique',
    supermarket: 'Supermarché',
  };
  return labels[type];
}

function sortItems(items: MenuItem[]): MenuItem[] {
  return [...items].sort(
    (left, right) =>
      left.category.localeCompare(right.category) ||
      left.name.localeCompare(right.name),
  );
}

export default function AdminRestaurantsPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loadingStores, setLoadingStores] = useState(true);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const menuRequestId = useRef(0);

  useEffect(() => {
    let active = true;
    fetchStores({ limit: 500 })
      .then((storeList) => {
        if (active) {
          setStores(storeList);
          setError('');
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError, 'Impossible de charger les restaurants.'));
      })
      .finally(() => {
        if (active) setLoadingStores(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function openStore(store: Store) {
    const requestId = ++menuRequestId.current;
    setSelectedStore(store);
    setItems([]);
    setError('');
    setNotice('');
    setLoadingMenu(true);
    try {
      const storeItems = await fetchAdminStoreMenu(store._id);
      if (requestId === menuRequestId.current) setItems(storeItems);
    } catch (loadError: unknown) {
      if (requestId === menuRequestId.current) {
        setError(getErrorMessage(loadError, 'Impossible de charger ce menu.'));
      }
    } finally {
      if (requestId === menuRequestId.current) setLoadingMenu(false);
    }
  }

  async function refreshMenu() {
    if (!selectedStore) return;
    const requestId = ++menuRequestId.current;
    setLoadingMenu(true);
    setError('');
    try {
      const storeItems = await fetchAdminStoreMenu(selectedStore._id);
      if (requestId === menuRequestId.current) setItems(storeItems);
    } catch (loadError: unknown) {
      if (requestId === menuRequestId.current) {
        setError(getErrorMessage(loadError, 'Impossible d’actualiser ce menu.'));
      }
    } finally {
      if (requestId === menuRequestId.current) setLoadingMenu(false);
    }
  }

  function returnToStores() {
    menuRequestId.current += 1;
    setSelectedStore(null);
    setItems([]);
    setError('');
    setNotice('');
  }

  function handleItemSaved(savedItem: MenuItem) {
    setItems((current) =>
      sortItems(
        current.some((item) => item._id === savedItem._id)
          ? current.map((item) =>
              item._id === savedItem._id ? savedItem : item,
            )
          : [...current, savedItem],
      ),
    );
    setFormOpen(false);
    setEditingItem(null);
    setError('');
    setNotice(
      savedItem._id === editingItem?._id
        ? 'Plat modifié.'
        : 'Plat ajouté au menu.',
    );
  }

  async function removeItem(item: MenuItem) {
    if (!selectedStore) return;
    if (!window.confirm(`Supprimer « ${item.name} » de ce menu ?`)) return;
    setError('');
    setNotice('');
    try {
      await deleteAdminStoreMenuItem(selectedStore._id, item._id);
      setItems((current) => current.filter((entry) => entry._id !== item._id));
      setNotice('Plat supprimé du menu.');
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError, 'Impossible de supprimer ce plat.'));
    }
  }

  return (
    <main>
      <header className="mb-6 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black md:text-3xl">Restaurants &amp; Menus</h1>
          <p className="mt-1 text-gray-500">
            Gérez les plats de tous les restaurants et commerces.
          </p>
        </div>
        {selectedStore && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refreshMenu()}
              disabled={loadingMenu}
              aria-label="Actualiser le menu"
              className="grid h-11 w-11 place-items-center rounded-xl border border-gray-200 disabled:opacity-50"
            >
              <RefreshCw size={18} className={loadingMenu ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setFormOpen(true);
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ink-black px-4 py-2 font-bold text-brand-yellow"
            >
              <Plus size={18} />
              Ajouter un plat
            </button>
          </div>
        )}
      </header>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-700" role="status">
          {notice}
        </p>
      )}

      {!selectedStore ? (
        loadingStores ? (
          <div className="rounded-2xl bg-white p-8 text-center text-gray-500">
            Chargement des restaurants…
          </div>
        ) : stores.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center text-gray-500">
            Aucun restaurant ou commerce trouvé.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {stores.map((store) => (
              <button
                type="button"
                key={store._id}
                onClick={() => void openStore(store)}
                className="flex min-h-32 items-start gap-4 rounded-2xl bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-yellow/20 text-brand-dark">
                  <StoreIcon size={24} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-lg font-black">{store.name}</span>
                  <span className="mt-1 block text-sm text-gray-500">
                    {storeTypeLabel(store.type)} · {store.category}
                  </span>
                  <span className="mt-2 block truncate text-xs text-gray-500">
                    {store.ownerId?.name
                      ? `Propriétaire : ${store.ownerId.name}`
                      : 'Aucun propriétaire associé'}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )
      ) : (
        <section>
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-5 shadow-sm">
            <button
              type="button"
              onClick={returnToStores}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 font-bold text-gray-600 hover:bg-gray-100"
            >
              <ArrowLeft size={18} />
              Restaurants
            </button>
            <span className="h-8 w-px bg-gray-200" />
            <div>
              <h2 className="break-all text-xl font-black">{selectedStore.name}</h2>
              <p className="text-sm text-gray-500">
                {storeTypeLabel(selectedStore.type)} ·{' '}
                {selectedStore.ownerId?.name ?? 'Sans propriétaire'}
              </p>
            </div>
          </div>

          {loadingMenu ? (
            <div className="rounded-2xl bg-white p-8 text-center text-gray-500">
              Chargement du menu…
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-white p-10 text-center">
              <p className="font-bold text-gray-700">Aucun plat dans ce menu.</p>
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setFormOpen(true);
                }}
                className="mt-4 rounded-xl bg-ink-black px-4 py-3 font-bold text-brand-yellow"
              >
                Ajouter le premier plat
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <article key={item._id} className="overflow-hidden rounded-2xl bg-white shadow-sm">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-40 w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-40 place-items-center bg-gray-100 text-gray-400">
                      Aucune image
                    </div>
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-black">{item.name}</h3>
                        <p className="mt-1 text-xs text-gray-500">
                          {item.category || 'Général'} ·{' '}
                          {item.isAvailable ? 'Disponible' : 'Indisponible'}
                        </p>
                      </div>
                      <span className="shrink-0 font-black text-brand-dark">
                        {item.price.toFixed(2)} DT
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-2 min-h-10 text-sm text-gray-600">
                      {item.description}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-gray-500">
                      {(item.options ?? []).length} groupe(s) d’options
                    </p>
                    <div className="mt-4 flex justify-end gap-2 border-t pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(item);
                          setFormOpen(true);
                        }}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 py-2 text-sm font-bold hover:bg-gray-100"
                      >
                        <Pencil size={15} />
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeItem(item)}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 py-2 text-sm font-bold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={15} />
                        Supprimer
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {formOpen && selectedStore && (
        <AdminMenuItemFormModal
          key={editingItem?._id ?? 'new-admin-menu-item'}
          storeId={selectedStore._id}
          item={editingItem}
          onClose={() => {
            setFormOpen(false);
            setEditingItem(null);
          }}
          onSaved={handleItemSaved}
        />
      )}
    </main>
  );
}
