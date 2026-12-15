import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { CardsPage } from '@data/fetchCards';

// Tied sort keys can repeat a card across pages.
export function flattenCards(data?: InfiniteData<CardsPage>) {
  const seen = new Set<string>();
  return (data?.pages ?? []).flatMap((page) =>
    page.cards.filter((card) => {
      if (seen.has(card.id)) return false;
      seen.add(card.id);
      return true;
    }),
  );
}

export function getCachedCard(client: QueryClient, cardId: string) {
  const entries = client.getQueriesData<InfiniteData<CardsPage>>({
    queryKey: ['cards'],
  });
  for (const [, data] of entries) {
    const card = flattenCards(data).find((item) => item.id === cardId);
    if (card) return card;
  }
}
