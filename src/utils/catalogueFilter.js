import { matchesInventoryFilter } from "./listing.js";
import { matchesKeywordSearch, matchesLocationFilter } from "./locationFilter.js";
import { matchesSelection, selectedValues } from "./multiSelect.js";

export const normalizeCatalogueIntent = (intent) => ["WTL", "WTS"].includes(intent) ? intent : "";

export const offerForIntent = (listing, intent) => (
  !normalizeCatalogueIntent(intent) || listing.intent === intent
    ? { intent: listing.intent, price: listing.price }
    : listing.alternateIntent === intent
      ? { intent: listing.alternateIntent, price: listing.alternatePrice }
      : null
);

// Match both bounds against the same offer. With All selected, either the sale
// or rental offer can qualify; prefer the primary offer when both qualify.
export function offerForFilters(listing, filters = {}) {
  const intent = normalizeCatalogueIntent(filters.intent);
  const offers = [{ intent: listing.intent, price: listing.price }];
  if (listing.alternateIntent && listing.alternateIntent !== listing.intent) {
    offers.push({ intent: listing.alternateIntent, price: listing.alternatePrice });
  }
  return offers.find(offer => (!intent || offer.intent === intent)
    && ((!filters.minPrice && !filters.maxPrice)
      || (offer.price != null && offer.price !== "" && Number.isFinite(Number(offer.price)) && Number(offer.price) > 0
        && (!filters.minPrice || Number(offer.price) >= Number(filters.minPrice))
        && (!filters.maxPrice || Number(offer.price) <= Number(filters.maxPrice))))) || null;
}

export function matchesCatalogueFilters(item, filters, mode, dictionary, { ignoreLocation = false } = {}) {
  const offer = offerForFilters(item, filters);
  const locations = selectedValues(filters.location);
  return matchesInventoryFilter(item, filters.classification)
    && matchesKeywordSearch(item, filters.keyword)
    && Boolean(offer)
    && matchesSelection(item.propertyType, filters.propertyType)
    && (ignoreLocation || !locations.length || locations.some(location => matchesLocationFilter(item, location, dictionary)))
    && (!filters.bedrooms || Number(item.bedrooms || 0) >= Number(filters.bedrooms))
    && matchesSelection(item.furnishing, filters.furnishing);
}
