import type { Card } from '@data/Card';
import { type Variant, VariantRank } from '@data/Variant';

const rank = (name: string) =>
  name === 'Standard' ? 0 : (VariantRank[name as Variant] ?? 9999);

// Variant name -> printing ID, for the printings in the card's own set.
export function getCardVariants(card?: Card) {
  const variants: Record<string, string> = {};
  if (!card) return variants;
  [...card.variants, { id: card.id, name: card.variantName }]
    .sort((a, b) => rank(a.name) - rank(b.name))
    .forEach(({ id, name }) => {
      if (!name.includes('Foil') && !variants[name]) variants[name] = id;
    });
  return variants;
}
