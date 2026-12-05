// S5 step 2: run the collected TikTok fixtures through Places Text Search (New).
// Research only, not app code. One billable request per query (~2 per link).
// Run from repo root (Node 22+):
//   node --env-file=back-end/.env docs/spikes/places-text-search.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';
const FIELD_MASK = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location',
  'places.addressComponents', 'places.types', 'places.primaryType', 'places.googleMapsUri',
].join(',');
const MAX_RESULTS = 5;

const key = process.env.GOOGLE_PLACES_API_KEY;
if (!key) {
  console.error('GOOGLE_PLACES_API_KEY missing. Run with --env-file=back-end/.env');
  process.exit(1);
}

const fixtures = JSON.parse(readFileSync(new URL('./tiktok-location-fixtures.json', import.meta.url), 'utf8'))
  .filter((f) => f.status === 'ok');
const missingExpected = fixtures.filter((f) => f.expected === undefined);
if (missingExpected.length) console.warn(`Warning: ${missingExpected.length} fixtures have no "expected" field.`);

const norm = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replaceAll('’', "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const nameMatches = (found, expected) => {
  const a = norm(found);
  const b = norm(expected);
  return a.length > 0 && (a.includes(b) || b.includes(a));
};
// Hashtags and emoji are noise for a place search; @mentions are kept (often the business name).
const cleanCaption = (c) => c.replace(/#\w+/g, ' ')
  .replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, ' ').replace(/\s+/g, ' ').trim();

// Which signal a runtime lookup would rely on: same split T17 can make.
function bucket(fx) {
  const s = fx.signals ?? {};
  if (fx.tagKind === 'venue') return 'venue-tag';
  if (s.mentionCount > 0) return 'mention';
  if (s.hasPin) return 'pin';
  if (s.hasCaption) return 'caption-only';
  return 'nothing';
}

async function searchText(textQuery) {
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELD_MASK },
      body: JSON.stringify({ textQuery, pageSize: MAX_RESULTS, languageCode: 'en' }),
      signal: AbortSignal.timeout(8000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, status: res.status, error: json?.error?.message ?? 'non-JSON error', elapsedMs: elapsed() };
    return { ok: true, status: res.status, places: json?.places ?? [], elapsedMs: elapsed() };
  } catch (err) {
    return { ok: false, status: null, error: err.name === 'TimeoutError' ? 'timeout' : err.message, elapsedMs: elapsed() };
  }
}

const component = (p, type, field = 'longText') =>
  p.addressComponents?.find((c) => c.types.includes(type))?.[field] ?? null;

// Saved output stays small: no coordinates or full addresses (Google caching terms).
const summarize = (p) => ({
  placeId: p.id,
  name: p.displayName?.text ?? null,
  primaryType: p.primaryType ?? null,
  locality: component(p, 'locality'),
  sublocality: component(p, 'sublocality_level_1') ?? component(p, 'sublocality'),
  adminArea2: component(p, 'administrative_area_level_2'),
  country: component(p, 'country', 'shortText'),
  hasLocation: Boolean(p.location),
});

const rankOf = (places, expected) => {
  if (!expected) return null;
  const idx = places.findIndex((p) => nameMatches(p.displayName?.text ?? '', expected));
  return idx === -1 ? 0 : idx + 1; // 0 = not in results
};

const runs = [];
for (const fx of fixtures) {
  const queries = [];
  if (fx.tagKind === 'venue') queries.push({ mode: 'tag', textQuery: [fx.poi.name, fx.poi.address].filter(Boolean).join(', ') });
  const caption = cleanCaption(fx.caption ?? '');
  if (caption) queries.push({ mode: 'caption', textQuery: caption });

  for (const q of queries) {
    const r = await searchText(q.textQuery); // sequential on purpose: no bursts
    const places = r.ok ? r.places : [];
    runs.push({
      url: fx.url,
      bucket: bucket(fx),
      mode: q.mode,
      textQuery: q.textQuery,
      expected: fx.expected ?? null,
      rank: rankOf(places, fx.expected),
      status: r.status,
      error: r.ok ? null : r.error,
      elapsedMs: r.elapsedMs,
      resultCount: places.length,
      top: places.map(summarize),
    });
  }
}

function hitRate(filter) {
  const scored = runs.filter((r) => filter(r) && r.expected);
  return {
    queries: scored.length,
    top1: scored.filter((r) => r.rank === 1).length,
    top5: scored.filter((r) => r.rank > 0).length,
  };
}

const byBucket = {};
for (const b of new Set(runs.map((r) => r.bucket))) {
  byBucket[b] = { tag: hitRate((r) => r.bucket === b && r.mode === 'tag'), caption: hitRate((r) => r.bucket === b && r.mode === 'caption') };
}

const latencies = runs.map((r) => r.elapsedMs).sort((a, b) => a - b);
const report = {
  checkedAt: new Date().toISOString(),
  fieldMask: FIELD_MASK,
  limitation: 'Small hand-picked set of real NYC-heavy TikToks. Name matching is substring-based and does not verify the branch.',
  hitRate: { tag: hitRate((r) => r.mode === 'tag'), caption: hitRate((r) => r.mode === 'caption') },
  byBucket,
  // Posts not about one place that still got results: "got results" != "confident match".
  falsePositiveRisk: runs.filter((r) => !r.expected && r.resultCount > 0)
    .map((r) => ({ url: r.url, mode: r.mode, topName: r.top[0]?.name ?? null })),
  missingLocality: runs.filter((r) => r.rank === 1 && !r.top[0]?.locality)
    .map((r) => ({ url: r.url, name: r.top[0]?.name, sublocality: r.top[0]?.sublocality, adminArea2: r.top[0]?.adminArea2 })),
  medianLatencyMs: latencies[Math.floor(latencies.length / 2)] ?? null,
  errors: runs.filter((r) => r.error).length,
  runs,
};

writeFileSync(new URL('./google-places-results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
const { runs: _omit, ...summary } = report;
console.log(JSON.stringify(summary, null, 2));