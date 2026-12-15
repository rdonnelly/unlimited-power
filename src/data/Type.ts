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
