import type { QueryClient } from '@tanstack/react-query';
import qs from 'qs';

import { API_BASE_URL } from '@data/Card';
import { HttpError, QUERY_STALE_TIME } from '@data/queryHelpers';

// The server matches `filters[search]` as one case-insensitive literal
// substring of each card's `_search-en` text (title, subtitle and rules), so
// "padme", "obi wan", "xwing" and "grievous general" find nothing. Instead the
// server gets one literal "anchor" that does occur, and the full query is
// matched on the client, ignoring accents, case, punctuation, spacing and
// word order.

// Shorter query words must start a word ("tie" matches "TIE Fighter", not
// "parties"); longer ones may match anywhere, like the server.
const MIN_INFIX_LENGTH = 4;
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

export function matchesSearch(text: string, words: string[]) {
  if (!words.length) return true;
  const target = toSearchText(text);
  return words.every((word) =>
    word.length >= MIN_INFIX_LENGTH
      ? target.text.includes(word)
      : target.wordStarts.some((start) => target.text.startsWith(word, start)),
  );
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
