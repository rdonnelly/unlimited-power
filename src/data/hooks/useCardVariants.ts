import { useCallback, useMemo, useState } from 'react';

import { getCardVariants } from '@data/cardVariants';
import type { Card } from '@data/Card';

export function useCardVariants(card: Card | undefined) {
  const [selection, setSelection] = useState<{
    cardId: string;
    key: string;
  } | null>(null);
  const variants = useMemo(() => getCardVariants(card), [card]);
  const requestedKey =
    selection && selection.cardId === card?.id ? selection.key : undefined;
  const variantKey =
    (requestedKey && variants[requestedKey] ? requestedKey : undefined) ??
    (card && variants[card.variantName] ? card.variantName : undefined) ??
    Object.keys(variants)[0] ??
    'Standard';

  const cardId = card?.id;
  const handleVariantSelection = useCallback(
    (values: string[]) => {
      const key = values.at(0);
      if (key && cardId) setSelection({ cardId, key });
    },
    [cardId],
  );

  return { variants, variantKey, handleVariantSelection };
}
