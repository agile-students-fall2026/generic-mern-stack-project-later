const { expect } = require("chai");
const { PlacesError } = require("../logic/googlePlaces");
const { CITY_RADIUS_M } = require("../logic/linkLookup");
const { searchCityWithPlaces } = require("../logic/citySearch");

const paris = {
  id: "c_paris",
  name: "Paris",
  country: "France",
  coordinates: { lat: 48.8566, lng: 2.3522 },
};

function place(name, extra = {}) {
  return {
    id: extra.id || "ChIJseptime",
    displayName: name,
    formattedAddress: "80 Rue de Charonne, Paris",
    location: { latitude: 48.8533, longitude: 2.3807 },
    addressComponents: [{ longText: "Bastille", types: ["neighborhood"] }],
    primaryType: "restaurant",
    ...extra,
  };
}

describe("manual city search", function () {
  it("biases Text Search to the chosen city and returns the row the page already renders", async function () {
    const calls = [];
    const catalog = [];
    const rows = await searchCityWithPlaces(paris, "  Septime ", {
      places: catalog,
      async searchText(textQuery, options) {
        calls.push({ textQuery, locationBias: options.locationBias });
        return { places: [place("Septime")] };
      },
    });

    expect(calls).to.deep.equal([{
      textQuery: "Septime",
      locationBias: {
        circle: {
          center: { latitude: 48.8566, longitude: 2.3522 },
          radius: CITY_RADIUS_M,
        },
      },
    }]);
    expect(rows).to.deep.equal([{
      placeId: "ChIJseptime",
      name: "Septime",
      subtitle: "Food - Bastille",
      categoryId: "food",
      categoryLabel: "Food",
      neighborhood: "Bastille",
      photoUrl: "",
      bestMatch: false,
    }]);
    // Confirm can load this id. The formatted address was not kept.
    expect(catalog).to.have.length(1);
    expect(catalog[0].formattedAddress).to.equal(undefined);
    expect(catalog[0].coordinates).to.deep.equal({ lat: 48.8533, lng: 2.3807 });
  });

  it("does not call Google for a blank box and does not add a second copy of the same place", async function () {
    let calls = 0;
    const catalog = [];
    const searchText = async () => {
      calls += 1;
      return { places: [place("Septime")] };
    };

    const blank = await searchCityWithPlaces(paris, "   ", { places: catalog, searchText });
    await searchCityWithPlaces(paris, "Septime", { places: catalog, searchText });
    await searchCityWithPlaces(paris, "Septime", { places: catalog, searchText });

    expect(blank).to.deep.equal([]);
    expect(calls).to.equal(2);
    expect(catalog).to.have.length(1);
  });

  it("returns an empty list when Text Search has no places", async function () {
    const rows = await searchCityWithPlaces(paris, "zzzz", {
      places: [],
      async searchText() {
        return { places: [] };
      },
    });
    expect(rows).to.deep.equal([]);
  });

  it("refuses a city with no center instead of searching the whole world", async function () {
    let called = false;
    try {
      await searchCityWithPlaces({ id: "c_x", name: "Nowhere" }, "Septime", {
        async searchText() {
          called = true;
          return { places: [] };
        },
      });
      expect.fail("missing center should throw");
    } catch (err) {
      expect(err.reason).to.equal("no_center");
    }
    expect(called).to.equal(false);
  });

  it("lets a Places timeout reach the route without saving a place", async function () {
    const catalog = [];
    try {
      await searchCityWithPlaces(paris, "Septime", {
        places: catalog,
        async searchText() {
          throw new PlacesError("The place search took too long.", { reason: "timeout" });
        },
      });
      expect.fail("timeout should throw");
    } catch (err) {
      expect(err.reason).to.equal("timeout");
      expect(err.message).to.not.include("key");
    }
    expect(catalog).to.deep.equal([]);
  });
});
