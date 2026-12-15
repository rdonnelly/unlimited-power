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

// IDs from /api/card-database/filters
export const RarityCodes = {
  Common: '6a674a32d90b41f5a138b177',
  Uncommon: '6a674a32d90b41f5a138b181',
  Rare: '6a674a32d90b41f5a138b18b',
  Legendary: '6a674a32d90b41f5a138b195',
  Special: '6a674a32d90b41f5a138b19f',
} as const satisfies Record<Rarity, string>;
