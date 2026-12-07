/**
 * Reads the location tag and caption from a TikTok post for the create flow.
 * The result is what lookupFromExtraction() in linkLookup.js takes:
 *   { platform, url, status: "ok", locationTag, caption, pinText }
 *   { platform, url, status: "unavailable", reason, locationTag: null, caption: null, pinText: null }
 * "unavailable" never throws; linkLookup sends it to manual search.
 * Same page read as docs/spikes/collect-tiktok-tags.mjs (oEmbed has no caption).
 */

const { SOURCE_PLATFORMS } = require("../data/demoData");

const [TIKTOK] = SOURCE_PLATFORMS;
const TIMEOUT_MS = 8000;
// vm.tiktok.com normally redirects once. More than this is a loop.
const MAX_REDIRECTS = 3;
// A pin line can run into the whole review. Keep it short enough to search.
const MAX_PIN_WORDS = 10;
// TikTok serves a page without the post data to clients that don't look like a browser.
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
// TikTok's tag type for cities and neighborhoods. Some venues use it too, so the address decides.
const AREA_TAG_TYPE = "Place and Address";
const DATA_SCRIPT = /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/;

const VIDEO_HOSTS = new Set(["www.tiktok.com", "tiktok.com", "m.tiktok.com"]);
const SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);
const VIDEO_PATH = /^\/@([\w.-]+)\/video\/(\d+)\/?$/;
const SHORT_PATH = /^\/[A-Za-z0-9]+\/?$/;
const SHARE_PATH = /^\/t\/[A-Za-z0-9]+\/?$/;
const PIN = /[📍📌]/u;
const PIN_END = /[#\n!?]|\p{Extended_Pictographic}/u;

/**
 * { kind: "video", url } as https://www.tiktok.com/@user/video/id, or
 * { kind: "short", url } for vm.tiktok.com, vt.tiktok.com and tiktok.com/t/ links.
 * Tracking parameters are dropped. null for anything else.
 */
function parseTikTokUrl(value, base) {
    let url;
    try {
        url = new URL(String(value).trim(), base);
    } catch {
        return null;
    }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;

    const host = url.hostname.toLowerCase();
    const video = VIDEO_HOSTS.has(host) && url.pathname.match(VIDEO_PATH);
    if (video) return { kind: "video", url: `https://www.tiktok.com/@${video[1]}/video/${video[2]}` };

    const short = (SHORT_HOSTS.has(host) && SHORT_PATH.test(url.pathname))
        || (VIDEO_HOSTS.has(host) && SHARE_PATH.test(url.pathname));
    return short ? { kind: "short", url: `https://${host}${url.pathname}` } : null;
}

function isTikTokUrl(value) {
    return parseTikTokUrl(value) !== null;
}

function readPost(html) {
    const match = html.match(DATA_SCRIPT);
    if (!match) return null;
    try {
        return JSON.parse(match[1])?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct ?? null;
    } catch {
        return null;
    }
}

// A tag with no street number ("New York, United States") is an area, not a venue.
function locationTagFrom(poi) {
    if (!poi?.name) return null;
    const address = poi.address ?? "";
    const kind = poi.ttTypeNameSuper === AREA_TAG_TYPE && !/\d/.test(address) ? "area" : "venue";
    return { kind, name: poi.name, address, city: poi.city ?? "" };
}

// Text after the first 📍 or 📌, up to the next emoji, hashtag, line break, ! or ?.
function pinTextFrom(caption) {
    const parts = caption.split(PIN);
    if (parts.length < 2) return null;
    const [text] = parts[1].split(PIN_END);
    const words = text.trim().split(/\s+/).filter(Boolean).slice(0, MAX_PIN_WORDS);
    return words.length ? words.join(" ") : null;
}

function unavailable(url, reason) {
    return { platform: TIKTOK, url, status: "unavailable", reason, locationTag: null, caption: null, pinText: null };
}

/**
 * Redirects are followed by hand so a short link can only lead to another TikTok link.
 * One timeout covers every hop and reading the page.
 * Pass fetch and timeoutMs in tests so this never calls TikTok.
 */
async function extractTikTokPost(rawUrl, options = {}) {
    let target = parseTikTokUrl(rawUrl);
    if (!target) return unavailable(String(rawUrl ?? "").trim(), "invalid_url");

    const fetchImpl = options.fetch || globalThis.fetch;
    const signal = AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS);
    try {
        for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
            const response = await fetchImpl(target.url, {
                redirect: "manual",
                headers: { "User-Agent": USER_AGENT },
                signal,
            });
            const location = response.headers.get("location");
            if (response.status >= 300 && response.status < 400 && location) {
                const next = parseTikTokUrl(location, target.url);
                if (!next) return unavailable(target.url, "bad_redirect");
                target = next;
                continue;
            }
            if (!response.ok) return unavailable(target.url, "http");

            const post = readPost(await response.text());
            if (!post) return unavailable(target.url, "no_data");

            const caption = typeof post.desc === "string" ? post.desc : "";
            return {
                platform: TIKTOK,
                url: target.url,
                status: "ok",
                locationTag: locationTagFrom(post.poi),
                caption,
                pinText: pinTextFrom(caption),
            };
        }
        return unavailable(target.url, "bad_redirect");
    } catch (err) {
        const timedOut = err.name === "TimeoutError" || err.name === "AbortError";
        return unavailable(target.url, timedOut ? "timeout" : "network");
    }
}

module.exports = { extractTikTokPost, isTikTokUrl, parseTikTokUrl, MAX_REDIRECTS };