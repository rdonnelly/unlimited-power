import * as z from 'zod';

// Matched by name to `sets` in /api/card-database/filters (see filterIds.ts),
// so names must match the official card database exactly.

const VALUES = [
  'SOR', // Spark of Rebellion
  'SHD', // Shadows of the Galaxy
  'TWI', // Twilight of the Republic
  'JTL', // Jump to Lightspeed
  'LOF', // Legends of the Force
  'IBH', // Intro Battle: Hoth
  'SEC', // Secrets of Power
  'LAW', // A Lawless Time
  'ASH', // Ashes of the Empire
  'HMW', // Homeworlds
  'IC27', // Icons 2027 Edition

  'TS26', // 2026 Twin Suns

  'C24', // 2024 Convention Exclusive
  'P25', // 2025 Promo
  'C25', // 2025 Convention Exclusive
  'P26', // 2026 Promo
] as const;
export const ExpansionEnum = z.enum(VALUES);
export type Expansion = z.infer<typeof ExpansionEnum>;

export const ExpansionRank: Record<Expansion, number> = {
  SOR: 1,
  SHD: 2,
  TWI: 3,
  JTL: 4,
  LOF: 5,
  IBH: 6,
  SEC: 7,
  LAW: 8,
  ASH: 9,
  HMW: 10,
  IC27: 11,

  TS26: 12,

  C24: 13,
  P25: 14,
  C25: 15,
  P26: 16,
} as const;

export const ExpansionNames: Record<Expansion, string> = {
  SOR: 'Spark of Rebellion',
  SHD: 'Shadows of the Galaxy',
  TWI: 'Twilight of the Republic',
  JTL: 'Jump to Lightspeed',
  LOF: 'Legends of the Force',
  IBH: 'Intro Battle: Hoth',
  SEC: 'Secrets of Power',
  LAW: 'A Lawless Time',
  ASH: 'Ashes of the Empire',
  HMW: 'Homeworlds',
  IC27: 'Icons 2027 Edition',

  TS26: '2026 Twin Suns',

  C24: '2024 Convention Exclusive',
  P25: '2025 Promo',
  C25: '2025 Convention Exclusive',
  P26: '2026 Promo',
} as const;
