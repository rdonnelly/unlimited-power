import qs from 'qs';

import { API_BASE_URL, type Card, type RawPrinting, toCard } from '@data/Card';
import {
  buildCardQuery,
  CARD_GROUPS,
  type CardFilters,
  type CardGroup,
  groupTypes,
  hasNoSelections,
  matchesAspects,
} from '@data/CardFilters';
import {
  matchesSearch,
  resolveSearchAnchor,
  searchWords,
} from '@data/cardSearch';
import type { FilterIds } from '@data/filterIds';
import { HttpError } from '@data/queryHelpers';

export const PAGE_SIZE = 50;

// Each group (leaders, bases, everything else) is paged in turn.
export type CardsPageParam = { group: CardGroup; page: number };
export type CardsPage = { cards: Card[]; next?: CardsPageParam };

export const INITIAL_PAGE_PARAM: CardsPageParam = { group: 'leaders', page: 1 };

type RawGroupPage = {
  docs: RawPrinting[];
  page: number;
  totalPages: number;
  hasNextPage: boolean;
};

function firstPageAfter(
  filters: CardFilters,
  group: CardGroup,
): CardsPageParam | undefined {
  const next = CARD_GROUPS.slice(CARD_GROUPS.indexOf(group) + 1).find(
    (candidate) => groupTypes(filters, candidate).length > 0,
  );
  return next && { group: next, page: 1 };
}

export async function fetchCards(
  filters: CardFilters,
  pageParam: CardsPageParam,
  getIds: () => Promise<FilterIds>,
  signal?: AbortSignal,
  getSearchAnchor: (search: string) => Promise<string | null> = (search) =>
    resolveSearchAnchor(search, signal),
): Promise<CardsPage> {
  if (hasNoSelections(filters)) return { cards: [] };
  const words = searchWords(filters.search);
  const [ids, searchAnchor] = await Promise.all([
    getIds(),
    words.length ? getSearchAnchor(filters.search) : null,
  ]);
  if (words.length && !searchAnchor) return { cards: [] };

  let param: CardsPageParam | undefined = pageParam;
  while (param) {
    signal?.throwIfAborted();
    const { group, page } = param;
    const cardQuery = buildCardQuery(filters, group, ids, searchAnchor ?? '');
    if (!cardQuery) {
      param = firstPageAfter(filters, group);
      continue;
    }

    const query = qs.stringify({
      locale: 'en',
      sort: 'set._order',
      page,
      limit: PAGE_SIZE,
      ...cardQuery,
    });
    const response = await fetch(
      `${API_BASE_URL}/card-database/cards?${query}`,
      {
        signal,
      },
    );
    if (!response.ok) throw new HttpError(response.status);
    const body = (await response.json()) as Record<CardGroup, RawGroupPage>;
    signal?.throwIfAborted();
    const result = body[group];
    if (
      result.page !== page ||
      !Number.isInteger(result.totalPages) ||
      result.totalPages < 0
    ) {
      throw new Error('Invalid card pagination');
    }

    const cards = result.docs
      .filter((doc) =>
        matchesSearch(
          doc.card['_search-en'] ??
            `${doc.card.title} ${doc.card.subtitle ?? ''}`,
          words,
        ),
      )
      .map(toCard)
      .filter((card) => matchesAspects(card, filters.aspects));
    const next = result.hasNextPage
      ? { group, page: page + 1 }
      : firstPageAfter(filters, group);
    // An empty filtered page is not the end of the server's result set.
    if (cards.length || !next) return { cards, next };
    param = next;
  }
  return { cards: [] };
}
