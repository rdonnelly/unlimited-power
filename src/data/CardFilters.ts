import { AspectCodes, Aspects } from '@data/Aspect';
import type { Card } from '@data/Card';
import { ExpansionCodes, ExpansionNames } from '@data/Expansion';
import { RarityCodes } from '@data/Rarity';
import { TypeCodes } from '@data/Type';

export const aspectFilterOptions = [...Aspects, 'Neutral'] as const;
export const expansionFilterOptions = Object.keys(
  ExpansionCodes,
) as (keyof typeof ExpansionCodes)[];
export const rarityFilterOptions = Object.keys(
  RarityCodes,
) as (keyof typeof RarityCodes)[];
export const typeFilterOptions = Object.keys(
  TypeCodes,
) as (keyof typeof TypeCodes)[];

export type CardFilters = {
  search: string;
  aspects: (typeof aspectFilterOptions)[number][];
  expansions: (typeof expansionFilterOptions)[number][];
  rarities: (typeof rarityFilterOptions)[number][];
  types: (typeof typeFilterOptions)[number][];
};

export type FilterGroupKey = Exclude<keyof CardFilters, 'search'>;
export type FilterGroupValue<K extends FilterGroupKey> = CardFilters[K][number];

export type FilterGroup<K extends FilterGroupKey = FilterGroupKey> = {
  key: K;
  heading: string;
  options: readonly { value: FilterGroupValue<K>; label: string }[];
};

function group<K extends FilterGroupKey>(
  key: K,
  heading: string,
  values: readonly FilterGroupValue<K>[],
  label: (value: FilterGroupValue<K>) => string = String,
): FilterGroup<K> {
  return {
    key,
    heading,
    options: values.map((value) => ({ value, label: label(value) })),
  };
}

// Single source of truth for the filter groups, in display order.
export const FILTER_GROUPS: readonly FilterGroup[] = [
  group('aspects', 'Aspects', aspectFilterOptions),
  group(
    'expansions',
    'Sets',
    expansionFilterOptions,
    (value) => ExpansionNames[value],
  ),
  group('types', 'Type', typeFilterOptions),
  group('rarities', 'Rarity', rarityFilterOptions),
];

export const DEFAULT_FILTERS: CardFilters = {
  search: '',
  aspects: [...aspectFilterOptions],
  expansions: [...expansionFilterOptions],
  rarities: [...rarityFilterOptions],
  types: [...typeFilterOptions],
};

export function isGroupActive(filters: CardFilters, key: FilterGroupKey) {
  const selected: readonly string[] = filters[key];
  const options = FILTER_GROUPS.find((g) => g.key === key)?.options ?? [];
  return !options.every((option) => selected.includes(option.value));
}

export function countActiveFilters(filters: CardFilters) {
  return (
    +(filters.search !== '') +
    FILTER_GROUPS.filter((g) => isGroupActive(filters, g.key)).length
  );
}

export function normalizeCardFilters(filters: CardFilters): CardFilters {
  const normalized = { ...filters, search: filters.search.trim() };
  for (const { key, options } of FILTER_GROUPS) {
    const selected: readonly string[] = filters[key];
    // Canonical option order; unknown values are dropped.
    (normalized[key] as string[]) = options
      .map((option) => option.value)
      .filter((value) => selected.includes(value));
  }
  return normalized;
}

export function hasNoSelections(filters: CardFilters) {
  return [
    filters.aspects,
    filters.expansions,
    filters.rarities,
    filters.types,
  ].some((values) => values.length === 0);
}

export function matchesAspects(card: Card, aspects: CardFilters['aspects']) {
  return card.aspects.length === 0
    ? aspects.includes('Neutral')
    : card.aspects.every((aspect) => aspects.includes(aspect));
}

// The API returns each page as three separately paginated groups.
export const CARD_GROUPS = ['leaders', 'bases', 'other'] as const;
export type CardGroup = (typeof CARD_GROUPS)[number];

const GROUP_TYPES: Record<CardGroup, readonly CardFilters['types'][number][]> =
  {
    leaders: ['Leader'],
    bases: ['Base'],
    other: ['Event', 'Unit', 'Upgrade'],
  };

export function groupTypeIds(filters: CardFilters, group: CardGroup) {
  return GROUP_TYPES[group]
    .filter((type) => filters.types.includes(type))
    .map((type) => TypeCodes[type]);
}

// Original and reprint printings, but not variants (IDs from /filters).
const BASE_PRINTING_TYPES = [
  '6abba2785c798b153098e0d9',
  '6abba2795c798b153098e0db',
];

// Query parameters for one group of cards. Aspects are narrowed again on the
// client by `matchesAspects`, because the server cannot match Neutral.
export function buildCardQuery(filters: CardFilters, group: CardGroup) {
  const query: Record<string, string | string[]> = {
    printingType: BASE_PRINTING_TYPES,
    cardTypes: groupTypeIds(filters, group),
  };

  if (filters.search) query.search = filters.search;

  if (!filters.aspects.includes('Neutral')) {
    query.aspects = filters.aspects.flatMap((aspect) =>
      aspect === 'Neutral' ? [] : [AspectCodes[aspect]],
    );
  }
  if (filters.expansions.length < expansionFilterOptions.length) {
    query.sets = filters.expansions.map((value) => ExpansionCodes[value]);
  }
  if (filters.rarities.length < rarityFilterOptions.length) {
    query.rarity = filters.rarities.map((value) => RarityCodes[value]);
  }

  return { filters: query, filterMethods: { aspects: 'or' } };
}
