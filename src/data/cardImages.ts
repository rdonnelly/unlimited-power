import type { Card, CardImage } from '@data/Card';

export function getCardImages(
  selected: Card | undefined,
  standard: Card | undefined,
  maxWidth: number,
) {
  const images = (['front', 'back'] as const)
    .map((side) => selected?.[side] ?? standard?.[side])
    .filter((image): image is CardImage => image != null);
  const ratio = Math.min(
    1,
    ...images.map((image) => Math.max(1, maxWidth) / image.width),
  );
  return images.map((image) => ({
    image,
    width: image.width * ratio,
    height: image.height * ratio,
  }));
}
