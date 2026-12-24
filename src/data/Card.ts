import * as z from 'zod';

import { type Aspect, AspectEnum } from '@data/Aspect';
import { type Rarity, RarityEnum } from '@data/Rarity';
import { type Type, TypeEnum } from '@data/Type';

export const API_BASE_URL = 'https://back.starwarsunlimited.com/api';

// Printing IDs are 24-character hex (Mongo) IDs.
export const CardIdSchema = z.string().regex(/^[0-9a-f]{24}$/i);

type RawNamed = { name: string };

type RawImage = { url: string; width: number; height: number };

type RawOrientation = 'horizontal' | 'vertical';

// The parts of `card-database` printings that the app reads. `/cards` returns
// them in grouped pages and `/card-printing/:id` returns one.
export type RawPrinting = {
  id: string;
  cardNumber: number;
  url: string;
  card: {
    cardUID: string;
    title: string;
    subtitle: string | null;
    unique: boolean;
    cost: number | null;
    types: RawNamed[];
    arenas: RawNamed[];
    aspects: RawNamed[];
    printings?: {
      id: string;
      set: string | null;
      cardNumber: number;
      variantType: RawNamed | null;
    }[];
    cardNotes?: { docs: { noteText_html: string }[] };
    // Rules text, which the server's search matches (see cardSearch.ts).
    abilityText_html?: string | null;
    auxiliaryText_html?: string | null;
  };
  set: { code: string; name: string } | null;
  rarity: RawNamed | null;
  variantType: RawNamed | null;
  orientation?: RawOrientation | null;
  cardImage: RawImage | null;
  reverse?: {
    orientation?: RawOrientation | null;
    cardImage?: RawImage | null;
  } | null;
};

// `width`/`height` are the card's display dimensions. When `rotated` is set,
// the image file is stored sideways (90° counter-clockwise) and must be turned
// 90° clockwise to read correctly.
export type CardImage = {
  url: string;
  width: number;
  height: number;
  rotated: boolean;
};

export type CardVariant = { id: string; name: string };

// A printing of a card. The list returns one per card; details add the
// variants (other printings in the same set) and rulings.
export type Card = {
  id: string;
  uid: string;
  title: string;
  subtitle: string | null;
  unique: boolean;
  cost: number | null;
  type: Type | null;
  arenas: string[];
  aspects: Aspect[];
  rarity: Rarity | null;
  cardNumber: number;
  setCode: string | null;
  variantName: string;
  front: CardImage | null;
  back: CardImage | null;
  variants: CardVariant[];
  rulings: string[];
  url: string;
};

function toImage(
  image: RawImage | null | undefined,
  orientation: RawOrientation | null | undefined,
): CardImage | null {
  if (!image?.url || !(image.width > 0) || !(image.height > 0)) return null;
  // Many horizontal leaders and bases are uploaded as portrait files.
  const rotated = orientation === 'horizontal' && image.height > image.width;
  return {
    // Image file names contain spaces
    url: image.url.replaceAll(' ', '%20'),
    width: rotated ? image.height : image.width,
    height: rotated ? image.width : image.height,
    rotated,
  };
}

function parseNames<T>(schema: z.ZodType<T>, items: RawNamed[]) {
  return items.flatMap((item) => {
    const result = schema.safeParse(item.name);
    return result.success ? [result.data] : [];
  });
}

export function toCard(printing: RawPrinting): Card {
  const { card } = printing;
  return {
    id: printing.id,
    uid: card.cardUID,
    title: card.title,
    subtitle: card.subtitle || null,
    unique: card.unique,
    cost: card.cost ?? null,
    type: parseNames(TypeEnum, card.types)[0] ?? null,
    arenas: card.arenas.map((arena) => arena.name),
    aspects: parseNames(AspectEnum, card.aspects),
    rarity:
      parseNames(RarityEnum, printing.rarity ? [printing.rarity] : [])[0] ??
      null,
    cardNumber: printing.cardNumber,
    setCode: printing.set?.code ?? null,
    variantName: printing.variantType?.name || 'Standard',
    front: toImage(printing.cardImage, printing.orientation),
    back: toImage(printing.reverse?.cardImage, printing.reverse?.orientation),
    variants: (card.printings ?? [])
      .filter((other) => other.set === (printing.set?.name ?? null))
      .map((other) => ({
        id: other.id,
        name: other.variantType?.name || 'Standard',
      })),
    rulings: (card.cardNotes?.docs ?? []).map((note) => note.noteText_html),
    url: printing.url,
  };
}
