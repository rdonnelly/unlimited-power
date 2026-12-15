import * as z from 'zod';

export const Aspects = [
  'Aggression',
  'Command',
  'Cunning',
  'Heroism',
  'Vigilance',
  'Villainy',
] as const;
export const AspectEnum = z.enum(Aspects);
export type Aspect = z.infer<typeof AspectEnum>;

export const AspectRank: Record<Aspect, number> = {
  Aggression: 1,
  Command: 2,
  Cunning: 3,
  Vigilance: 4,
  Heroism: 5,
  Villainy: 6,
} as const;

// IDs from /api/card-database/filters
export const AspectCodes: Record<Aspect, string> = {
  Aggression: '6a674a21d90b41f5a138ad2b',
  Command: '6a674a21d90b41f5a138ad21',
  Cunning: '6a674a21d90b41f5a138ad35',
  Heroism: '6a674a22d90b41f5a138ad3f',
  Vigilance: '6a674a21d90b41f5a138ad17',
  Villainy: '6a674a22d90b41f5a138ad49',
} as const;
