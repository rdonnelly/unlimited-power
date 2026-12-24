import type { QueryClient } from '@tanstack/react-query';
import qs from 'qs';

import { API_BASE_URL, type RawPrinting } from '@data/Card';
import { HttpError, QUERY_STALE_TIME } from '@data/queryHelpers';

// The server matches `filters[search]` as one case-insensitive literal
// substring of each card's `_search-en` text (title, subtitle and rules), so
// "padme", "obi wan", "xwing" and "grievous general" find nothing. Instead the
// server gets one literal "anchor" that does occur, and the full query is
// matched on the client, ignoring accents, case, punctuation, spacing and
// word order.

// Shorter query words must start a word ("tie" matches "TIE Fighter", not
// "parties"); longer ones may also match inside a word ("saber" in
// "Lightsaber"). A match spanning words must cover them whole ("tiefighter"),
// so "hera" matches neither "other allies" nor "her aspect".
const MIN_INFIX_LENGTH = 4;

const ENTITIES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
};

function htmlToText(html: string | null | undefined) {
  if (!html) return '';
  return (
    html
      // Aspect and cost icons carry their names as text.
      .replace(/<i\b[^>]*\blexical-icon\b[^>]*>[\s\S]*?<\/i>/g, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(#x?[\da-f]+|\w+);/gi, (entity, name: string) => {
        if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? ' ';
        const code =
          name[1]?.toLowerCase() === 'x'
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
      })
  );
}

// The same fields as the server's `_search-en`, which glues words together
// where the rules HTML has an icon, paragraph or tag between them ("her
// ‹heroism› aspect" becomes "heraspect").
export function cardSearchText(card: RawPrinting['card']) {
  return [
    card.title,
    card.subtitle ?? '',
    htmlToText(card.abilityText_html),
    htmlToText(card.auxiliaryText_html),
  ].join(' ');
}
// Hyphen/space placements are only tried for words up to this length.
const MAX_SPLIT_LENGTH = 16;
const MIN_CHUNK_LENGTH = 3;

function fold(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

function compact(text: string) {
  return fold(text).replace(/[^\p{L}\p{N}]/gu, '');
}

// The folded, compact words of a search, in order.
export function searchWords(search: string) {
  return search.split(/\s+/).map(compact).filter(Boolean);
}

type SearchText = { text: string; wordStarts: number[] };

function toSearchText(text: string): SearchText {
  let folded = '';
  const wordStarts: number[] = [];
  let boundary = true;
  for (const char of fold(text)) {
    if (/[\p{L}\p{N}]/u.test(char)) {
      if (boundary) wordStarts.push(folded.length);
      folded += char;
      boundary = false;
    } else {
      boundary = true;
    }
  }
  return { text: folded, wordStarts };
}

function matchesWord({ text, wordStarts }: SearchText, word: string) {
  const isStart = new Set(wordStarts);
  for (
    let index = text.indexOf(word);
    index !== -1;
    index = text.indexOf(word, index + 1)
  ) {
    const end = index + word.length;
    let crossesWord = false;
    for (let i = index + 1; i < end && !crossesWord; i++)
      crossesWord = isStart.has(i);
    // Across words, a match must cover whole words ("tiefighter").
    if (crossesWord) {
      if (isStart.has(index) && (end === text.length || isStart.has(end)))
        return true;
    } else if (isStart.has(index) || word.length >= MIN_INFIX_LENGTH) {
      return true;
    }
  }
  return false;
}

export function matchesSearch(text: string, words: string[]) {
  if (!words.length) return true;
  const target = toSearchText(text);
  return words.every((word) => matchesWord(target, word));
}

// Literal server queries for the longest search word, in rounds that are
// probed in parallel; within a round, earlier candidates are preferred.
export function searchAnchorRounds(search: string) {
  const tokens = search.split(/\s+/).filter((token) => compact(token));
  if (!tokens.length) return [];
  const token = tokens.reduce((longest, candidate) =>
    compact(candidate).length > compact(longest).length ? candidate : longest,
  );
  const word = compact(token);

  const splits: string[] = [];
  if (word.length <= MAX_SPLIT_LENGTH) {
    for (let index = 1; index < word.length; index++) {
      const [head, tail] = [word.slice(0, index), word.slice(index)];
      splits.push(`${head}-${tail}`, `${head} ${tail}`);
    }
  }
  // Fragments that avoid an accented letter typed without its accent.
  const chunks: string[] = [];
  const minChunk = Math.max(MIN_CHUNK_LENGTH, Math.ceil(word.length / 2));
  for (let length = word.length - 1; length >= minChunk; length--) {
    chunks.push(word.slice(0, length), word.slice(-length));
  }

  const seen = new Set<string>();
  return [[token.trim(), word], splits, chunks]
    .map((round) =>
      round.filter((candidate) => {
        const key = candidate.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
    )
    .filter((round) => round.length > 0);
}

async function countMatches(search: string, signal?: AbortSignal) {
  // A page past the end returns only the totals.
  const query = qs.stringify({
    locale: 'en',
    limit: 1,
    page: 1_000_000,
    filters: { search },
  });
  const response = await fetch(`${API_BASE_URL}/card-database/cards?${query}`, {
    signal,
  });
  if (!response.ok) throw new HttpError(response.status);
  const body = (await response.json()) as Record<
    string,
    { totalDocs?: number } | undefined
  >;
  return Object.values(body).reduce(
    (total, group) => total + (group?.totalDocs ?? 0),
    0,
  );
}

// The server query for a search, or null when no candidate matches anything.
export async function resolveSearchAnchor(
  search: string,
  signal?: AbortSignal,
) {
  for (const round of searchAnchorRounds(search)) {
    const counts = await Promise.all(
      round.map((candidate) => countMatches(candidate, signal)),
    );
    const anchor = round.find((_, index) => counts[index]! > 0);
    if (anchor) return anchor;
  }
  return null;
}

// Cached per search so every page of a list uses the same anchor.
export function loadSearchAnchor(client: QueryClient, search: string) {
  return client.fetchQuery({
    queryKey: ['search-anchor', search],
    queryFn: ({ signal }) => resolveSearchAnchor(search, signal),
    staleTime: QUERY_STALE_TIME,
  });
}
