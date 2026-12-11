import { describe, expect, it } from "vitest";

import {
  buildPlaceQuery,
  distanceKm,
  formatDistance,
  googleMapsDirectionsUrl,
  googleMapsSearchUrl,
  placeFromApi,
} from "../lib/salud/places";

describe("buildPlaceQuery", () => {
  it("combines food, category and manual area in Spanish", () => {
    expect(buildPlaceQuery({ food: "lentejas", category: "supermarket", area: "Guadalajara" }, "es")).toBe(
      "lentejas supermercado en Guadalajara",
    );
  });

  it("falls back to a default category when nothing is given", () => {
    expect(buildPlaceQuery({}, "en")).toBe("supermarket");
    expect(buildPlaceQuery({ area: "Antioquia" }, "es")).toBe("supermercado en Antioquia");
  });

  it("does not duplicate specialty wording around a specific food", () => {
    expect(buildPlaceQuery({ food: "queso", category: "specialty" }, "es")).toBe("queso");
  });
});

describe("placeFromApi", () => {
  it("maps a FieldMask-limited place and drops unnamed rows", () => {
    const mapped = placeFromApi({
      id: "abc",
      displayName: { text: "Mercado Central" },
      formattedAddress: "Calle 1, Ciudad",
      primaryType: "supermarket",
      location: { latitude: 20.67, longitude: -103.35 },
      rating: 4.5,
      userRatingCount: 120,
      currentOpeningHours: { openNow: true },
      googleMapsUri: "https://maps.google.com/?cid=abc",
    });
    expect(mapped?.name).toBe("Mercado Central");
    expect(mapped?.openNow).toBe(true);
    expect(placeFromApi({ id: "x" })).toBeNull();
  });

  it("keeps missing data null instead of inventing it", () => {
    const mapped = placeFromApi({ displayName: { text: "Tienda" } });
    expect(mapped?.address).toBeNull();
    expect(mapped?.rating).toBeNull();
    expect(mapped?.openNow).toBeNull();
  });
});

describe("distance and links", () => {
  it("computes haversine distance and formats it", () => {
    const km = distanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 });
    expect(km).toBeCloseTo(111.19, 0);
    expect(formatDistance(0.42, "es")).toBe("420 m");
    expect(formatDistance(km, "en")).toBe("111 km");
    expect(formatDistance(null, "es")).toBeNull();
  });

  it("builds encoded Google Maps search and directions URLs", () => {
    expect(googleMapsSearchUrl("carnicería en Bogotá")).toContain("carnicer%C3%ADa%20en%20Bogot%C3%A1");
    const directions = googleMapsDirectionsUrl({ name: "Mercado", latitude: 4.6, longitude: -74.08 });
    expect(directions).toContain("destination=4.6%2C-74.08");
  });
});
