import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';

import { fetchCards, INITIAL_PAGE_PARAM } from '@data/fetchCards';
import { hasNoSelections } from '@data/CardFilters';
import { loadSearchAnchor } from '@data/cardSearch';
import { loadFilterIds } from '@data/filterIds';
import { useCardsQueryKey } from '@data/hooks/useCardsQueryKey';
import { shouldRetryQuery } from '@data/queryHelpers';

export function useCards(enabled = true) {
  const queryKey = useCardsQueryKey();
  const queryClient = useQueryClient();

  return useInfiniteQuery({
    queryKey,
    // Filter IDs load (once) inside the card request, so their failures use
    // the list's retry, offline, and error handling.
    queryFn: ({ queryKey, pageParam, signal }) =>
      fetchCards(
        queryKey[1],
        pageParam,
        () => loadFilterIds(queryClient),
        signal,
        (search) => loadSearchAnchor(queryClient, search),
      ),
    initialPageParam: INITIAL_PAGE_PARAM,
    enabled,
    networkMode: hasNoSelections(queryKey[1]) ? 'always' : 'online',
    getNextPageParam: (lastPage) => lastPage.next,
    retry: shouldRetryQuery,
  });
}
