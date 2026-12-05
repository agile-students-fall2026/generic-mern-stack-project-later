const { expect } = require("chai");
const { ENDPOINT, FIELD_MASK, PAGE_SIZE, PlacesError, searchText } = require("../logic/googlePlaces");

const KEY = "test-places-key";

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function fakeFetch(handler) {
  const calls = [];
  const impl = async (url, init) => {
    const call = { url, init, body: JSON.parse(init.body) };
    calls.push(call);
    return handler(call);
  };
  impl.calls = calls;
  return impl;
}

describe("Places Text Search", function () {
  it("posts the S5 field mask, page size, language, and optional location bias", async function () {
    const fetch = fakeFetch(() => jsonResponse({
      places: [{
        id: "ChIJbar",
        displayName: { text: "Bar Lola" },
        formattedAddress: "346 W 46th St",
        location: { latitude: 40.76, longitude: -73.99 },
        addressComponents: [{ types: ["locality"], longText: "New York" }],
        types: ["restaurant"],
        primaryType: "restaurant",
        googleMapsUri: "https://maps.google.com/?cid=1",
      }],
    }));
    const bias = { circle: { center: { latitude: 40.7, longitude: -74 }, radius: 2000 } };

    const result = await searchText("Bar Lola", { fetch, apiKey: KEY, locationBias: bias });

    expect(fetch.calls).to.have.length(1);
    expect(fetch.calls[0].url).to.equal(ENDPOINT);
    expect(fetch.calls[0].init.method).to.equal("POST");
    expect(fetch.calls[0].init.headers["X-Goog-Api-Key"]).to.equal(KEY);
    expect(fetch.calls[0].init.headers["X-Goog-FieldMask"]).to.equal(FIELD_MASK);
    expect(fetch.calls[0].body).to.deep.equal({
      textQuery: "Bar Lola",
      pageSize: PAGE_SIZE,
      languageCode: "en",
      locationBias: bias,
    });
    expect(result.places[0]).to.include({
      id: "ChIJbar",
      displayName: "Bar Lola",
      primaryType: "restaurant",
    });
    expect(result.places[0].location).to.deep.equal({ latitude: 40.76, longitude: -73.99 });
  });

  it("omits location bias when the caller does not send one", async function () {
    const fetch = fakeFetch(() => jsonResponse({ places: [] }));
    await searchText("Ozakaya", { fetch, apiKey: KEY });
    expect(fetch.calls[0].body).to.not.have.property("locationBias");
  });

  it("does not call Google when the key or the query is missing", async function () {
    const fetch = fakeFetch(() => jsonResponse({}));
    try {
      await searchText("Bar Lola", { fetch, apiKey: "" });
      expect.fail("missing key should throw");
    } catch (err) {
      expect(err).to.be.instanceOf(PlacesError);
      expect(err.reason).to.equal("missing_key");
      expect(err.message).to.not.include(KEY);
    }
    try {
      await searchText("   ", { fetch, apiKey: KEY });
      expect.fail("blank query should throw");
    } catch (err) {
      expect(err.reason).to.equal("invalid");
    }
    expect(fetch.calls).to.have.length(0);
  });

  it("turns a Google error into a message that does not contain the key", async function () {
    const fetch = fakeFetch(() => jsonResponse({
      error: { message: `API key ${KEY} is not valid` },
    }, 403));

    try {
      await searchText("Bar Lola", { fetch, apiKey: KEY });
      expect.fail("http error should throw");
    } catch (err) {
      expect(err.reason).to.equal("http");
      expect(err.status).to.equal(403);
      expect(err.message).to.equal("The place search failed.");
      expect(err.detail).to.not.include(KEY);
    }
  });

  it("reports a timeout without calling it a failed match", async function () {
    const fetch = fakeFetch(() => {
      const err = new Error("The operation was aborted");
      err.name = "TimeoutError";
      throw err;
    });

    try {
      await searchText("Bar Lola", { fetch, apiKey: KEY });
      expect.fail("timeout should throw");
    } catch (err) {
      expect(err.reason).to.equal("timeout");
      expect(err.message).to.equal("The place search took too long.");
    }
  });
});
