import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  API_BASE_URL,
  type Card,
  CardIdSchema,
  type RawPrinting,
  toCard,
} from '@data/Card';
import { getCachedCard } from '@data/getCachedCard';
import { HttpError } from '@data/queryHelpers';

const fetchCardDetails = async (id: string, signal?: AbortSignal) => {
  const response = await fetch(
    `${API_BASE_URL}/card-database/card-printing/${id}?locale=en`,
    { signal },
  );

  if (!response.ok) {
    throw new HttpError(response.status);
  }

  return toCard((await response.json()) as RawPrinting);
};

export function useCardDetails(cardId?: string) {
  const queryClient = useQueryClient();
  const cachedCard = cardId ? getCachedCard(queryClient, cardId) : undefined;
  const query = useQuery<Card>({
    queryKey: ['card', cardId],
    queryFn: ({ signal }) => fetchCardDetails(cardId!, signal),
    enabled: CardIdSchema.safeParse(cardId).success,
    placeholderData: cachedCard,
  });
  return { ...query, data: query.data ?? cachedCard };
}
