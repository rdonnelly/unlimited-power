import { useInfiniteQuery } from '@tanstack/react-query';

import { fetchCards, INITIAL_PAGE_PARAM } from '@data/fetchCards';
import { hasNoSelections } from '@data/CardFilters';
import { useCardsQueryKey } from '@data/hooks/useCardsQueryKey';
import { shouldRetryQuery } from '@data/queryHelpers';

export function useCards(enabled = true) {
  const queryKey = useCardsQueryKey();

  return useInfiniteQuery({
    queryKey,
    queryFn: ({ queryKey, pageParam, signal }) =>
      fetchCards(queryKey[1], pageParam, signal),
    initialPageParam: INITIAL_PAGE_PARAM,
    enabled,
    networkMode: hasNoSelections(queryKey[1]) ? 'always' : 'online',
    getNextPageParam: (lastPage) => lastPage.next,
    retry: shouldRetryQuery,
  });
}
