const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: wait } = require('node:timers/promises');
const qs = require('qs');
const { QueryClient } = require('@tanstack/react-query');
const {
  normalizeCardFilters,
  hasNoSelections,
  matchesAspects,
  buildCardQuery,
  countActiveFilters,
  DEFAULT_FILTERS,
  FILTER_GROUPS,
  aspectFilterOptions,
  expansionFilterOptions,
  rarityFilterOptions,
  typeFilterOptions,
} = require('@data/CardFilters');
const { Aspects } = require('@data/Aspect');
const { ExpansionNames } = require('@data/Expansion');
const { Rarities } = require('@data/Rarity');
const { parseFilterIds } = require('@data/filterIds');
const { useFilterStore } = require('@data/stores/useFilterStore');
const resetAllFilters = () => useFilterStore.getState().reset();
const { createSearchController } = require('@data/searchController');
const { fetchCards, INITIAL_PAGE_PARAM } = require('@data/fetchCards');
const {
  cardSearchText,
  matchesSearch,
  resolveSearchAnchor,
  searchWords,
} = require('@data/cardSearch');
const {
  HttpError,
  shouldRetryQuery,
  QUERY_STALE_TIME,
  QUERY_CACHE_TIME,
} = require('@data/queryHelpers');
const { getCardImages } = require('@data/cardImages');
const { toCard } = require('@data/Card');
const { getCardVariants } = require('@data/cardVariants');
const { flattenCards, getCachedCard } = require('@data/getCachedCard');
const { parseAppIntent } = require('@data/appIntentParams');

const all = () => ({
  search: '',
  aspects: [...aspectFilterOptions],
  expansions: [...expansionFilterOptions],
  rarities: [...rarityFilterOptions],
  types: [...typeFilterOptions],
});
const id = (number) => String(number).padStart(24, '0');
const card = (number, aspects = []) => ({
  id: id(number),
  title: `Card ${number}`,
  aspects,
});
const rawCard = (number, aspects = []) => ({
  id: id(number),
  cardNumber: number,
  url: `/card/${id(number)}`,
  card: {
    cardUID: String(number),
    title: `Card ${number}`,
    subtitle: null,
    unique: false,
    cost: null,
    types: [{ name: 'Unit' }],
    arenas: [],
    aspects: aspects.map((name) => ({ name })),
  },
  set: null,
  rarity: null,
  variantType: null,
  cardImage: null,
});
const group = (page, totalPages, docs = []) => ({
  docs,
  page,
  totalPages,
  hasNextPage: page < totalPages,
});
const body = (groups = {}) => ({
  leaders: group(1, 0),
  bases: group(1, 0),
  other: group(1, 0),
  ...groups,
});
// A /card-database/filters response, as returned by the API.
const option = (label) => ({ id: `id:${label}`, label, value: label });
const filtersBody = () => ({
  aspects: Aspects.map(option),
  sets: expansionFilterOptions.map((code) => option(ExpansionNames[code])),
  rarity: Rarities.map(option),
  cardTypes: typeFilterOptions.map(option),
  printingType: [
    { labelKey: 'default', value: 'default' },
    { id: 'id:standard', label: 'Original', value: 'standard' },
    { id: 'id:reprint', label: 'Reprint', value: 'reprint' },
    { id: 'id:variant', label: 'Variant', value: 'variant' },
  ],
});
const ids = parseFilterIds(filtersBody());
const getIds = async () => ids;
const requestedGroup = (url) => {
  const request = qs.parse(new URL(url).search.slice(1));
  const [type] = request.filters.cardTypes;
  const name =
    type === 'id:Leader' ? 'leaders' : type === 'id:Base' ? 'bases' : 'other';
  return { request, name, page: Number(request.page) };
};

test('filter identity is canonical, isolated, and includes Neutral', () => {
  const filters = all();
  const normalized = normalizeCardFilters(filters);
  assert.deepEqual(
    normalizeCardFilters({
      ...all(),
      aspects: [...all().aspects].reverse(),
      search: '  Luke  ',
    }),
    { ...normalized, search: 'Luke' },
  );
  filters.aspects.pop();
  assert.notDeepEqual(normalizeCardFilters(filters), normalized);
  assert.equal(matchesAspects(card(1), ['Neutral']), true);
  assert.equal(matchesAspects(card(1), ['Aggression']), false);
  assert.equal(
    matchesAspects(card(1, ['Aggression', 'Cunning']), ['Aggression']),
    false,
  );
  assert.equal(
    matchesAspects(card(1, ['Aggression', 'Aggression']), ['Aggression']),
    true,
  );
  for (const key of ['aspects', 'expansions', 'rarities', 'types'])
    assert.equal(hasNoSelections({ ...all(), [key]: [] }), true);
});

test('card queries scope each group and leave Neutral to the client', () => {
  const neutral = buildCardQuery(
    {
      ...all(),
      search: 'Luke',
      aspects: ['Neutral'],
      types: ['Leader', 'Unit'],
    },
    'other',
    ids,
  );
  assert.equal(neutral.filters.search, 'Luke');
  assert.equal(neutral.filters.aspects, undefined);
  assert.deepEqual(neutral.filters.cardTypes, ['id:Unit']);
  assert.equal(neutral.filters.sets, undefined);
  assert.equal(neutral.filters.rarity, undefined);

  const aggression = buildCardQuery(
    { ...all(), aspects: ['Aggression'], expansions: ['SOR'] },
    'leaders',
    ids,
  );
  assert.deepEqual(aggression.filters.aspects, ['id:Aggression']);
  assert.deepEqual(aggression.filters.cardTypes, ['id:Leader']);
  assert.deepEqual(aggression.filters.sets, ['id:Spark of Rebellion']);
  assert.deepEqual(aggression.filters.printingType, [
    'id:standard',
    'id:reprint',
  ]);
  assert.deepEqual(aggression.filterMethods, { aspects: 'or' });
});

test('filter IDs resolve by label; unresolved options never widen results', (t) => {
  t.mock.method(console, 'warn', () => {});
  const body = filtersBody();
  body.aspects = body.aspects.filter((o) => o.label !== 'Cunning');
  body.sets = body.sets.filter((o) => o.label !== 'Spark of Rebellion');
  body.cardTypes = body.cardTypes.filter((o) => o.label !== 'Leader');
  const partial = parseFilterIds(body);
  assert.equal(partial.aspects.Cunning, undefined);
  assert.equal(partial.aspects.Command, 'id:Command');
  assert.equal(partial.expansions.SOR, undefined);
  assert.equal(partial.expansions.SHD, 'id:Shadows of the Galaxy');
  assert.equal(console.warn.mock.callCount(), 3);

  // An unresolved aspect is matched on the client instead of by the server.
  const aspects = buildCardQuery(
    { ...all(), aspects: ['Cunning', 'Command'] },
    'other',
    partial,
  );
  assert.equal(aspects.filters.aspects, undefined);
  // Unresolved sets and types are left out; with none left, nothing matches.
  assert.deepEqual(
    buildCardQuery({ ...all(), expansions: ['SOR', 'SHD'] }, 'other', partial)
      .filters.sets,
    ['id:Shadows of the Galaxy'],
  );
  assert.equal(
    buildCardQuery({ ...all(), expansions: ['SOR'] }, 'other', partial),
    null,
  );
  assert.equal(buildCardQuery(all(), 'leaders', partial), null);
});

test('None does not fetch; groups and empty client-filtered pages advance to matches or exhaustion', async (t) => {
  const calls = [];
  const signal = new AbortController().signal;
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(options.signal, signal);
    const { name, page } = requestedGroup(url);
    calls.push(`${name}:${page}`);
    const docs = {
      'leaders:1': [rawCard(1, ['Aggression', 'Cunning'])],
      'leaders:2': [rawCard(2, ['Aggression'])],
      'other:1': [rawCard(3, ['Aggression'])],
    }[`${name}:${page}`];
    return {
      ok: true,
      json: async () =>
        body({ [name]: group(page, name === 'leaders' ? 2 : 1, docs) }),
    };
  });
  assert.deepEqual(
    await fetchCards({ ...all(), expansions: [] }, INITIAL_PAGE_PARAM, () =>
      assert.fail('None should not load filter IDs'),
    ),
    { cards: [] },
  );
  assert.equal(calls.length, 0);

  const filters = { ...all(), aspects: ['Aggression'] };
  const first = await fetchCards(filters, INITIAL_PAGE_PARAM, getIds, signal);
  assert.deepEqual(
    first.cards.map((item) => item.id),
    [id(2)],
  );
  assert.deepEqual(calls, ['leaders:1', 'leaders:2']);
  assert.deepEqual(first.next, { group: 'bases', page: 1 });

  // The empty bases group is skipped over; the last group ends the list.
  const last = await fetchCards(filters, first.next, getIds, signal);
  assert.deepEqual(
    last.cards.map((item) => item.id),
    [id(3)],
  );
  assert.deepEqual(calls.slice(2), ['bases:1', 'other:1']);
  assert.equal(last.next, undefined);

  const empty = await fetchCards(
    { ...all(), aspects: ['Neutral'], types: ['Unit'] },
    INITIAL_PAGE_PARAM,
    getIds,
    signal,
  );
  assert.deepEqual(empty, { cards: [], next: undefined });
  // Groups without a selected type are never requested.
  assert.deepEqual(calls.slice(4), ['other:1']);
});

test('fetching forwards cancellation and rejects bad pagination and HTTP failures', async (t) => {
  const controller = new AbortController();
  const mock = t.mock.method(global, 'fetch', async () => {
    controller.abort();
    return { ok: true, json: async () => body({ leaders: group(1, 10) }) };
  });
  await assert.rejects(
    fetchCards(all(), INITIAL_PAGE_PARAM, getIds, controller.signal),
    {
      name: 'AbortError',
    },
  );
  assert.equal(mock.mock.callCount(), 1);
  await assert.rejects(
    fetchCards(all(), INITIAL_PAGE_PARAM, getIds, controller.signal),
    {
      name: 'AbortError',
    },
  );
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(async () => ({
    ok: true,
    json: async () => body({ leaders: group(1, 2.5) }),
  }));
  await assert.rejects(
    fetchCards(all(), INITIAL_PAGE_PARAM, getIds),
    /Invalid card pagination/,
  );
  mock.mock.mockImplementation(async () => ({
    ok: true,
    json: async () => body({ leaders: group(1, 3) }),
  }));
  await assert.rejects(
    fetchCards(all(), { group: 'leaders', page: 2 }, getIds),
    /Invalid card pagination/,
  );
  mock.mock.mockImplementation(async () => ({ ok: false, status: 404 }));
  await assert.rejects(
    fetchCards(all(), INITIAL_PAGE_PARAM, getIds),
    (error) => error instanceof HttpError && error.status === 404,
  );
});

test('search ignores accents, case, punctuation, spacing and word order', () => {
  const matches = (text, search) => matchesSearch(text, searchWords(search));
  assert.equal(matches('Padmé Amidala Serving the Republic', 'PADME'), true);
  assert.equal(matches('Obi-Wan Kenobi Patient Mentor', 'obi wan'), true);
  assert.equal(matches('Obi-Wan Kenobi Patient Mentor', 'kenobi obiwan'), true);
  assert.equal(matches('R2-D2 Known to Make Mistakes', 'r2d2'), true);
  assert.equal(matches('General Grievous Warlord', 'grievous general'), true);
  assert.equal(matches('General Grievous Warlord', 'grievous vader'), false);
  // Short words must start a word; longer ones match anywhere.
  assert.equal(matches('Scouting TIE Fighter', 'tie'), true);
  assert.equal(matches('Opposing parties', 'tie'), false);
  assert.equal(matches('Darth Vader Lightsaber', 'saber'), true);
  // A match spanning words must cover them whole.
  assert.equal(matches('Scouting TIE Fighter', 'tiefighter'), true);
  assert.equal(matches('Give other allies +1/+0', 'hera'), false);
  assert.equal(matches('ignore her aspect penalty', 'hera'), false);
});

test('search text keeps words apart where the rules HTML has icons or tags', () => {
  const text = cardSearchText({
    title: 'Rey',
    subtitle: 'Keeping the Past',
    abilityText_html:
      '<p><strong>Sentinel</strong></p><p>Ignore her<i class="lexical-icon icon-heroism" data-icon="heroism">heroism</i>aspect penalty for a<span class="cardtag">Jedi</span>card&#39;s cost.</p>',
    auxiliaryText_html: '<p>Epic Action: deploy.</p>',
  });
  const matches = (search) => matchesSearch(text, searchWords(search));
  assert.equal(matches('hera'), false);
  assert.equal(matches('heroism'), false);
  assert.equal(matches('aspect jedi cards keeping'), true);
  assert.equal(matches('epic deploy'), true);
});

test('the server gets the first literal search anchor that matches cards', async (t) => {
  const probes = [];
  const known = ['Padm', 'X-Wing', 'Grievous'];
  t.mock.method(global, 'fetch', async (url) => {
    const { search } = qs.parse(new URL(url).search.slice(1)).filters;
    probes.push(search);
    const hit = known.some((text) =>
      text.toLowerCase().includes(search.toLowerCase()),
    );
    return { ok: true, json: async () => body({ other: { totalDocs: +hit } }) };
  });
  assert.equal(await resolveSearchAnchor('grievous general'), 'grievous');
  assert.deepEqual(probes, ['grievous']);
  assert.equal(await resolveSearchAnchor('xwing'), 'x-wing');
  assert.equal(await resolveSearchAnchor('padme'), 'padm');
  assert.equal(await resolveSearchAnchor('vader'), null);

  // Cards are fetched by anchor and matched on the client.
  const doc = (number, text) => {
    const raw = rawCard(number);
    raw.card.abilityText_html = text;
    return raw;
  };
  fetch.mock.mockImplementation(async (url) => {
    const request = qs.parse(new URL(url).search.slice(1));
    assert.equal(request.filters.search, 'grievous');
    return {
      ok: true,
      json: async () =>
        body({
          leaders: group(1, 1, [
            doc(1, 'General Grievous Separatist Warlord'),
            doc(2, 'Lair of Grievous'),
          ]),
        }),
    };
  });
  const page = await fetchCards(
    { ...all(), search: 'Grievous general' },
    INITIAL_PAGE_PARAM,
    getIds,
    undefined,
    async () => 'grievous',
  );
  assert.deepEqual(
    page.cards.map((item) => item.id),
    [id(1)],
  );
  assert.deepEqual(
    await fetchCards(
      { ...all(), search: 'vader' },
      INITIAL_PAGE_PARAM,
      getIds,
      undefined,
      async () => null,
    ),
    { cards: [] },
  );
});

test('only transient errors retry, at most twice', () => {
  for (const status of [400, 401, 403, 404])
    assert.equal(shouldRetryQuery(0, new HttpError(status)), false);
  for (const error of [
    new TypeError('network'),
    new HttpError(408),
    new HttpError(429),
    new HttpError(503),
  ]) {
    assert.equal(shouldRetryQuery(0, error), true);
    assert.equal(shouldRetryQuery(1, error), true);
    assert.equal(shouldRetryQuery(2, error), false);
  }
  assert.equal(
    shouldRetryQuery(0, new DOMException('cancelled', 'AbortError')),
    false,
  );
});

test('search drafts cannot return after Reset, intent updates, or unmount', async () => {
  resetAllFilters();
  let draft = '';
  const controller = createSearchController((value) => {
    draft = value;
  });
  try {
    controller.change('old edit');
    resetAllFilters();
    await wait(400);
    assert.equal(draft, '');
    assert.equal(useFilterStore.getState().search, '');
    controller.change('another edit');
    useFilterStore.getState().apply({ search: 'intent search' });
    await wait(400);
    assert.equal(draft, 'intent search');
    assert.equal(useFilterStore.getState().search, 'intent search');
    controller.change('  Luke  ');
    controller.submit();
    assert.equal(draft, '  Luke  ');
    assert.equal(useFilterStore.getState().search, 'Luke');
    controller.change('');
    assert.equal(useFilterStore.getState().search, '');
    controller.change('unmounted');
  } finally {
    controller.dispose();
  }
  await wait(400);
  assert.equal(useFilterStore.getState().search, '');
});

test('chip changes keep a pending search edit', async () => {
  resetAllFilters();
  let draft = '';
  const controller = createSearchController((value) => {
    draft = value;
  });
  try {
    controller.change('Vader');
    useFilterStore.getState().setGroup('rarities', ['Rare']);
    await wait(400);
    assert.equal(draft, 'Vader');
    assert.equal(useFilterStore.getState().search, 'Vader');
    assert.deepEqual(useFilterStore.getState().rarities, ['Rare']);
  } finally {
    controller.dispose();
    resetAllFilters();
  }
});

test('filter store normalizes groups and applies filters in one change', () => {
  resetAllFilters();
  const store = useFilterStore.getState();
  const reversed = [...expansionFilterOptions].reverse();
  store.setGroup('expansions', [...reversed, 'NOT_A_SET']);
  assert.deepEqual(useFilterStore.getState().expansions, [
    ...expansionFilterOptions,
  ]);

  let changes = 0;
  const unsubscribe = useFilterStore.subscribe(() => changes++);
  try {
    store.setGroup('types', ['Leader']);
    changes = 0;
    store.apply({ search: '  Luke ', expansions: ['SOR'] });
    assert.equal(changes, 1);
  } finally {
    unsubscribe();
  }
  const state = useFilterStore.getState();
  assert.equal(state.search, 'Luke');
  assert.deepEqual(state.expansions, ['SOR']);
  assert.deepEqual(state.types, [...typeFilterOptions]);
  resetAllFilters();
});

test('active filter count covers search and every group', () => {
  assert.equal(countActiveFilters(DEFAULT_FILTERS), 0);
  assert.equal(
    countActiveFilters({ ...DEFAULT_FILTERS, search: 'x', aspects: [] }),
    2,
  );
  assert.deepEqual(
    FILTER_GROUPS.map((group) => group.key),
    ['aspects', 'expansions', 'types', 'rarities'],
  );
  for (const group of FILTER_GROUPS) {
    assert.equal(
      countActiveFilters({ ...DEFAULT_FILTERS, [group.key]: [] }),
      1,
      group.key,
    );
  }
});

test('variants are sorted without mutating cached data; images fall back per side', () => {
  const variants = Object.freeze([
    { id: 'b', name: 'Showcase' },
    { id: 'c', name: 'Hyperspace' },
    { id: 'd', name: 'Hyperspace Foil' },
    { id: 'a', name: 'Standard' },
  ]);
  const standard = { id: 'a', variantName: 'Standard', variants };
  assert.deepEqual(getCardVariants(standard), {
    Standard: 'a',
    Hyperspace: 'c',
    Showcase: 'b',
  });
  assert.equal(variants[0].id, 'b');
  // The viewed printing is always offered, even before variants load.
  assert.deepEqual(
    getCardVariants({ id: 'e', variantName: 'Standard', variants: [] }),
    { Standard: 'e' },
  );
  assert.deepEqual(getCardVariants(undefined), {});
  const image = {
    width: 200,
    height: 300,
    url: 'https://example.test/card.png',
  };
  const images = getCardImages(
    { front: null, back: null },
    { front: image, back: null },
    100,
  );
  assert.equal(images.length, 1);
  assert.equal(images[0].image, image);
  assert.equal(images[0].width, 100);
  assert.equal(images[0].height, 150);
  assert.deepEqual(getCardImages(undefined, undefined, 100), []);
});

test('horizontal cards stored as portrait files are rotated upright', () => {
  const portrait = {
    url: 'https://example.test/a b.png',
    width: 716,
    height: 1000,
  };
  const landscape = {
    url: 'https://example.test/c.png',
    width: 1000,
    height: 716,
  };
  const leader = toCard({
    ...rawCard(1),
    orientation: 'horizontal',
    cardImage: portrait,
    reverse: { orientation: 'vertical', cardImage: portrait },
  });
  assert.deepEqual(leader.front, {
    url: 'https://example.test/a%20b.png',
    width: 1000,
    height: 716,
    rotated: true,
  });
  assert.equal(leader.back.rotated, false);
  assert.equal(leader.back.width, 716);
  const base = toCard({
    ...rawCard(2),
    orientation: 'horizontal',
    cardImage: landscape,
  });
  assert.equal(base.front.rotated, false);
  assert.equal(base.front.width, 1000);
});

test('in-memory cards remain usable after background errors', async () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME,
        gcTime: QUERY_CACHE_TIME,
        retry: false,
      },
    },
  });
  try {
    const data = {
      pages: [{ cards: [card(42), card(42), card(43)] }],
      pageParams: [INITIAL_PAGE_PARAM],
    };
    assert.deepEqual(
      flattenCards(data).map((item) => item.id),
      [id(42), id(43)],
    );
    const key = ['cards', all()];
    client.setQueryData(key, data);
    assert.equal(getCachedCard(client, id(42)).id, id(42));
    assert.equal(
      client
        .getQueryCache()
        .find({ queryKey: key })
        .isStaleByTime(QUERY_STALE_TIME),
      false,
    );
    await assert.rejects(
      client.fetchQuery({
        queryKey: key,
        staleTime: 0,
        queryFn: () => Promise.reject(new HttpError(503)),
      }),
    );
    assert.equal(client.getQueryState(key).status, 'error');
    assert.equal(client.getQueryData(key), data);
    assert.equal(getCachedCard(client, id(42)).id, id(42));
  } finally {
    client.clear();
  }
});

test('fresh cards are reused within the session, not across app launches', async () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: { staleTime: QUERY_STALE_TIME, gcTime: QUERY_CACHE_TIME },
    },
  });
  const nextLaunch = new QueryClient();
  try {
    const data = card(42);
    client.setQueryData(['card', id(42)], data);
    const result = await client.fetchQuery({
      queryKey: ['card', id(42)],
      queryFn: () => assert.fail('Fresh cards should not refetch'),
    });
    assert.equal(result, data);
    assert.equal(nextLaunch.getQueryData(['card', id(42)]), undefined);
    assert.equal(QUERY_CACHE_TIME, 60 * 60 * 1000);
  } finally {
    client.clear();
    nextLaunch.clear();
  }
});

test('intent validation rejects malformed, legacy numeric, and unknown inputs', () => {
  for (const badId of [-1, 42, '42', 'not-a-card-id', id(1) + '0'])
    assert.equal(
      parseAppIntent({ name: 'openCard', params: { id: badId, title: 'Bad' } }),
      null,
      String(badId),
    );
  assert.equal(
    parseAppIntent({ name: 'showExpansion', params: { expansion: 'unknown' } }),
    null,
  );
  assert.equal(parseAppIntent({ name: 'unknown', params: {} }), null);
  assert.equal(
    parseAppIntent({ name: 'searchCards', params: { query: '  Luke  ' } })
      .params.query,
    'Luke',
  );
  assert.equal(
    parseAppIntent({ name: 'openCard', params: { id: id(42), title: 'Card' } })
      .params.id,
    id(42),
  );
});
