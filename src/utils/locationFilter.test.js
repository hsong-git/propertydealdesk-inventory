import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { matchesSelection, normalizeMultiFilters, readFilterParams, selectedValues, writeFilterParams, filterMultiSelectOptions } from "./multiSelect.js";
import { buildLocationOptions, buildLocationCounts, canonicalLocationsForListing, matchesKeywordSearch, matchesLocationFilter, normalizeLocationDictionary } from "./locationFilter.js";
import { matchesCatalogueFilters, normalizeCatalogueIntent, offerForIntent, offerForFilters } from "./catalogueFilter.js";
import { topLocationsByCount } from "./locationFilter.js";

test("popular locations rank by descending count, use alphabetical ties and show at most ten", () => {
  const counts = new Map(Array.from({ length: 12 }, (_, i) => [`Area ${i + 1}`, i + 1]));
  counts.set("Zero", 0);
  const before = [...counts];
  const ranked = topLocationsByCount(counts);
  assert.equal(ranked.length, 10);
  assert.deepEqual(ranked.map(([, count]) => count), [12,11,10,9,8,7,6,5,4,3]);
  assert.deepEqual(topLocationsByCount(new Map([["Beta", 2], ["Alpha", 2], ["Empty", 0]])), [["Alpha", 2], ["Beta", 2]]);
  assert.deepEqual([...counts], before);
  assert.deepEqual(topLocationsByCount(), []);
});

test("All intent includes sale, rental and dual offers once and sorts on the displayed primary price", () => {
  const rent = { code: "WTL1", intent: "WTL", price: 2000, title: "Rent", location: "Klang" };
  const sale = { code: "WTS1", intent: "WTS", price: 500000, title: "Sale", location: "Klang" };
  const dual = { ...sale, code: "WTSL1", alternateIntent: "WTL", alternatePrice: 1800 };
  const items = [sale, rent, dual];
  const filter = intent => items.filter(item => matchesCatalogueFilters(item, { intent }, "all"));
  assert.deepEqual(filter(""), items);
  assert.deepEqual(filter("WTL"), [rent, dual]);
  assert.deepEqual(filter("WTS"), [sale, dual]);
  assert.deepEqual(offerForIntent(dual, ""), { intent: "WTS", price: 500000 });
  assert.deepEqual(offerForIntent(dual, "WTL"), { intent: "WTL", price: 1800 });
  assert.deepEqual([...filter("")].sort((a,b) => offerForIntent(a, "").price - offerForIntent(b, "").price), [rent, sale, dual]);
  assert.equal(matchesCatalogueFilters(sale, { intent: "", maxPrice: 3000 }, "all"), false);
  assert.equal(normalizeCatalogueIntent("All"), "");
  assert.equal(normalizeCatalogueIntent(undefined), "");
  assert.equal(normalizeCatalogueIntent("WTS"), "WTS");
  const keys = { intent: "intent" }, defaults = { intent: "" };
  assert.equal(writeFilterParams(defaults, keys, defaults).toString(), "");
  assert.equal(readFilterParams(new URLSearchParams("intent=WTL"), keys, defaults).intent, "WTL");
});

test("All price filtering matches either complete offer, including WTSL0001 at RM2200", () => {
  const dual = { code:"WTSL0001", intent:"WTS", price:789000, alternateIntent:"WTL", alternatePrice:2200, location:"Bandar Bukit Tinggi" };
  const filters = { intent:"", location:["Bukit Tinggi"], maxPrice:"2200" };
  assert.equal(matchesCatalogueFilters(dual,filters,"all"),true);
  assert.deepEqual(offerForFilters(dual,filters),{intent:"WTL",price:2200});
  assert.equal(matchesCatalogueFilters(dual,{...filters,maxPrice:"2199"},"all"),false);
  assert.equal(matchesCatalogueFilters(dual,{...filters,intent:"WTS"},"all"),false);
  assert.equal(matchesCatalogueFilters(dual,{...filters,intent:"WTL"},"all"),true);
  assert.equal(matchesCatalogueFilters(dual,{...filters,minPrice:"2200"},"all"),true);
  assert.equal(matchesCatalogueFilters(dual,{...filters,minPrice:"3000",maxPrice:"800000"},"all"),true);
  // The rental cannot satisfy the maximum while the sale satisfies the minimum.
  assert.equal(matchesCatalogueFilters(dual,{...filters,minPrice:"3000",maxPrice:"5000"},"all"),false);
  assert.deepEqual(offerForFilters(dual,{intent:""}),{intent:"WTS",price:789000});
  assert.deepEqual(offerForFilters(dual,{intent:"All",maxPrice:2200}),{intent:"WTL",price:2200});
  const rentalPrimary = {...dual,intent:"WTL",price:2200,alternateIntent:"WTS",alternatePrice:789000};
  assert.deepEqual(offerForFilters(rentalPrimary,{minPrice:700000}),{intent:"WTS",price:789000});
  for (const alternatePrice of [null,undefined,"",NaN,0]) {
    assert.equal(offerForFilters({...dual,alternatePrice},filters),null);
  }
  const rent = {intent:"WTL",price:2500,location:"Bukit Tinggi"};
  const matched = [dual,rent].filter(item=>matchesCatalogueFilters(item,{maxPrice:3000},"all"));
  assert.deepEqual(matched.sort((a,b)=>offerForFilters(a,{maxPrice:3000}).price-offerForFilters(b,{maxPrice:3000}).price),[dual,rent]);
});

test("catalogue cards and sorting use the price-filter-matched offer", () => {
  const home = readFileSync(new URL("../pages/HomePage.jsx",import.meta.url),"utf8");
  assert.match(home,/displayIntent=\{offerForFilters\(listing, filters\).intent\}/);
  assert.match(home,/offerForFilters\(a, filters\).price - offerForFilters\(b, filters\).price/);
  assert.match(home,/offerForFilters\(b, filters\).price - offerForFilters\(a, filters\).price/);
});

test("counted dropdowns hide zero and missing counts without affecting uncounted filters", () => {
  const options = ["Botanic", "Bukit Tinggi", "Klang", "Selected old location"];
  const counts = new Map([["Botanic", 2], ["Bukit Tinggi", 0], ["Klang", 5]]);
  assert.deepEqual(filterMultiSelectOptions(options, "", counts), ["Botanic", "Klang"]);
  assert.deepEqual(filterMultiSelectOptions(options, " BOTA ", counts), ["Botanic"]);
  assert.deepEqual(filterMultiSelectOptions(options, "tinggi", counts), []);
  assert.deepEqual(filterMultiSelectOptions(options, "", new Map()), []);
  assert.deepEqual(filterMultiSelectOptions(options), options);
  assert.deepEqual(filterMultiSelectOptions(options, "tinggi"), ["Bukit Tinggi"]);
});

test("location counts use aliases, count each listing once per area and support empty feeds", () => {
  const dictionary = [{ label: "Botanic", aliases: ["botanic", "jenaris"] }, { label: "Klang", aliases: ["klang"], broad: true }];
  const items = [{ location: "Botanic Jenaris Klang" }, { location: "Jenaris Klang" }, { location: "Unknown Place" }];
  const counts = buildLocationCounts(items, dictionary);
  assert.equal(counts.get("Botanic"), 2);
  assert.equal(counts.get("Klang"), 2);
  assert.equal(counts.get("Unknown Place"), 1);
  assert.equal(buildLocationCounts([], dictionary).size, 0);
  assert.equal(buildLocationCounts(undefined).size, 0);
});

test("location facets respect every other filter, alternate prices and inventory classification", () => {
  const items = [
    { code: "WTL1", intent: "WTL", price: 1600, propertyType: "Terrace", furnishing: "Full", bedrooms: 3, location: "Botanic Klang", featured: true },
    { code: "CMI2", intent: "WTS", price: 600000, alternateIntent: "WTL", alternatePrice: 1800, propertyType: "Terrace", furnishing: "Partial", bedrooms: 4, location: "Jenaris Klang", visibility: "unlisted" },
    { code: "WTS3", intent: "WTS", price: 500000, propertyType: "Condo", furnishing: "Full", bedrooms: 2, location: "Bukit Tinggi", featured: true },
    { code: "WTL4", intent: "WTL", price: 800, propertyType: "Room", furnishing: "Basic", bedrooms: 1, location: "Melawis Klang" },
  ];
  const dictionary = [{ label: "Botanic", aliases: ["botanic", "jenaris"] }, { label: "Klang", aliases: ["klang"], broad: true }];
  const defaults = { intent: "WTL", propertyType: [], furnishing: [], location: [], keyword: "", classification: "", bedrooms: "", minPrice: "", maxPrice: "" };
  const cases = [
    [{}, "all", ["WTL1", "CMI2", "WTL4"]],
    [{ intent: "WTS" }, "all", ["CMI2", "WTS3"]],
    [{ classification: "cmi" }, "all", ["CMI2"]],
    [{ classification: "smi" }, "all", ["WTL1", "WTL4"]],
    [{ minPrice: "1700", maxPrice: "2000" }, "all", ["CMI2"]],
    [{ maxPrice: "1700" }, "all", ["WTL1", "WTL4"]],
    [{ bedrooms: "4" }, "all", ["CMI2"]],
    [{ furnishing: ["Full"] }, "all", ["WTL1"]],
    [{ propertyType: ["Room"] }, "all", ["WTL4"]],
    [{ keyword: "Jenaris" }, "all", ["CMI2"]],
    [{}, "featured", ["WTL1", "CMI2", "WTL4"]],
    [{ keyword: "no matches" }, "all", []],
  ];
  for (const [overrides, mode, expected] of cases) {
    const filters = { ...defaults, ...overrides, location: ["Bukit Tinggi"] };
    const candidates = items.filter(item => matchesCatalogueFilters(item, filters, mode, dictionary, { ignoreLocation: true }));
    assert.deepEqual(candidates.map(item => item.code), expected, JSON.stringify(overrides));
    const counts = buildLocationCounts(candidates, dictionary);
    for (const location of buildLocationOptions(items, dictionary)) {
      const matching = items.filter(item => matchesCatalogueFilters(item, { ...filters, location: [location] }, mode, dictionary));
      assert.equal(counts.get(location) || 0, matching.length, `${JSON.stringify(overrides)} ${location}`);
    }
  }
  assert.equal(items.filter(item => matchesCatalogueFilters(item, { ...defaults, location: ["Botanic", "Klang"] }, "all", dictionary)).length, 3);
});

test("location options normalize duplicated raw Klang variants into one canonical option", () => {
  const options = buildLocationOptions([
    { location: "Klang" },
    { location: "Klang, Selangor" },
    { location: "Regency Condominium, Klang" },
  ]);

  assert.equal(options.filter((option) => option === "Klang").length, 1);
  assert.equal(options.includes("Klang, Selangor"), false);
  assert.equal(options.includes("Regency Condominium, Klang"), false);
});

test("location options sort canonical and fallback labels together alphabetically", () => {
  const dictionary = [
    { label: "Zebra Heights", aliases: ["zebra heights"] },
    { label: "Bandar Botanic", aliases: ["bandar botanic"] },
    { label: "Klang", aliases: ["klang"], broad: true },
  ];
  const listings = ["Zebra Heights", "Klang", "Bandar Botanic", "Alpha Gardens", "Klang"]
    .map((location) => ({ location }));
  assert.deepEqual(buildLocationOptions(listings, dictionary), ["Alpha Gardens", "Bandar Botanic", "Klang", "Zebra Heights"]);
});

test("canonical location selection matches aliases and combined raw locations", () => {
  const listing = {
    title: "Condominium Apartment at Huni Eco Ardence",
    location: "Setia Alam, Shah Alam, Bandar Baru Klang",
    description: "Near Sunsuria Forum",
  };

  assert.deepEqual(canonicalLocationsForListing(listing), ["Klang", "Setia Alam", "Shah Alam"]);
  assert.equal(matchesLocationFilter(listing, "Setia Alam"), true);
  assert.equal(matchesLocationFilter(listing, "Shah Alam"), true);
  assert.equal(matchesLocationFilter(listing, "Bukit Tinggi"), false);
});

test("keyword search still uses raw public location and listing text", () => {
  const listing = {
    code: "WTL0055",
    title: "Condominium Apartment at Huni Eco Ardence",
    propertyType: "Condominium / Apartment",
    location: "Setia Alam, Shah Alam, Bandar Baru Klang",
    description: "Public listing copy",
    features: ["Near Sunsuria Forum"],
  };

  assert.equal(matchesKeywordSearch(listing, "Eco Ardence"), true);
  assert.equal(matchesKeywordSearch(listing, "Bandar Baru Klang"), true);
  assert.equal(matchesKeywordSearch(listing, "Sunsuria"), true);
  assert.equal(matchesKeywordSearch(listing, "Taman Sentosa"), false);
});

test("unknown locations remain available as one cleaned fallback and still filter correctly", () => {
  const listing = {
    title: "Shop Office",
    location: "Desa Unique Heights, Somewhere (public display)",
    description: "",
  };
  const options = buildLocationOptions([listing]);

  assert.deepEqual(options, ["Desa Unique Heights, Somewhere"]);
  assert.equal(matchesLocationFilter(listing, "Desa Unique Heights, Somewhere"), true);
});

test("published location dictionary aliases drive options and matching when provided", () => {
  const dictionary = normalizeLocationDictionary({
    schema: "propertydealdesk-public-location-dictionary",
    schema_version: "1.0",
    locations: [
      { label: "Dictionary Heights", aliases: ["dh residence", "old dh"] },
      { label: "Klang", broad: true, aliases: ["klang"] },
    ],
  });
  const listing = {
    title: "Apartment at DH Residence",
    location: "Old DH, Klang",
    description: "",
  };

  assert.deepEqual(canonicalLocationsForListing(listing, dictionary), ["Dictionary Heights", "Klang"]);
  assert.deepEqual(buildLocationOptions([listing], dictionary), ["Dictionary Heights", "Klang"]);
  assert.equal(matchesLocationFilter(listing, "Dictionary Heights", dictionary), true);
});

test("invalid or absent dictionary falls back to built-in public aliases", () => {
  const listing = {
    title: "Apartment at Huni Eco Ardence",
    location: "Setia Alam",
    description: "",
  };

  assert.deepEqual(canonicalLocationsForListing(listing, { schema: "wrong", locations: [] }), ["Setia Alam"]);
});
test("multi-select filters accept legacy values and match any selected value", () => {
  assert.deepEqual(selectedValues("Full"), ["Full"]);
  assert.deepEqual(selectedValues(["Full", "Full", " Partial ", "", null]), ["Full", "Partial"]);
  assert.equal(matchesSelection("Basic", []), true);
  assert.equal(matchesSelection("Full", ["Full", "Partial"]), true);
  assert.equal(matchesSelection("Basic", ["Full", "Partial"]), false);
  assert.deepEqual(normalizeMultiFilters({ propertyType: "Terrace House", location: "Klang", furnishing: "" }), { propertyType: ["Terrace House"], location: ["Klang"], furnishing: [] });
});

test("shared searches round-trip multiple values without splitting location commas", () => {
  const keys = { propertyType: "type", location: "location", furnishing: "furnishing", intent: "intent" };
  const defaults = { propertyType: [], location: [], furnishing: [], intent: "WTL" };
  const filters = { ...defaults, propertyType: ["Terrace House", "Condominium/Apartment"], location: ["Klang, Selangor", "Setia Alam"], furnishing: ["Full", "Partial"], intent: "WTS" };
  const params = writeFilterParams(filters, keys, defaults);
  assert.deepEqual(params.getAll("location"), filters.location);
  assert.deepEqual(readFilterParams(new URLSearchParams(params.toString()), keys, defaults), filters);
  assert.equal(writeFilterParams(defaults, keys, defaults).toString(), "");
  const legacy = readFilterParams(new URLSearchParams("type=Terrace+House&location=Klang&furnishing=Full"), keys, defaults);
  assert.deepEqual(legacy, { ...defaults, propertyType: ["Terrace House"], location: ["Klang"], furnishing: ["Full"] });
});

test("multiple fields narrow results together and location selections retain alias matching", () => {
  const listings = [
    { propertyType: "Terrace House", furnishing: "Full", location: "Setia Alam, Shah Alam" },
    { propertyType: "Condominium/Apartment", furnishing: "Partial", location: "Klang, Selangor" },
    { propertyType: "Office Lot", furnishing: "Full", location: "Klang" },
    { propertyType: "Terrace House", furnishing: "Basic", location: "Klang" },
  ];
  const types = ["Terrace House", "Condominium/Apartment"];
  const locations = ["Klang", "Setia Alam"];
  const furnishing = ["Full", "Partial"];
  assert.deepEqual(listings.filter((listing) => matchesSelection(listing.propertyType, types)
    && locations.some((location) => matchesLocationFilter(listing, location))
    && matchesSelection(listing.furnishing, furnishing)), listings.slice(0, 2));
});
