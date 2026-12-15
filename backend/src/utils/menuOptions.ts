import type { IOptionChoice, IOptionGroup } from '../models/MenuItem';

type InputRecord = Record<string, unknown>;

export class MenuOptionsValidationError extends Error {}

function isRecord(value: unknown): value is InputRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readLimit(
  value: unknown,
  fallback: number,
  label: string,
): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new MenuOptionsValidationError(`${label} invalide.`);
  }
  return value;
}

export function normalizeMenuOptions(
  value: unknown,
  fallback: IOptionGroup[] = [],
): IOptionGroup[] {
  if (value === undefined) return fallback;
  if (!Array.isArray(value)) {
    throw new MenuOptionsValidationError('Les options doivent être une liste.');
  }

  const allChoiceNames = new Set<string>();

  return value.map((rawGroup, groupIndex) => {
    if (!isRecord(rawGroup)) {
      throw new MenuOptionsValidationError('Un groupe d’options est invalide.');
    }

    const previousGroup = fallback.find(
      (group) => group.name === rawGroup.name,
    ) ?? fallback[groupIndex];
    const name =
      typeof rawGroup.name === 'string' ? rawGroup.name.trim() : '';
    if (!name) {
      throw new MenuOptionsValidationError('Le nom de chaque groupe est requis.');
    }

    if (
      (rawGroup.required !== undefined &&
        typeof rawGroup.required !== 'boolean') ||
      (rawGroup.multiSelect !== undefined &&
        typeof rawGroup.multiSelect !== 'boolean')
    ) {
      throw new MenuOptionsValidationError(
        `Les paramètres du groupe « ${name} » sont invalides.`,
      );
    }

    const required =
      typeof rawGroup.required === 'boolean'
        ? rawGroup.required
        : previousGroup?.required ?? false;
    const multiSelect =
      typeof rawGroup.multiSelect === 'boolean'
        ? rawGroup.multiSelect
        : previousGroup?.multiSelect ?? false;

    const rawChoices = rawGroup.choices;
    if (!Array.isArray(rawChoices) || rawChoices.length === 0) {
      throw new MenuOptionsValidationError(
        `Le groupe « ${name} » doit contenir au moins un choix.`,
      );
    }

    const choices: IOptionChoice[] = rawChoices.map((rawChoice) => {
      if (!isRecord(rawChoice)) {
        throw new MenuOptionsValidationError('Un choix d’option est invalide.');
      }

      const choiceName =
        typeof rawChoice.name === 'string' ? rawChoice.name.trim() : '';
      const price =
        typeof rawChoice.price === 'number'
          ? rawChoice.price
          : typeof rawChoice.price === 'string' && rawChoice.price.trim()
            ? Number(rawChoice.price)
            : Number.NaN;
      if (!choiceName || !Number.isFinite(price) || price < 0) {
        throw new MenuOptionsValidationError(
          'Chaque choix doit avoir un nom et un prix positif ou nul.',
        );
      }
      if (allChoiceNames.has(choiceName)) {
        throw new MenuOptionsValidationError(
          `Le nom de choix « ${choiceName} » doit être unique dans l’article.`,
        );
      }
      allChoiceNames.add(choiceName);

      const previousChoice = previousGroup?.choices.find(
        (choice) => choice.name === choiceName,
      );
      const isActive =
        typeof rawChoice.isActive === 'boolean'
          ? rawChoice.isActive
          : previousChoice?.isActive ?? true;
      if (
        rawChoice.isActive !== undefined &&
        typeof rawChoice.isActive !== 'boolean'
      ) {
        throw new MenuOptionsValidationError(
          `L’état du choix « ${choiceName} » est invalide.`,
        );
      }

      return {
        name: choiceName,
        price: Math.round(price * 100) / 100,
        isActive,
      };
    });

    const defaultMin = required ? 1 : 0;
    const defaultMax = multiSelect ? choices.length : 1;
    const minSelectable = readLimit(
      rawGroup.minSelectable,
      previousGroup?.minSelectable ?? defaultMin,
      `Minimum du groupe « ${name} »`,
    );
    const maxSelectable = readLimit(
      rawGroup.maxSelectable,
      previousGroup?.maxSelectable ?? defaultMax,
      `Maximum du groupe « ${name} »`,
    );
    const activeChoicesCount = choices.filter(
      (choice) => choice.isActive,
    ).length;

    if (
      minSelectable > maxSelectable ||
      maxSelectable > choices.length ||
      minSelectable > activeChoicesCount ||
      (required && minSelectable < 1) ||
      (!multiSelect && maxSelectable > 1)
    ) {
      throw new MenuOptionsValidationError(
        `Les limites du groupe « ${name} » sont incohérentes.`,
      );
    }

    return {
      name,
      required,
      multiSelect,
      minSelectable,
      maxSelectable,
      choices,
    };
  });
}
