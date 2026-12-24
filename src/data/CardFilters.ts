import { Aspects } from '@data/Aspect';
import type { Card } from '@data/Card';
import { ExpansionEnum, ExpansionNames } from '@data/Expansion';
import type { FilterIds } from '@data/filterIds';
import { Rarities } from '@data/Rarity';
import type { Type } from '@data/Type';

export const aspectFilterOptions = [...Aspects, 'Neutral'] as const;
export const expansionFilterOptions = ExpansionEnum.options;
export const rarityFilterOptions = Rarities;
export const typeFilterOptions = [
  'Base',
  'Event',
  'Leader',
  'Unit',
  'Upgrade',
] as const satisfies readonly Type[];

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

export function groupTypes(filters: CardFilters, group: CardGroup) {
  return GROUP_TYPES[group].filter((type) => filters.types.includes(type));
}

function resolve<K extends string>(
  values: readonly K[],
  ids: Partial<Record<K, string>>,
) {
  return values.flatMap((value) => (ids[value] ? [ids[value]] : []));
}

// Query parameters for one group of cards, or null when the selection cannot
// match anything (every selected option lacks a server ID). Aspects are
// narrowed again on the client by `matchesAspects`, because the server cannot
// match Neutral. `searchAnchor` replaces the search text sent to the server
// (see cardSearch.ts).
export function buildCardQuery(
  filters: CardFilters,
  group: CardGroup,
  ids: FilterIds,
  searchAnchor = filters.search,
) {
  const cardTypes = resolve(groupTypes(filters, group), ids.types);
  if (!cardTypes.length) return null;
  const query: Record<string, string | string[]> = {
    printingType: ids.printingTypes,
    cardTypes,
  };

  if (searchAnchor) query.search = searchAnchor;

  const aspects = filters.aspects.filter((aspect) => aspect !== 'Neutral');
  const aspectIds = resolve(aspects, ids.aspects);
  // Leave aspects to the client if any are unresolved, rather than drop cards.
  if (
    !filters.aspects.includes('Neutral') &&
    aspectIds.length === aspects.length
  ) {
    query.aspects = aspectIds;
  }
  if (filters.expansions.length < expansionFilterOptions.length) {
    query.sets = resolve(filters.expansions, ids.expansions);
    if (!query.sets.length) return null;
  }
  if (filters.rarities.length < rarityFilterOptions.length) {
    query.rarity = resolve(filters.rarities, ids.rarities);
    if (!query.rarity.length) return null;
  }

  return { filters: query, filterMethods: { aspects: 'or' } };
}
