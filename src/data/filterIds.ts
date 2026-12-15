import type { QueryClient } from '@tanstack/react-query';

import { type Aspect, Aspects } from '@data/Aspect';
import { API_BASE_URL } from '@data/Card';
import { type Expansion, ExpansionEnum, ExpansionNames } from '@data/Expansion';
import { QUERY_STALE_TIME, HttpError } from '@data/queryHelpers';
import { type Rarity, Rarities } from '@data/Rarity';
import { type Type, Types } from '@data/Type';

// Printing types the list shows: originals and reprints, not variants.
const PRINTING_TYPES = ['standard', 'reprint'] as const;

// Server IDs for the app's filter options. An option whose label is missing
// from the API response has no entry.
export type FilterIds = {
  aspects: Partial<Record<Aspect, string>>;
  expansions: Partial<Record<Expansion, string>>;
  rarities: Partial<Record<Rarity, string>>;
  types: Partial<Record<Type, string>>;
  printingTypes: string[];
};

type RawOption = { id?: string; label?: string; value?: string };
type RawFilters = Partial<
  Record<
    'aspects' | 'sets' | 'rarity' | 'cardTypes' | 'printingType',
    RawOption[]
  >
>;

function idsByLabel<K extends string>(
  options: RawOption[] | undefined,
  keys: readonly K[],
  label: (key: K) => string = (key) => key,
) {
  const ids: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const id = options?.find((option) => option.label === label(key))?.id;
    if (id) ids[key] = id;
    else console.warn(`No card-database filter ID for "${label(key)}"`);
  }
  return ids;
}

export function parseFilterIds(body: RawFilters): FilterIds {
  return {
    aspects: idsByLabel(body.aspects, Aspects),
    expansions: idsByLabel(
      body.sets,
      ExpansionEnum.options,
      (code) => ExpansionNames[code],
    ),
    rarities: idsByLabel(body.rarity, Rarities),
    types: idsByLabel(
      body.cardTypes,
      Types.filter((type) => type !== 'Leader Unit' && type !== 'Token'),
    ),
    printingTypes: PRINTING_TYPES.flatMap((value) => {
      const id = body.printingType?.find(
        (option) => option.value === value,
      )?.id;
      return id ? [id] : [];
    }),
  };
}

export async function fetchFilterIds(signal?: AbortSignal) {
  const response = await fetch(
    `${API_BASE_URL}/card-database/filters?locale=en`,
    { signal },
  );
  if (!response.ok) throw new HttpError(response.status);
  return parseFilterIds((await response.json()) as RawFilters);
}

// Cached alongside card data; failures surface through the calling query.
export function loadFilterIds(client: QueryClient) {
  return client.fetchQuery({
    queryKey: ['filter-ids'],
    queryFn: ({ signal }) => fetchFilterIds(signal),
    staleTime: QUERY_STALE_TIME,
  });
}
