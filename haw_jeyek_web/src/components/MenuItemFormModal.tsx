import axios from 'axios';
import { useState, type FormEvent } from 'react';
import {
  createMerchantMenuItem,
  updateMerchantMenuItem,
  type MerchantMenuItem,
  type MerchantMenuItemInput,
  type MerchantOptionGroup,
} from '../api/merchant.api';
import ImageUploader from './ImageUploader';

interface MenuItemFormModalProps {
  storeId: string;
  item: MerchantMenuItem | null;
  onClose: () => void;
  onSaved: (item: MerchantMenuItem) => void;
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

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return error.message || 'Impossible d’enregistrer l’article.';
  }

  if (error instanceof Error) return error.message;
  return 'Une erreur inattendue est survenue.';
}

function parsePrice(value: string): number | null {
  if (!value.trim()) return 0;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export default function MenuItemFormModal({
  storeId,
  item,
  onClose,
  onSaved,
}: MenuItemFormModalProps) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [price, setPrice] = useState(
    item ? String(item.price.toFixed(2)) : '',
  );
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
      current.map((group, groupIndex) =>
        groupIndex === index ? { ...group, ...patch } : group,
      ),
    );
  }

  function removeGroup(index: number) {
    setGroups((current) => current.filter((_, groupIndex) => groupIndex !== index));
  }

  function addChoice(groupIndex: number) {
    setGroups((current) =>
      current.map((group, index) =>
        index === groupIndex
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
      current.map((group, index) =>
        index === groupIndex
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
    );
  }

  function removeChoice(groupIndex: number, choiceIndex: number) {
    setGroups((current) =>
      current.map((group, index) =>
        index === groupIndex && group.choices.length > 1
          ? {
              ...group,
              choices: group.choices.filter(
                (_, currentChoiceIndex) => currentChoiceIndex !== choiceIndex,
              ),
            }
          : group,
      ),
    );
  }

  function buildOptions(): MerchantOptionGroup[] | null {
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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

    const payload: MerchantMenuItemInput = {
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
        ? await updateMerchantMenuItem(item._id, payload)
        : await createMerchantMenuItem(storeId, payload);
      onSaved(savedItem);
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-item-form-title"
        className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-white px-5 pb-6 pt-3 shadow-2xl sm:rounded-[28px] sm:p-7"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
        <header className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-yellow via-brand-orange to-brand-dark text-xl font-black text-ink-black">
              {item ? '✎' : '+'}
            </span>
            <div className="min-w-0">
              <h2 id="menu-item-form-title" className="text-lg font-black">
                {item ? 'Modifier le plat' : 'Nouveau plat'}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-text-tertiary">
                {item
                  ? 'Modifiez les informations'
                  : 'Remplissez les informations'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Fermer"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface text-lg font-bold text-ink-soft hover:bg-gray-200 disabled:opacity-50"
          >
            ×
          </button>
        </header>

        <form className="mt-5 space-y-3" onSubmit={handleSubmit}>
          <label className="block text-sm font-bold">
            Nom du plat
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1.5 w-full rounded-[14px] border-0 bg-surface px-[18px] py-4 font-normal outline-none focus:ring-2 focus:ring-brand-yellow"
              placeholder="Ex. Sandwich poulet"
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
              className="mt-1.5 w-full resize-y rounded-[14px] border-0 bg-surface px-[18px] py-4 font-normal outline-none focus:ring-2 focus:ring-brand-yellow"
              placeholder="Décrivez l’article"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold">
              Prix (DT)
              <input
                type="text"
                inputMode="decimal"
                required
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className="mt-1.5 w-full rounded-[14px] border-0 bg-surface px-[18px] py-4 font-normal outline-none focus:ring-2 focus:ring-brand-yellow"
                placeholder="0.00"
              />
            </label>
            <label className="block text-sm font-bold">
              Catégorie
              <input
                type="text"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1.5 w-full rounded-[14px] border-0 bg-surface px-[18px] py-4 font-normal outline-none focus:ring-2 focus:ring-brand-yellow"
                placeholder="Ex. Sandwichs"
              />
            </label>
          </div>

          <ImageUploader imageUrl={image} onUploadSuccess={setImage} />

          <div className="flex items-center justify-between gap-4 rounded-[14px] bg-surface p-3.5">
            <span>
              <span className="block text-sm font-extrabold">
                {isAvailable ? 'Disponible' : 'Rupture de stock'}
              </span>
              <span className="mt-1 block text-[11.5px] text-text-secondary">
                {isAvailable ? 'Visible par les clients' : 'Masqué du menu'}
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isAvailable}
              aria-label="Disponibilité de l’article"
              onClick={() => setIsAvailable((current) => !current)}
              className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${
                isAvailable ? 'bg-success' : 'bg-gray-300'
              }`}
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-[left] ${
                  isAvailable ? 'left-[25px]' : 'left-1'
                }`}
              />
            </button>
          </div>

          <section aria-labelledby="options-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-brand-yellow/20 text-brand-dark">
                  <span className="text-lg">☷</span>
                </span>
                <span>
                  <h3 id="options-title" className="text-[15px] font-black">
                    Options de personnalisation
                  </h3>
                  <p className="mt-0.5 text-[11.5px] font-semibold text-text-tertiary">
                    Taille, sauces, extras...
                  </p>
                </span>
              </div>
              <button
                type="button"
                onClick={addGroup}
                className="rounded-lg px-2 py-2 text-sm font-extrabold text-brand-dark hover:bg-brand-yellow/20"
              >
                + Ajouter
              </button>
            </div>

            {groups.length === 0 && (
              <div className="mt-3 rounded-[14px] border border-dashed border-gray-200 bg-bg p-5 text-center">
                <span className="text-3xl text-text-tertiary">☷</span>
                <p className="mt-2 text-xs leading-[1.4] text-text-secondary">
                  Aucune option.
                  <br />
                  Ex. « Taille » (Moyenne / Grande)
                </p>
              </div>
            )}

            <div className="mt-4 space-y-4">
              {groups.map((group, groupIndex) => (
                <fieldset
                  key={groupIndex}
                  className="min-w-0 rounded-[18px] border border-gray-200 bg-bg p-3.5"
                >
                  <legend className="sr-only">
                    Groupe d’options {groupIndex + 1}
                  </legend>
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-md bg-ink-black px-2 py-1 text-xs font-extrabold text-brand-yellow">
                      Groupe {groupIndex + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeGroup(groupIndex)}
                      className="rounded-lg px-2 py-1 text-sm font-bold text-danger hover:bg-red-50"
                    >
                      Supprimer le groupe
                    </button>
                  </div>

                  <label className="mt-3 block text-sm font-bold">
                    Nom du groupe
                    <input
                      type="text"
                      value={group.name}
                      onChange={(event) =>
                        updateGroup(groupIndex, { name: event.target.value })
                      }
                      className="mt-1.5 w-full rounded-[10px] border-0 bg-white px-3 py-3.5 font-normal outline-none focus:ring-2 focus:ring-brand-yellow"
                      placeholder="Ex. Suppléments"
                    />
                  </label>

                  <div className="mt-3 flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={group.required}
                        onChange={(event) =>
                          updateGroup(groupIndex, {
                            required: event.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-brand-dark"
                      />
                      Obligatoire
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={group.multiSelect}
                        onChange={(event) =>
                          updateGroup(groupIndex, {
                            multiSelect: event.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-brand-dark"
                      />
                      Multi-choix
                    </label>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <p className="text-sm font-extrabold">Choix</p>
                    <button
                      type="button"
                      onClick={() => addChoice(groupIndex)}
                      className="rounded-lg px-2 py-1 text-sm font-bold text-brand-dark hover:bg-brand-yellow/20"
                    >
                      + Ajouter un choix
                    </button>
                  </div>

                  <div className="mt-2 space-y-3">
                    {group.choices.map((choice, choiceIndex) => (
                      <div
                        key={choiceIndex}
                        className="grid gap-2 rounded-xl bg-white p-3 sm:grid-cols-[minmax(0,1fr)_120px_auto_auto] sm:items-end"
                      >
                        <label className="block text-xs font-bold text-text-secondary">
                          Nom du choix
                          <input
                            type="text"
                            value={choice.name}
                            onChange={(event) =>
                              updateChoice(groupIndex, choiceIndex, {
                                name: event.target.value,
                              })
                            }
                            className="mt-1 w-full rounded-[10px] border-0 bg-surface px-3 py-3 text-sm font-normal text-ink-black outline-none focus:ring-2 focus:ring-brand-yellow"
                            placeholder="Ex. Frites"
                          />
                        </label>
                        <label className="block text-xs font-bold text-text-secondary">
                          Prix (DT)
                          <input
                            type="text"
                            inputMode="decimal"
                            value={choice.price}
                            onChange={(event) =>
                              updateChoice(groupIndex, choiceIndex, {
                                price: event.target.value,
                              })
                            }
                            className="mt-1 w-full rounded-[10px] border-0 bg-surface px-3 py-3 text-sm font-normal text-ink-black outline-none focus:ring-2 focus:ring-brand-yellow"
                            placeholder="0.00"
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
                            className="h-4 w-4 accent-brand-dark"
                          />
                          Actif
                        </label>
                        <button
                          type="button"
                          onClick={() => removeChoice(groupIndex, choiceIndex)}
                          disabled={group.choices.length <= 1}
                          className="pb-2 text-left text-xs font-bold text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Retirer
                        </button>
                      </div>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </section>

          {error && (
            <p
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}

          <footer className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-[50px] rounded-[14px] border border-gray-200 px-5 text-sm font-bold hover:bg-surface disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-[50px] rounded-[14px] bg-gradient-to-r from-brand-yellow via-brand-orange to-brand-dark px-5 text-sm font-black text-ink-black shadow-sm hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
            >
              {saving
                ? 'Enregistrement...'
                : item
                  ? 'Enregistrer les modifications'
                  : 'Ajouter l’article'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
