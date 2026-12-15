import { AspectRank } from '@data/Aspect';
import type { Card } from '@data/Card';

export function getSortedAspects(card: Card) {
  return [...card.aspects].sort((a, b) => AspectRank[a] - AspectRank[b]);
}
