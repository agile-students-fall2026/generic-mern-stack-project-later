const { expect } = require("chai");
const { request } = require("chai-http");
const app = require("../app");
const fixtures = require("../../docs/spikes/tiktok-location-fixtures.json");
const { extractTikTokPost, parseTikTokUrl, MAX_REDIRECTS } = require("../logic/tiktokExtraction");
const { authHeader } = require("./helpers/authHeader");

// Each saved spike post, rebuilt as the page TikTok serves, so no test calls TikTok.
function pageFor({ caption, poi }) {
    const itemStruct = { desc: caption };
    if (poi) itemStruct.poi = { name: poi.name, address: poi.address, city: poi.city, ttTypeNameSuper: poi.type };
    const data = { __DEFAULT_SCOPE__: { "webapp.video-detail": { itemInfo: { itemStruct } } } };
    return `<html><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(data)}</script></body></html>`;
}

// pages: url -> HTML string, a Response, or an Error to throw. Anything else is a 404.
function fakeTikTok(pages) {
    const calls = [];
    async function fetch(url, init) {
        calls.push({ url, init });
        const reply = pages[url];
        if (reply instanceof Error) throw reply;
        if (typeof reply === "string") return new Response(reply, { status: 200 });
        return reply || new Response("Not found", { status: 404 });
    }
    return { fetch, calls };
}

function redirect(location) {
    return new Response(null, { status: 301, headers: { location } });
}

const fixtureFor = (handle) => fixtures.find(({ url }) => url.includes(`/@${handle}/`));
const barLola = fixtureFor("caleighhorrigan");

describe("TikTok extraction", function () {
    it("reads the tag and caption of every saved spike post", async function () {
        for (const fixture of fixtures.filter(({ status }) => status === "ok")) {
            const tiktok = fakeTikTok({ [fixture.url]: pageFor(fixture) });
            const result = await extractTikTokPost(fixture.url, { fetch: tiktok.fetch });

            expect(result.status, fixture.url).to.equal("ok");
            expect(result.caption, fixture.url).to.equal(fixture.caption);
            if (fixture.tagKind === "none") {
                expect(result.locationTag, fixture.url).to.equal(null);
            } else {
                const { name, address, city } = fixture.poi;
                expect(result.locationTag, fixture.url).to.deep.equal({ kind: fixture.tagKind, name, address, city });
            }
        }
    });

    it("returns the venue name and address for a tagged post", async function () {
        const tiktok = fakeTikTok({ [barLola.url]: pageFor(barLola) });
        const result = await extractTikTokPost(barLola.url, { fetch: tiktok.fetch });

        expect(result).to.deep.include({
            platform: "TikTok",
            url: barLola.url,
            status: "ok",
            pinText: "@barlolanyc is the place to be",
        });
        expect(result.locationTag).to.include({ kind: "venue", name: "Bar Lola", address: "346 W 46th St, New York, NY 10036, USA" });
        expect(tiktok.calls[0].init.signal).to.be.an.instanceOf(AbortSignal);
    });

    it("still returns the caption and pin text when there is no tag", async function () {
        const cases = [
            ["pickle.chlo", "@kbapandwings"],
            ["johnnyeatsnyc", "139 Hester st"],
            ["anayaaalife", "lululala 139 hester st in the video is the large"],
            ["britt_lam", null],
        ];
        for (const [handle, pinText] of cases) {
            const fixture = fixtureFor(handle);
            const tiktok = fakeTikTok({ [fixture.url]: pageFor(fixture) });
            const result = await extractTikTokPost(fixture.url, { fetch: tiktok.fetch });

            expect(result.caption, handle).to.equal(fixture.caption);
            expect(result.pinText, handle).to.equal(pinText);
        }
    });

    it("follows a vm.tiktok.com short link to the video and drops tracking parameters", async function () {
        const tiktok = fakeTikTok({
            "https://vm.tiktok.com/ZMabc123/": redirect(`${barLola.url}?_r=1&_t=share`),
            [barLola.url]: pageFor(barLola),
        });
        const result = await extractTikTokPost("https://vm.tiktok.com/ZMabc123/?share=1", { fetch: tiktok.fetch });

        expect(result.status).to.equal("ok");
        expect(result.url).to.equal(barLola.url);
        expect(result.locationTag.name).to.equal("Bar Lola");
        expect(tiktok.calls.map(({ url }) => url)).to.deep.equal(["https://vm.tiktok.com/ZMabc123/", barLola.url]);
        expect(tiktok.calls.every(({ init }) => init.redirect === "manual")).to.equal(true);
    });

    it("falls back to unavailable instead of throwing", async function () {
        const video = "https://www.tiktok.com/@someone/video/1";
        const cases = [
            ["http", fakeTikTok({})],
            ["no_data", fakeTikTok({ [video]: "<html>Please verify you are human</html>" })],
            ["no_data", fakeTikTok({ [video]: '<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">{not json</script>' })],
            ["network", fakeTikTok({ [video]: new TypeError("fetch failed") })],
            ["bad_redirect", fakeTikTok({ [video]: redirect("https://example.com/login") })],
        ];
        for (const [reason, tiktok] of cases) {
            const result = await extractTikTokPost(video, { fetch: tiktok.fetch });
            expect(result, reason).to.deep.equal({
                platform: "TikTok", url: video, status: "unavailable", reason,
                locationTag: null, caption: null, pinText: null,
            });
        }
    });

    it("gives up after a redirect loop", async function () {
        const tiktok = fakeTikTok({
            "https://vm.tiktok.com/a": redirect("https://vm.tiktok.com/b"),
            "https://vm.tiktok.com/b": redirect("https://vm.tiktok.com/a"),
        });
        const result = await extractTikTokPost("https://vm.tiktok.com/a", { fetch: tiktok.fetch });

        expect(result.reason).to.equal("bad_redirect");
        expect(tiktok.calls).to.have.length(MAX_REDIRECTS + 1);
    });

    it("times out when TikTok doesn't answer", async function () {
        const hanging = (url, { signal }) => new Promise((resolve, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason));
        });
        const result = await extractTikTokPost("https://www.tiktok.com/@slow/video/1", { fetch: hanging, timeoutMs: 20 });

        expect(result).to.include({ status: "unavailable", reason: "timeout" });
    });

    it("does not call TikTok for a link it can't parse", async function () {
        const tiktok = fakeTikTok({});
        const result = await extractTikTokPost("https://www.instagram.com/p/abc", { fetch: tiktok.fetch });

        expect(result).to.include({ status: "unavailable", reason: "invalid_url" });
        expect(tiktok.calls).to.have.length(0);
    });

    it("accepts TikTok video and short links only", function () {
        const accepted = [
            "https://www.tiktok.com/@a.b_c/video/123?is_from_webapp=1",
            "https://tiktok.com/@x/video/1",
            "http://m.tiktok.com/@x/video/1/",
            "https://vm.tiktok.com/ZMabc123/",
            "https://vt.tiktok.com/ZS123",
            "https://www.tiktok.com/t/ZT123/",
        ];
        const rejected = [
            "https://www.tiktok.com/@x",
            "https://www.instagram.com/p/abc",
            "https://tiktok.com.evil.com/@x/video/1",
            "ftp://www.tiktok.com/@x/video/1",
            "https://user:pw@www.tiktok.com/@x/video/1",
            "https://www.tiktok.com:8443/@x/video/1",
            "not a link",
        ];
        for (const url of accepted) expect(parseTikTokUrl(url), url).to.not.equal(null);
        for (const url of rejected) expect(parseTikTokUrl(url), url).to.equal(null);
        expect(parseTikTokUrl(accepted[0]).url).to.equal("https://www.tiktok.com/@a.b_c/video/123");
    });
});

describe("POST /api/links/extract", function () {
    const realFetch = globalThis.fetch;
    afterEach(function () {
        globalThis.fetch = realFetch;
    });

    const extract = (body) => request.execute(app).post("/api/links/extract").set(authHeader()).send(body);

    it("returns the extraction for a TikTok link", async function () {
        globalThis.fetch = fakeTikTok({ [barLola.url]: pageFor(barLola) }).fetch;
        const response = await extract({ url: `  ${barLola.url}  ` });

        expect(response.status).to.equal(200);
        expect(response.body).to.include({ status: "ok", url: barLola.url });
        expect(response.body.locationTag).to.include({ name: "Bar Lola", address: "346 W 46th St, New York, NY 10036, USA" });
    });

    it("returns 200 with status unavailable when TikTok fails, so the page can offer manual search", async function () {
        globalThis.fetch = fakeTikTok({}).fetch;
        const response = await extract({ url: "https://www.tiktok.com/@gone/video/1" });

        expect(response.status).to.equal(200);
        expect(response.body).to.include({ status: "unavailable", reason: "http" });
    });

    it("rejects a missing or non-TikTok link with 400 and doesn't call TikTok", async function () {
        const tiktok = fakeTikTok({});
        globalThis.fetch = tiktok.fetch;
        for (const body of [{}, { url: 5 }, { url: "   " }, { url: "https://www.instagram.com/p/abc" }]) {
            const response = await extract(body);
            expect(response.status, JSON.stringify(body)).to.equal(400);
            expect(response.body.error).to.be.a("string");
        }
        expect(tiktok.calls).to.have.length(0);
    });
});