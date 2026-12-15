import * as z from 'zod';

export const Rarities = [
  'Common',
  'Uncommon',
  'Rare',
  'Legendary',
  'Special',
] as const;

export const RarityEnum = z.enum(Rarities);
export type Rarity = z.infer<typeof RarityEnum>;
