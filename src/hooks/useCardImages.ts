import { useWindowDimensions } from 'react-native';

import type { CardDetailImageProps } from '@components/CardDetailImage';
import type { Card } from '@data/Card';
import { getCardImages } from '@data/cardImages';

export function useCardImages(
  selectedVariantCard?: Card,
  standardVariantCard?: Card,
): CardDetailImageProps[] {
  const { width: windowWidth } = useWindowDimensions();

  const imageWidth = Math.min(windowWidth - 64, 512);

  return getCardImages(selectedVariantCard, standardVariantCard, imageWidth);
}
