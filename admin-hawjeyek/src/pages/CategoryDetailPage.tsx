import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  fetchCategoryItems,
  addItemToCategory,
  updateCategoryItem,
  deleteCategoryItem,
  fetchCategories,
  type Category,
  type CategoryItem,
  type CategoryOptionChoice,
  type CategoryOptionGroup,
} from '../api/categories.api';
import { Plus, Trash2, ArrowLeft, X, Pencil } from 'lucide-react';
import ImageUpload from '../components/ImageUpload';
import { getErrorMessage } from '../api/errorMessage';

type ItemForm = {
  name: string;
  description: string;
  price: number;
  image: string;
  options: CategoryOptionGroup[];
};

const emptyGroup = (): CategoryOptionGroup => ({
  name: '',
  required: false,
  multiSelect: false,
  minSelectable: 0,
  maxSelectable: 1,
  choices: [{ name: '', price: 0, isActive: true }],
});

function createForm(item?: CategoryItem): ItemForm {
  return {
    name: item?.name ?? '',
    description: item?.description ?? '',
    price: item?.price ?? 0,
    image: item?.image ?? '',
    options: (item?.options ?? []).map((group) => ({
      name: group.name,
      required: group.required,
      multiSelect: group.multiSelect,
      minSelectable: group.minSelectable ?? (group.required ? 1 : 0),
      maxSelectable:
        group.maxSelectable ??
        (group.multiSelect ? group.choices.length : 1),
      choices: group.choices.map((choice) => ({
        name: choice.name,
        price: choice.price,
        isActive: choice.isActive !== false,
      })),
    })),
  };
}

export default function CategoryDetailPage() {
  const { type } = useParams<{ type: string }>();
  const [category, setCategory] = useState<Category | null>(null);
  const [items, setItems] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState<CategoryItem | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  async function load() {
    if (!type) return;
    setLoading(true);
    try {
      const [cats, itemsData] = await Promise.all([
        fetchCategories(),
        fetchCategoryItems(type),
      ]);
      setCategory(cats.find((c) => c.type === type) ?? null);
      setItems(itemsData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    if (!type) return;

    Promise.all([fetchCategories(), fetchCategoryItems(type)])
      .then(([cats, itemsData]) => {
        if (!active) return;
        setCategory(cats.find((c) => c.type === type) ?? null);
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
  }, [type]);

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Supprimer "${name}" ?`)) return;
    await deleteCategoryItem(id);
    load();
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Chargement...</div>;
  }

  if (!category) {
    return (
      <div className="text-center py-12 text-red-500">
        Catégorie introuvable.
      </div>
    );
  }

  return (
    <div>
      <Link
        to="/categories"
        className="inline-flex items-center gap-2 text-gray-500 hover:text-black mb-4 font-bold"
      >
        <ArrowLeft size={18} />
        Retour aux catégories
      </Link>

      <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:mb-8 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-yellow to-brand-dark flex items-center justify-center text-3xl shadow-lg">
            {category.emoji}
          </div>
          <div>
            <h1 className="break-words text-2xl font-black md:text-3xl">{category.name}</h1>
            <p className="text-gray-500 text-sm">
              {items.length} article{items.length > 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingItem(null);
            setShowCreate(true);
          }}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-black px-5 py-3 font-black text-brand-yellow hover:bg-ink-soft sm:w-auto"
        >
          <Plus size={20} />
          Ajouter un article
        </button>
      </div>

      {items.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border-2 border-dashed border-gray-200">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-yellow-100 mb-4">
            <span className="text-3xl">{category.emoji}</span>
          </div>
          <p className="text-gray-500 font-semibold">
            Aucun article dans cette catégorie.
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
                    {item.description || '—'}
                  </p>
                  <p className="font-black text-brand-dark text-lg mt-2">
                    {item.price.toFixed(2)} DT
                  </p>
                  {(item.options?.length ?? 0) > 0 && (
                    <p className="text-xs text-gray-500 mt-1">
                      {item.options.length} groupe
                      {item.options.length > 1 ? 's' : ''} d’options
                    </p>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-3 pt-3 border-t">
                <button
                  onClick={() => {
                    setEditingItem(item);
                    setShowCreate(true);
                  }}
                  aria-label={`Modifier ${item.name}`}
                  className="min-h-10 min-w-10 rounded-lg p-2 text-brand-dark hover:bg-yellow-50"
                >
                  <Pencil size={18} />
                </button>
                <button
                  onClick={() => handleDelete(item._id, item.name)}
                  aria-label={`Supprimer ${item.name}`}
                  className="min-h-10 min-w-10 rounded-lg p-2 text-red-500 hover:bg-red-50"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <ItemModal
          categoryType={category.type}
          categoryName={category.name}
          item={editingItem ?? undefined}
          onClose={() => {
            setShowCreate(false);
            setEditingItem(null);
          }}
          onSuccess={() => {
            setShowCreate(false);
            setEditingItem(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function ItemModal({
  categoryType,
  categoryName,
  item,
  onClose,
  onSuccess,
}: {
  categoryType: string;
  categoryName: string;
  item?: CategoryItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState<ItemForm>(() => createForm(item));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function updateGroup(index: number, patch: Partial<CategoryOptionGroup>) {
    setForm((current) => ({
      ...current,
      options: current.options.map((group, groupIndex) =>
        groupIndex === index ? { ...group, ...patch } : group,
      ),
    }));
  }

  function updateChoice(
    groupIndex: number,
    choiceIndex: number,
    patch: Partial<CategoryOptionChoice>,
  ) {
    setForm((current) => ({
      ...current,
      options: current.options.map((group, currentGroupIndex) =>
        currentGroupIndex === groupIndex
          ? {
              ...group,
              choices: group.choices.map((choice, currentChoiceIndex) =>
                currentChoiceIndex === choiceIndex
                  ? { ...choice, ...patch }
                  : choice,
              ),
            }
          : group,
      ),
    }));
  }

  function validateOptions(): string | null {
    for (const group of form.options) {
      if (!group.name.trim()) return 'Le nom de chaque groupe est requis.';
      if (group.choices.length === 0) {
        return `Ajoutez au moins un choix au groupe « ${group.name} ».`;
      }
      if (
        !Number.isSafeInteger(group.minSelectable) ||
        !Number.isSafeInteger(group.maxSelectable) ||
        group.minSelectable < 0 ||
        group.maxSelectable < group.minSelectable ||
        group.maxSelectable > group.choices.length ||
        group.minSelectable >
          group.choices.filter((choice) => choice.isActive).length ||
        (group.required && group.minSelectable < 1) ||
        (!group.multiSelect && group.maxSelectable > 1)
      ) {
        return `Les limites du groupe « ${group.name} » sont incohérentes.`;
      }
      if (
        group.choices.some(
          (choice) =>
            !choice.name.trim() ||
            !Number.isFinite(choice.price) ||
            choice.price < 0,
        )
      ) {
        return `Chaque choix du groupe « ${group.name} » doit avoir un nom et un prix valide.`;
      }
    }
    return null;
  }

  async function handleSubmit() {
    if (!form.name.trim()) {
      setError('Nom requis');
      return;
    }
    if (!Number.isFinite(form.price) || form.price <= 0) {
      setError('Prix doit être supérieur à 0');
      return;
    }
    const optionError = validateOptions();
    if (optionError) {
      setError(optionError);
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || form.name.trim(),
        price: form.price,
        image: form.image,
        options: form.options,
      };
      if (item) {
        await updateCategoryItem(item._id, payload);
      } else {
        await addItemToCategory(categoryType, payload);
      }
      onSuccess();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erreur'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center overflow-auto bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="flex h-[100dvh] w-full flex-col bg-white sm:my-8 sm:h-auto sm:max-h-[95vh] sm:max-w-3xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b px-4 py-4 sm:px-6">
          <div>
            <h2 className="text-xl font-black">
              {item ? 'Modifier l’article' : 'Nouvel article'}
            </h2>
            <p className="text-xs text-gray-500 font-semibold">
              Dans : {categoryName}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4 sm:p-6">
          <ImageUpload
            value={form.image}
            onChange={(url) => setForm((current) => ({ ...current, image: url }))}
            label="Image de l’article"
            height="h-40"
          />

          <div>
            <label className="block text-sm font-bold mb-2">Nom *</label>
            <input
              placeholder="Ex: Brownies Moul D'or"
              value={form.name}
              onChange={(e) =>
                setForm((current) => ({ ...current, name: e.target.value }))
              }
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">
              Description (optionnel)
            </label>
            <input
              placeholder="Ex: Gâteau au chocolat"
              value={form.description}
              onChange={(e) =>
                setForm((current) => ({
                  ...current,
                  description: e.target.value,
                }))
              }
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">Prix (DT) *</label>
            <input
              type="number"
              min="0"
              step="0.1"
              placeholder="2.5"
              value={form.price || ''}
              onChange={(e) =>
                setForm((current) => ({
                  ...current,
                  price: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-full px-4 py-3 rounded-xl bg-gray-100 border-2 border-transparent focus:border-brand-yellow focus:bg-white outline-none font-bold"
            />
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-lg">Options et suppléments</h3>
                <p className="text-xs text-gray-500">
                  Configurez les choix et leurs limites par article.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    options: [...current.options, emptyGroup()],
                  }))
                }
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-black text-brand-yellow font-bold text-sm"
              >
                <Plus size={16} />
                Ajouter un groupe
              </button>
            </div>

            {form.options.length === 0 && (
              <div className="rounded-xl border-2 border-dashed border-gray-200 p-4 text-sm text-gray-500">
                Aucun groupe d’options. Ajoutez-en un pour proposer des suppléments.
              </div>
            )}

            {form.options.map((group, groupIndex) => (
              <div
                key={groupIndex}
                className="rounded-2xl border border-yellow-200 bg-yellow-50/50 p-4 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={group.name}
                    onChange={(e) =>
                      updateGroup(groupIndex, { name: e.target.value })
                    }
                    placeholder="Nom du groupe, ex. Suppléments"
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white border border-gray-200 focus:border-brand-yellow outline-none font-bold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        options: current.options.filter(
                          (_, index) => index !== groupIndex,
                        ),
                      }))
                    }
                    aria-label="Supprimer le groupe"
                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2 md:grid-cols-4">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={group.required}
                      onChange={(e) => {
                        const required = e.target.checked;
                        updateGroup(groupIndex, {
                          required,
                          minSelectable: required
                            ? Math.max(1, group.minSelectable)
                            : group.minSelectable === 1
                              ? 0
                              : group.minSelectable,
                        });
                      }}
                      className="accent-orange-500"
                    />
                    Obligatoire
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={group.multiSelect}
                      onChange={(e) =>
                        updateGroup(groupIndex, {
                          multiSelect: e.target.checked,
                          maxSelectable: e.target.checked
                            ? Math.max(1, group.maxSelectable)
                            : 1,
                        })
                      }
                      className="accent-orange-500"
                    />
                    Multi-choix
                  </label>
                  <label className="text-xs font-bold text-gray-600">
                    Minimum
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={group.minSelectable}
                      onChange={(e) =>
                        updateGroup(groupIndex, {
                          minSelectable: Math.max(
                            0,
                            Number.parseInt(e.target.value, 10) || 0,
                          ),
                        })
                      }
                      className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-gray-200"
                    />
                  </label>
                  <label className="text-xs font-bold text-gray-600">
                    Maximum
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={group.maxSelectable}
                      onChange={(e) =>
                        updateGroup(groupIndex, {
                          maxSelectable: Math.max(
                            0,
                            Number.parseInt(e.target.value, 10) || 0,
                          ),
                        })
                      }
                      className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-gray-200"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-black">Choix disponibles</p>
                    <button
                      type="button"
                      onClick={() =>
                        updateGroup(groupIndex, {
                          choices: [
                            ...group.choices,
                            { name: '', price: 0, isActive: true },
                          ],
                        })
                      }
                      className="text-sm font-bold text-brand-dark hover:text-orange-700"
                    >
                      + Ajouter un choix
                    </button>
                  </div>
                  {group.choices.map((choice, choiceIndex) => (
                    <div
                      key={choiceIndex}
                      className="grid grid-cols-1 sm:grid-cols-[1fr_120px_auto_auto] gap-2 items-center rounded-xl bg-white p-2 border border-gray-100"
                    >
                      <input
                        value={choice.name}
                        onChange={(e) =>
                          updateChoice(groupIndex, choiceIndex, {
                            name: e.target.value,
                          })
                        }
                        placeholder="Ex: Fromage Gruyère"
                        className="min-w-0 px-3 py-2 rounded-lg bg-gray-50 border border-gray-200 focus:border-brand-yellow outline-none"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={choice.price}
                        onChange={(e) =>
                          updateChoice(groupIndex, choiceIndex, {
                            price: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        aria-label={`Prix de ${choice.name || 'ce choix'} en DT`}
                        placeholder="Prix DT"
                        className="w-full px-3 py-2 rounded-lg bg-gray-50 border border-gray-200 focus:border-brand-yellow outline-none"
                      />
                      <label className="inline-flex items-center gap-2 text-xs font-bold whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={choice.isActive}
                          onChange={(e) =>
                            updateChoice(groupIndex, choiceIndex, {
                              isActive: e.target.checked,
                            })
                          }
                          className="accent-orange-500"
                        />
                        Actif
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateGroup(groupIndex, {
                            choices: group.choices.filter(
                              (_, index) => index !== choiceIndex,
                            ),
                          })
                        }
                        aria-label={`Supprimer ${choice.name || 'ce choix'}`}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>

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
            {saving ? '...' : item ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
      </div>
    </div>
  );
}
