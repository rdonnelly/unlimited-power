import * as z from 'zod';

// https://back.starwarsunlimited.com/api/card-database/filters (see `sets`)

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

// IDs from /api/card-database/filters
export const ExpansionCodes: Record<Expansion, string> = {
  SOR: '6a502106bc64e6faa2bfd677',
  SHD: '6a557707bc64e6faa2c007f6',
  TWI: '6a56998bbc64e6faa2c01669',
  JTL: '6a1f068a909b3783dbb5c1d0',
  LOF: '6a674a2cd90b41f5a138b06b',
  IBH: '6a674a2cd90b41f5a138b089',
  SEC: '6a674a2dd90b41f5a138b093',
  LAW: '6a674a2dd90b41f5a138b0bb',
  ASH: '6abb8addd7686c731a4b4b17',
  HMW: '6abb8aded7686c731a4b4b37',
  IC27: '6ac5441c9f3ec0ea66b6a6ee',

  TS26: '6a674a2ed90b41f5a138b0cf',

  C24: '6a674a2cd90b41f5a138b015',
  P25: '6a674a2cd90b41f5a138b04d',
  C25: '6a674a2cd90b41f5a138b07f',
  P26: '6a674a2dd90b41f5a138b0a7',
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
