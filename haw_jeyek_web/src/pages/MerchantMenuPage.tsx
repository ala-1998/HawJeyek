import axios from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteMerchantMenuItem,
  fetchMerchantMenu,
  fetchMerchantStores,
  toggleMerchantMenuItemAvailability,
  type MerchantMenuItem,
  type MerchantStore,
} from '../api/merchant.api';
import ImageWithFallback from '../components/ImageWithFallback';
import MenuItemFormModal from '../components/MenuItemFormModal';
import { useToastStore } from '../store/toast.store';

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Une erreur est survenue.';
  }
  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function formatPrice(price: number): string {
  return `${price.toFixed(2)} DT`;
}

function categoryLabel(category: string): string {
  if (!category) return 'Général';
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export default function MerchantMenuPage() {
  const [stores, setStores] = useState<MerchantStore[]>([]);
  const [items, setItems] = useState<MerchantMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MerchantMenuItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MerchantMenuItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyItemIds, setBusyItemIds] = useState<string[]>([]);
  const showToast = useToastStore((state) => state.show);

  const reload = useCallback(() => {
    setError('');
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadMenu() {
      try {
        const nextStores = await fetchMerchantStores();
        if (!active) return;
        setStores(nextStores);
        const store = nextStores[0];
        if (!store) {
          setItems([]);
          return;
        }
        const nextItems = await fetchMerchantMenu(store._id);
        if (active) {
          setItems(nextItems);
          setError('');
        }
      } catch (loadError: unknown) {
        if (active) setError(getErrorMessage(loadError));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadMenu();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, MerchantMenuItem[]>();
    for (const item of items) {
      const category = item.category || 'general';
      groups.set(category, [...(groups.get(category) ?? []), item]);
    }
    return [...groups.entries()].sort(([left], [right]) =>
      left.localeCompare(right),
    );
  }, [items]);

  function handleItemSaved(savedItem: MerchantMenuItem) {
    setItems((current) => {
      const exists = current.some((item) => item._id === savedItem._id);
      return exists
        ? current.map((item) =>
            item._id === savedItem._id ? savedItem : item,
          )
        : [...current, savedItem].sort(
            (left, right) =>
              left.category.localeCompare(right.category) ||
              left.name.localeCompare(right.name),
          );
    });
    setFormOpen(false);
    setEditingItem(null);
    setError('');
    showToast(
      editingItem ? 'Article modifié avec succès.' : 'Article ajouté au menu.',
    );
  }

  async function handleToggleAvailability(item: MerchantMenuItem) {
    const nextValue = !item.isAvailable;
    setBusyItemIds((current) => [...current, item._id]);
    setError('');
    try {
      await toggleMerchantMenuItemAvailability(item._id, nextValue);
      setItems((current) =>
        current.map((entry) =>
          entry._id === item._id ? { ...entry, isAvailable: nextValue } : entry,
        ),
      );
    } catch (toggleError: unknown) {
      setError(getErrorMessage(toggleError));
    } finally {
      setBusyItemIds((current) => current.filter((id) => id !== item._id));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteMerchantMenuItem(deleteTarget._id);
      setItems((current) =>
        current.filter((item) => item._id !== deleteTarget._id),
      );
      showToast('Article supprimé.');
      setDeleteTarget(null);
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError));
    } finally {
      setDeleting(false);
    }
  }

  const store = stores[0];

  return (
    <main className="min-h-screen bg-bg text-ink-black">
      <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
        <div className="min-w-0">
          <h1 className="text-lg font-black">Menu</h1>
          <p className="truncate text-[11.5px] font-semibold text-text-tertiary">
            {store?.name ?? 'Mon commerce'}
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          aria-label="Actualiser le menu"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-black transition hover:bg-surface disabled:opacity-50"
        >
          <svg
            className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
          </svg>
        </button>
      </header>

      <div className="mx-auto max-w-3xl px-5 pb-6 pt-2">
        {error && (
          <p
            className="mb-4 rounded-[14px] border border-danger/20 bg-danger/10 p-3 text-sm font-semibold text-danger"
            role="alert"
          >
            {error}
          </p>
        )}

        {loading && items.length === 0 ? (
          <div className="flex min-h-[50vh] items-center justify-center">
            <span
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-yellow border-t-brand-dark"
              role="status"
              aria-label="Chargement du menu"
            />
          </div>
        ) : !store ? (
          <MenuEmptyState message="Aucun commerce disponible pour gérer le menu." />
        ) : items.length === 0 ? (
          <MenuEmptyState message="Aucun plat pour le moment.\nAjoutez votre premier plat !" />
        ) : (
          <div className="space-y-5">
            {groupedItems.map(([category, categoryItems]) => (
              <section key={category}>
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="text-base font-black">
                    {categoryLabel(category)}
                  </h2>
                  <span className="rounded-lg bg-brand-yellow px-2 py-0.5 text-[11px] font-black text-ink-black">
                    {categoryItems.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {categoryItems.map((item) => (
                    <MenuItemCard
                      key={item._id}
                      item={item}
                      busy={busyItemIds.includes(item._id)}
                      onEdit={() => {
                        setEditingItem(item);
                        setFormOpen(true);
                      }}
                      onDelete={() => setDeleteTarget(item)}
                      onToggle={() => void handleToggleAvailability(item)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {store && (
        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setFormOpen(true);
          }}
          aria-label="Ajouter un article"
          className="fixed bottom-[112px] right-5 z-40 flex h-14 items-center gap-2 rounded-full bg-ink-black px-5 text-sm font-black text-brand-yellow shadow-xl transition hover:bg-ink-soft"
        >
          <span className="text-2xl leading-none">+</span>
          Ajouter
        </button>
      )}

      {formOpen && store && (
        <MenuItemFormModal
          key={editingItem?._id ?? 'new-menu-item'}
          storeId={store._id}
          item={editingItem}
          onClose={() => {
            setFormOpen(false);
            setEditingItem(null);
          }}
          onSaved={handleItemSaved}
        />
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-black/45 px-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setDeleteTarget(null);
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-menu-item-title"
            className="w-full max-w-sm rounded-[18px] bg-white p-5 shadow-2xl"
          >
            <h2
              id="delete-menu-item-title"
              className="text-lg font-black"
            >
              Supprimer le plat ?
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              « {deleteTarget.name} » sera définitivement supprimé.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-[14px] px-4 py-2.5 font-bold text-text-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deleting}
                className="rounded-[14px] bg-danger px-4 py-2.5 font-bold text-white disabled:opacity-60"
              >
                {deleting ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function MenuEmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
      <span className="grid h-24 w-24 place-items-center rounded-full bg-brand-yellow/15 text-brand-dark">
        <svg
          className="h-12 w-12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 5h18M5 5v5a3 3 0 0 0 6 0V5m2 0v5a3 3 0 0 0 6 0V5M5 13v6h14v-6" />
        </svg>
      </span>
      <p className="mt-4 whitespace-pre-line px-8 text-sm font-semibold leading-6 text-text-secondary">
        {message}
      </p>
    </div>
  );
}

function MenuItemCard({
  item,
  busy,
  onEdit,
  onDelete,
  onToggle,
}: {
  item: MerchantMenuItem;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: () => void;
}) {
  return (
    <article
      className={`flex gap-3 rounded-[18px] bg-white p-3 ${
        item.isAvailable ? '' : 'border border-danger/30'
      }`}
    >
      <ImageWithFallback
        src={item.image}
        alt=""
        className="h-[76px] w-[76px] shrink-0 rounded-xl object-cover"
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[15px] font-black">
            {item.name}
          </h3>
          {!item.isAvailable && (
            <span className="rounded-full bg-danger px-2 py-1 text-[9px] font-black tracking-wide text-white">
              RUPTURE
            </span>
          )}
        </div>
        <p className="mt-1 line-clamp-2 text-xs leading-[1.3] text-text-secondary">
          {item.description}
        </p>
        <div className="mt-2 flex items-center">
          <span className="text-[14.5px] font-black text-brand-dark">
            {formatPrice(item.price)}
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <IconAction label={`Modifier ${item.name}`} onClick={onEdit}>
              <svg
                className="h-[18px] w-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 5 4 4M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15v5Z" />
              </svg>
            </IconAction>
            <IconAction
              label={`Supprimer ${item.name}`}
              danger
              onClick={onDelete}
            >
              <svg
                className="h-[18px] w-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
              </svg>
            </IconAction>
          </span>
        </div>
        <label className="mt-1.5 flex w-fit cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={item.isAvailable}
            disabled={busy}
            onChange={onToggle}
            className="h-4 w-4 accent-success disabled:opacity-50"
            aria-label={`${item.isAvailable ? 'Rendre indisponible' : 'Rendre disponible'} : ${item.name}`}
          />
          <span
            className={`text-xs font-extrabold ${
              item.isAvailable ? 'text-success' : 'text-danger'
            }`}
          >
            {item.isAvailable ? 'Disponible' : 'Rupture'}
          </span>
        </label>
      </div>
    </article>
  );
}

function IconAction({
  label,
  danger = false,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`grid h-[34px] w-[34px] place-items-center rounded-[10px] ${
        danger
          ? 'bg-danger/10 text-danger'
          : 'bg-surface text-ink-black'
      }`}
    >
      {children}
    </button>
  );
}
