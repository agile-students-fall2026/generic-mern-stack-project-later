// step 1: fetch each TikTok link ONCE and save its location tag + caption as a fixture.
// Run from repo root (Node 22+):
//   node docs/spikes/collect-tiktok-tags.mjs docs/spikes/tiktok-links.txt
// Links file: one URL per line (# = comment). Re-running skips saved URLs,
// so hand-filled "expected" values are kept.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const OUT = new URL('./tiktok-location-fixtures.json', import.meta.url);

if (!process.argv[2]) {
  console.error('Usage: node docs/spikes/collect-tiktok-tags.mjs <links-file>');
  process.exit(1);
}
const urls = readFileSync(process.argv[2], 'utf8')
  .split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
const saved = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const byUrl = new Map(saved.map((f) => [f.url, f]));

// The video page embeds the post as JSON (same approach as the earlier investigation).
function parsePage(html) {
  const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const item = JSON.parse(m[1])?.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
    if (!item) return null;
    const poi = item.poi?.name
      ? { name: item.poi.name, address: item.poi.address ?? null, city: item.poi.city ?? null, type: item.poi.ttTypeNameSuper ?? null }
      : null;
    // A tag with no street number ("New York, United States") is an area, not a venue.
    const tagKind = !poi ? 'none'
      : poi.type === 'Place and Address' && !/\d/.test(poi.address ?? '') ? 'area'
      : 'venue';
    return { caption: item.desc ?? '', poi, tagKind };
  } catch {
    return null;
  }
}

// Auto-describe which signals a post has, so nobody labels links by hand.
function describe({ caption, tagKind }) {
  const mentions = (caption.match(/@[\w.]+/g) ?? []).length;
  const pins = (caption.match(/📍|📌/gu) ?? []).length;
  return {
    tagKind,
    hasCaption: caption.trim().length > 0,
    hasPin: pins > 0,
    mentionCount: mentions,
    hasStreetAddress: /\b\d+\s+\w+.*\b(st|street|ave|avenue|blvd|rd|road|pl|place)\b/i.test(caption),
    hashtagCount: (caption.match(/#\w+/g) ?? []).length,
    maybeMultiplePlaces: mentions > 1 || pins > 1 || /\b\d+\s+(spots|places|restaurants)\b/i.test(caption),
  };
}

for (const url of urls) {
  if (byUrl.has(url)) continue;
  const entry = { url, finalUrl: null, status: 'error', tagKind: null, poi: null, caption: null, signals: null, expected: null, note: '' };
  try {
    const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
    entry.finalUrl = res.url; // shows where vm.tiktok.com short links resolved to
    const post = res.ok ? parsePage(await res.text()) : null;
    if (post) Object.assign(entry, post, { status: 'ok', signals: describe(post) });
    else entry.status = `no-data (HTTP ${res.status})`; // bot check / stripped page: record it, don't crash
  } catch (err) {
    entry.note = err.name === 'TimeoutError' ? 'timeout' : err.message;
  }
  byUrl.set(url, entry);
  console.log(`${entry.status.padEnd(18)} ${entry.poi?.name ?? '(no tag)'}  ${JSON.stringify(entry.signals ?? {})}`);
  await new Promise((r) => setTimeout(r, 1500)); // be polite to TikTok
}

writeFileSync(OUT, JSON.stringify([...byUrl.values()], null, 2) + '\n');
console.log('\nNext: open tiktok-location-fixtures.json and fill in "expected" for each entry.');