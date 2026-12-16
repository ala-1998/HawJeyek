import { useState, type FormEvent } from 'react';
import {
  createAdminStoreMenuItem,
  updateAdminStoreMenuItem,
} from '../api/admin.api';
import type { MenuItem, MenuItemInput, MenuOptionGroup } from '../api/types';
import { getErrorMessage } from '../api/errorMessage';
import ImageUpload from './ImageUpload';

interface Props {
  storeId: string;
  item: MenuItem | null;
  onClose: () => void;
  onSaved: (item: MenuItem) => void;
}

interface ChoiceDraft {
  name: string;
  price: string;
  isActive: boolean;
}

interface GroupDraft {
  name: string;
  required: boolean;
  multiSelect: boolean;
  choices: ChoiceDraft[];
}

function parsePrice(value: string): number | null {
  const parsed = Number(value.replace(',', '.'));
  return value.trim() && Number.isFinite(parsed) && parsed >= 0
    ? parsed
    : null;
}

export default function AdminMenuItemFormModal({
  storeId,
  item,
  onClose,
  onSaved,
}: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [category, setCategory] = useState(item?.category ?? 'general');
  const [image, setImage] = useState(item?.image ?? '');
  const [isAvailable, setIsAvailable] = useState(item?.isAvailable ?? true);
  const [groups, setGroups] = useState<GroupDraft[]>(() =>
    (item?.options ?? []).map((group) => ({
      name: group.name,
      required: group.required,
      multiSelect: group.multiSelect,
      choices: group.choices.map((choice) => ({
        name: choice.name,
        price: String(choice.price),
        isActive: choice.isActive,
      })),
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function addGroup() {
    setGroups((current) => [
      ...current,
      {
        name: '',
        required: false,
        multiSelect: false,
        choices: [{ name: '', price: '0', isActive: true }],
      },
    ]);
  }

  function updateGroup(index: number, patch: Partial<GroupDraft>) {
    setGroups((current) =>
      current.map((group, i) => (i === index ? { ...group, ...patch } : group)),
    );
  }

  function addChoice(groupIndex: number) {
    setGroups((current) =>
      current.map((group, i) =>
        i === groupIndex
          ? {
              ...group,
              choices: [
                ...group.choices,
                { name: '', price: '0', isActive: true },
              ],
            }
          : group,
      ),
    );
  }

  function updateChoice(
    groupIndex: number,
    choiceIndex: number,
    patch: Partial<ChoiceDraft>,
  ) {
    setGroups((current) =>
      current.map((group, i) =>
        i === groupIndex
          ? {
              ...group,
              choices: group.choices.map((choice, j) =>
                j === choiceIndex ? { ...choice, ...patch } : choice,
              ),
            }
          : group,
      ),
    );
  }

  function buildOptions(): MenuOptionGroup[] | null {
    const seenChoiceNames = new Set<string>();

    for (const [groupIndex, group] of groups.entries()) {
      if (!group.name.trim()) {
        setError(`Le nom du groupe d’options ${groupIndex + 1} est requis.`);
        return null;
      }
      if (group.choices.length === 0) {
        setError(`Ajoutez au moins un choix au groupe « ${group.name} ».`);
        return null;
      }
      for (const choice of group.choices) {
        const choiceName = choice.name.trim();
        if (!choiceName) {
          setError(`Chaque choix du groupe « ${group.name} » doit avoir un nom.`);
          return null;
        }
        if (seenChoiceNames.has(choiceName)) {
          setError(`Le choix « ${choiceName} » est dupliqué dans cet article.`);
          return null;
        }
        seenChoiceNames.add(choiceName);
        if (parsePrice(choice.price) === null) {
          setError(`Prix invalide pour le choix « ${choiceName} ».`);
          return null;
        }
      }
      if (group.required && !group.choices.some((choice) => choice.isActive)) {
        setError(`Le groupe obligatoire « ${group.name} » doit avoir un choix actif.`);
        return null;
      }
    }

    return groups.map((group) => ({
      name: group.name.trim(),
      required: group.required,
      multiSelect: group.multiSelect,
      minSelectable: group.required ? 1 : 0,
      maxSelectable: group.multiSelect ? group.choices.length : 1,
      choices: group.choices.map((choice) => ({
        name: choice.name.trim(),
        price: parsePrice(choice.price) ?? 0,
        isActive: choice.isActive,
      })),
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Le nom doit contenir au moins 2 caractères.');
      return;
    }
    if (description.trim().length < 3) {
      setError('La description doit contenir au moins 3 caractères.');
      return;
    }
    const parsedPrice = parsePrice(price);
    if (parsedPrice === null) {
      setError('Saisissez un prix valide, positif ou nul.');
      return;
    }
    const options = buildOptions();
    if (!options) return;

    const payload: MenuItemInput = {
      name: name.trim(),
      description: description.trim(),
      price: parsedPrice,
      image: image.trim(),
      category: category.trim() || 'general',
      isAvailable,
      options,
    };

    setSaving(true);
    try {
      const savedItem = item
        ? await updateAdminStoreMenuItem(storeId, item._id, payload)
        : await createAdminStoreMenuItem(storeId, payload);
      onSaved(savedItem);
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError, 'Impossible d’enregistrer le plat.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 p-0 sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-menu-item-title"
        className="h-[100dvh] w-full overflow-y-auto rounded-none bg-white p-4 shadow-2xl sm:h-auto sm:max-h-[94vh] sm:max-w-2xl sm:rounded-2xl sm:p-7"
      >
        <header className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 id="admin-menu-item-title" className="text-xl font-black">
              {item ? 'Modifier le plat' : 'Ajouter un plat'}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Les modifications sont appliquées au menu du restaurant sélectionné.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Fermer"
            className="rounded-lg px-3 py-2 text-xl font-bold hover:bg-gray-100"
          >
            ×
          </button>
        </header>

        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <label className="block text-sm font-bold">
            Nom du plat
            <input
              required
              minLength={2}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-200 px-4 py-3 text-base font-medium outline-none focus:border-brand-yellow"
            />
          </label>

          <label className="block text-sm font-bold">
            Description
            <textarea
              required
              minLength={3}
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="mt-1.5 min-h-11 w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-base font-medium outline-none focus:border-brand-yellow"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold">
              Prix (DT)
              <input
                required
                inputMode="decimal"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-200 px-4 py-3 text-base font-medium outline-none focus:border-brand-yellow"
              />
            </label>
            <label className="block text-sm font-bold">
              Catégorie
              <input
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-200 px-4 py-3 text-base font-medium outline-none focus:border-brand-yellow"
              />
            </label>
          </div>

          <label className="block text-sm font-bold">
            Image (URL)
            <input
              type="url"
              value={image}
              onChange={(event) => setImage(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-200 px-4 py-3 text-base font-medium outline-none focus:border-brand-yellow"
              placeholder="https://..."
            />
          </label>
          <ImageUpload
            value={image}
            onChange={setImage}
            label="Ou téléverser une image"
            height="h-32"
          />

          <label className="flex items-center justify-between rounded-xl bg-gray-50 p-4 text-sm font-bold">
            {isAvailable ? 'Disponible dans le menu' : 'Indisponible'}
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(event) => setIsAvailable(event.target.checked)}
              className="h-5 w-5 accent-brand-dark"
            />
          </label>

          <section aria-labelledby="menu-options-title">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 id="menu-options-title" className="font-black">
                  Options et suppléments
                </h3>
                <p className="text-xs text-gray-500">
                  Tailles, sauces, ingrédients et suppléments tarifés.
                </p>
              </div>
              <button
                type="button"
                onClick={addGroup}
                className="rounded-lg bg-brand-yellow/20 px-3 py-2 text-sm font-bold"
              >
                + Ajouter un groupe
              </button>
            </div>

            {groups.length === 0 && (
              <p className="rounded-xl border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500">
                Aucun groupe d’options.
              </p>
            )}

            <div className="space-y-4">
              {groups.map((group, groupIndex) => (
                <fieldset
                  key={groupIndex}
                  className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4"
                >
                  <legend className="sr-only">Groupe {groupIndex + 1}</legend>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-black">Groupe {groupIndex + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setGroups((current) =>
                          current.filter((_, index) => index !== groupIndex),
                        )
                      }
                      className="text-xs font-bold text-red-600"
                    >
                      Supprimer le groupe
                    </button>
                  </div>
                  <label className="block text-sm font-bold">
                    Nom du groupe
                    <input
                      value={group.name}
                      onChange={(event) =>
                        updateGroup(groupIndex, { name: event.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 font-normal"
                      placeholder="Ex. Suppléments"
                    />
                  </label>
                  <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={group.required}
                        onChange={(event) =>
                          updateGroup(groupIndex, { required: event.target.checked })
                        }
                      />
                      Obligatoire
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={group.multiSelect}
                        onChange={(event) =>
                          updateGroup(groupIndex, { multiSelect: event.target.checked })
                        }
                      />
                      Multi-choix
                    </label>
                    <span className="text-xs text-gray-500">
                      Sélections : {group.required ? 1 : 0} à{' '}
                      {group.multiSelect ? group.choices.length : 1}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {group.choices.map((choice, choiceIndex) => (
                      <div
                        key={choiceIndex}
                        className="grid gap-2 rounded-lg bg-white p-3 sm:grid-cols-[minmax(0,1fr)_120px_auto_auto] sm:items-end"
                      >
                        <label className="text-xs font-bold">
                          Choix / supplément
                          <input
                            value={choice.name}
                            onChange={(event) =>
                              updateChoice(groupIndex, choiceIndex, {
                                name: event.target.value,
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-normal"
                            placeholder="Ex. Fromage"
                          />
                        </label>
                        <label className="text-xs font-bold">
                          Prix (DT)
                          <input
                            inputMode="decimal"
                            value={choice.price}
                            onChange={(event) =>
                              updateChoice(groupIndex, choiceIndex, {
                                price: event.target.value,
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-normal"
                          />
                        </label>
                        <label className="flex items-center gap-2 pb-2 text-xs font-bold">
                          <input
                            type="checkbox"
                            checked={choice.isActive}
                            onChange={(event) =>
                              updateChoice(groupIndex, choiceIndex, {
                                isActive: event.target.checked,
                              })
                            }
                          />
                          Actif
                        </label>
                        <button
                          type="button"
                          disabled={group.choices.length <= 1}
                          onClick={() =>
                            setGroups((current) =>
                              current.map((entry, index) =>
                                index === groupIndex
                                  ? {
                                      ...entry,
                                      choices: entry.choices.filter(
                                        (_, choicePosition) =>
                                          choicePosition !== choiceIndex,
                                      ),
                                    }
                                  : entry,
                              ),
                            )
                          }
                          className="pb-2 text-xs font-bold text-red-600 disabled:opacity-40"
                        >
                          Retirer
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => addChoice(groupIndex)}
                    className="text-sm font-bold text-brand-dark"
                  >
                    + Ajouter un choix
                  </button>
                </fieldset>
              ))}
            </div>
          </section>

          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">
              {error}
            </p>
          )}
          <footer className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-11 rounded-lg border border-gray-200 px-5 font-bold"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-lg bg-ink-black px-5 font-bold text-brand-yellow disabled:opacity-50"
            >
              {saving ? 'Enregistrement…' : item ? 'Enregistrer' : 'Ajouter au menu'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
