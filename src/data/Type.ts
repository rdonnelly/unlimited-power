import * as z from 'zod';

export const Types = [
  'Base',
  'Event',
  'Leader',
  'Leader Unit',
  'Token',
  'Unit',
  'Upgrade',
] as const;

export const TypeEnum = z.enum(Types);
export type Type = z.infer<typeof TypeEnum>;

// IDs from /api/card-database/filters, which has no Token or Leader Unit type.
export const TypeCodes = {
  Base: '6a674a2ad90b41f5a138afab',
  Event: '6a674a2ad90b41f5a138afb5',
  Leader: '6a674a2ad90b41f5a138af97',
  Unit: '6a674a2ad90b41f5a138afbf',
  Upgrade: '6a674a2ad90b41f5a138afc9',
} as const satisfies Partial<Record<Type, string>>;
