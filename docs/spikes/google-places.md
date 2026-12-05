# Google Places Text Search spike (S5, #220)

Owner: Aashma. Checked: 2026-12-05.

**Question:** How well does Google Places Text Search (New) find the right place from what we can extract from a pasted TikTok link? Which fields should T16 request?

**Short answer:** It works well when we give it a clean, short query (a venue tag, or a name + neighborhood). It fails on long captions, and it always returns *something*, even for posts that aren't about one place. The pipeline in T17 must decide confidence itself.

## Method

1. `collect-tiktok-tags.mjs` fetched 10 real NYC TikTok links **once** and saved the location tag (`poi`), caption and auto-detected signals to `tiktok-location-fixtures.json`. These fixtures can be reused by the extraction module's tests, which must never call TikTok.
2. The expected place for each video was filled in by hand. Two videos are not about a single place (`expected: null`).
3. `places-text-search.mjs` sent each fixture to Text Search (New):
   - **tag** mode: `"<tag name>, <tag address>"` (only when the tag is a real venue)
   - **caption** mode: the caption with hashtags and emoji removed
4. A query is a hit if the expected name appears in the result's `displayName`. Results are in `google-places-results.json`. Only place IDs, names, types and address parts are saved, not coordinates or full addresses.

Run it yourself (Node 22+, from the repo root):

    node docs/spikes/collect-tiktok-tags.mjs docs/spikes/tiktok-links.txt
    node --env-file=back-end/.env docs/spikes/places-text-search.mjs

One run of the search script makes about 12 billable requests. Don't run it in a loop.

## What the links contained

| Location tag on the post | Count |
| --- | --- |
| Real venue (name + street address) | 2 (and 1 of the 2 pointed to the wrong country) |
| Area only ("New York", "Chinatown", "West Village") | 5 |
| No tag | 3 |

**A real venue tag is not the common case.** An earlier informal test saw venue tags on 7 of 9 videos. This set had 1 correct one out of 10. The caption fallback is the main path, not an edge case.

## Results

| Video | Query | Result |
| --- | --- | --- |
| Bar Lola | tag, caption | Top-1 both ways |
| Lululala (2 videos) | caption | Top-1, single result |
| Little Ruby's | caption | Top-1 is the right branch (West Village, from the caption); 2 other branches also returned |
| Ozakaya | caption | Top-1 (Brooklyn) |
| Pasta de Pasta | tag | **Wrong place.** The creator's tag points to a restaurant with the same name in Nha Trang, Vietnam; Text Search returned that one |
| Pasta de Pasta | caption | Right city (NYC), but 2 branches with the same name |
| Lori Jayne | caption | **0 results**, even though the caption contains the full street address |
| K-Bap & Wings | caption | **0 results** |
| Year recap / top-10 list | caption | 5 confident-looking results each, for posts that aren't about one place |

Summary: tag mode 2/2 name matches (1 of them in the wrong country). Caption mode 6/8 top-1. Median latency 418 ms, 0 errors.

This is 10 hand-picked NYC posts, so treat the numbers as indicators, not accuracy estimates.

## Findings and recommendations

1. **Send a short query, not the whole caption.** Both misses were long captions where the name was buried in prices and chatter. The extraction module should pull out the text after 📍/📌 (plus any @mention and neighborhood) and send that, not the full caption.
2. **Don't trust the tag blindly.** A creator can tag a same-name place in another city. Before using the tag, check its city against other clues (caption, city hashtags, the user's existing cities). If they disagree, use the caption query instead or go to Suggested Matches.
3. **Getting results does not mean a match.** Text Search returned results for every query that had any text, including both non-place posts, and it gives no confidence score. Suggested rule for T17:
   - **Confirm screen:** the extracted name matches the top result and no other result has the same name
   - **Suggested Matches:** several results, or several branches with the same name (chains: Little Ruby's, Pasta de Pasta)
   - **Manual search:** no usable name extracted, 0 results, or a list video ("top 10 spots")
4. **Area tags are useful as a location bias.** "Chinatown", "West Village", etc. aren't places to save, but they can go in the request's `locationBias` to narrow the caption search.
5. **For T19, `locality` is missing in Brooklyn.** Ozakaya came back with no `locality`, only `sublocality_level_1: Brooklyn` and `administrative_area_level_2: Kings County`. Manhattan results had `locality: New York`. Reading only `locality` would leave Brooklyn places with no city. Suggested fallback: `locality` → `postal_town` → `administrative_area_level_2` / `sublocality`, then map NYC boroughs to "New York". Siyona and Inoo to decide in T19 / T21.
6. **Multi-place videos:** a TikTok has at most one location tag, so a list video can't produce one place. Send it to manual search.

## Field mask for T16

    places.id,places.displayName,places.formattedAddress,places.location,
    places.addressComponents,places.types,places.primaryType,places.googleMapsUri

- Every field was used by the pipeline. Nothing was missing.
- `addressComponents` is needed for the city (T19), `location` for the map pin (T24/T25), `googleMapsUri` for an "Open in Google Maps" link.
- Google bills each request at the most expensive tier of any field in the mask. Don't add `rating`, `photos`, opening hours or reviews "just in case"; those move the request to a more expensive tier.
- Use `pageSize` 5. Suggested Matches doesn't need more.
- **Open question:** confirm the exact pricing tier for this mask on Google's Places API pricing page before Sprint 4.

## Extraction output (contract for T17)

The TikTok extraction module (Aashma) returns this. T17 can stub it until the module merges.

    {
      platform: "tiktok",
      url: "<resolved full URL>",
      status: "ok" | "unavailable",
      locationTag: { name, address, city, kind: "venue" | "area" } | null,
      caption: string | null,
      pinText: string | null
    }

- `status: "unavailable"`: TikTok blocked the request or the page had no post data. Go straight to manual search.
- `kind: "area"`: city or neighborhood only. Use it as `locationBias`, never as the place.
- `pinText`: text after 📍/📌 up to the first `#`. Prefer it over the full caption as the query.
- Query order: venue tag (if its city agrees with the caption) → `pinText` → cleaned caption → manual search.

## Storing Google data

Keep the Google place ID permanently. This spike only commits place IDs, names and address parts, not coordinates or full addresses.

**Open question for S3 (Siyona):** confirm in Google's Places terms how long other fields (coordinates, names, addresses) may be cached, and whether we need a "fetched at" date with refresh.

## Limitations

- 10 posts, nearly all NYC food. No non-US posts, no non-food places, no `vm.tiktok.com` short links tested.
- Name matching is substring-based. It doesn't check the branch or city, which is why the Vietnam result counted as a hit.
- TikTok's page format is undocumented. Collection worked for all 10 links on 2026-12-04 but can break without warning.
- Pin-text queries (finding 1) are a recommendation, not yet measured.