import { campaignUrl } from "./trafficAttribution.js";
import { CATALOGUE_ORIGIN } from "../config/catalogueSite.js";

export function tenantEligibilityDescription(listing) {
  const copy = String(listing.postingCopy || "");
  if (listing.acceptAllRaces === false || (listing.acceptAllRaces == null && /Tenant eligibility\*?:\s*(?:Selective tenant profile requirements\.|Prefer locals and selective tenant profile only\.)/i.test(copy))) return "Prefer locals and selective tenant profile only.";
  if (listing.acceptAllRaces === true || (listing.acceptAllRaces == null && /Tenant eligibility\*?:\s*All suitable tenants are welcome\./i.test(copy))) return "All suitable tenants are welcome.";
  return "Subject to the owner’s review of the tenant profile.";
}

export function tenantEligibilitySummary(listing) {
  if (![listing.intent, listing.alternateIntent].includes("WTL")) return null;
  const description = tenantEligibilityDescription(listing);
  if (description === "All suitable tenants are welcome.") return "All suitable tenants welcome";
  if (description === "Prefer locals and selective tenant profile only.") return "Locals preferred · selective profile";
  return "Subject to owner review";
}

export function tenantEligibilityTone(listing) {
  const description = tenantEligibilityDescription(listing);
  if (description === "All suitable tenants are welcome.") return "welcome";
  if (description === "Prefer locals and selective tenant profile only.") return "selective";
  return "review";
}

export const normalizeInventoryFilter = (value) => ["smi", "cmi"].includes(value) ? value : "";
export const matchesInventoryFilter = (listing, value) => {
  const filter = normalizeInventoryFilter(value);
  return !filter || (listing.visibility === "unlisted" ? "cmi" : "smi") === filter;
};

// New public shares use the preferred domain for both inventory classifications.
export const listingPublicOrigin = () => "https://www.myeviv.com";

export const formatPrice = (value, intent) => {
  if (!value) return "Price on request";
  const suffix = intent === "WTL" ? " / month" : "";
  return `RM ${Number(value).toLocaleString("en-MY")}${suffix}`;
};

export const formatDate = (value) => new Intl.DateTimeFormat("en-MY", {
  day: "numeric",
  month: "short",
  year: "numeric",
}).format(new Date(value));

export const formatDateTime = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "timestamp unavailable";
  return new Intl.DateTimeFormat("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kuala_Lumpur",
  }).format(date);
};

export const recentActivityTime = (listing) => (
  Date.parse(listing.listedAt)
  || Date.parse(listing.createdAt)
  || Date.parse(listing.updatedAt)
  || 0
);

export const compareRecentlyUpdated = (a, b) => {
  const updatedOrder = recentActivityTime(b) - recentActivityTime(a);
  if (updatedOrder) return updatedOrder;
  return String(a.code || "").localeCompare(String(b.code || ""));
};

export const intentLabels = {
  WTS: "Want to Sell",
  WTL: "Want to Let",
};

// Keep sale/rental ordering and prices independent of the offer used to open a page.
export function listingOffers(listing) {
  if (!listing) return [];
  return ["WTS", "WTL"].flatMap(intent => {
    if (listing.intent === intent) return [{ intent, price: listing.price }];
    if (listing.alternateIntent === intent) return [{ intent, price: listing.alternatePrice }];
    return [];
  });
}

export const enquiryText = (listing, displayName, { origin = CATALOGUE_ORIGIN, intent = listing.intent } = {}) => {
  const selectedIntent = [listing.intent, listing.alternateIntent].includes(intent) ? intent : listing.intent;
  const action = selectedIntent === "WTL" ? "renting" : "this property";
  const url = new URL(listingDetailUrl(listing, origin));
  if (["WTL", "WTS"].includes(selectedIntent)) url.searchParams.set("intent", selectedIntent);
  return `Hi ${displayName}, I am interested in listing ${listing.displayCode || listing.code}, ${listing.title} at ${listing.location}. Could you share the latest availability and details for ${action}?\n\nListing details:\n${url.toString()}`;
};

export const photoDownloadRequestText = (listing, displayName) => [
  `Hi ${displayName}, PM for photos.`,
  "",
  `Property code: ${listing.displayCode || listing.code}`,
  `Title: ${listing.title}`,
  `Location: ${listing.location}`,
  `Price: ${formatPrice(listing.price, listing.intent)}`,
].join("\n");

export const whatsappUrl = (number, message) => `https://wa.me/${number}?text=${encodeURIComponent(message)}`;

export const listingDetailUrl = (listing, origin = listingPublicOrigin(listing)) => `${origin}/property/${listing.slug}`;
export function compareNewlyAdded(a, b) {
  const time = item => { const value = Date.parse(item.createdAt || item.listedAt || ""); return Number.isFinite(value) ? value : 0; };
  return time(b) - time(a) || String(b.code || "").localeCompare(String(a.code || ""), "en", { numeric:true });
}

export const SOCIAL_PREVIEW_REVISION = "8";

const shareVersion = (listing) => String(listing.inventoryVersion || listing.updatedAt || "").trim();

export const listingShortUrl = (listing, origin = listingPublicOrigin(listing)) => {
  const baseUrl = `${origin}/i/${String(listing.code || "").toUpperCase()}`;
  const needsVersionedPreview = listing.visibility === "unlisted" || Boolean(listing.adPage);
  const version = needsVersionedPreview ? shareVersion(listing) : "";
  if (!version) return baseUrl;
  const query = new URLSearchParams({ v: version, preview: SOCIAL_PREVIEW_REVISION });
  return `${baseUrl}?${query.toString()}`;
};

// Social crawlers key their cached attachment to og:url. Give every published
// inventory snapshot a fresh object URL even when the user-facing short link
// stays clean (or only carries the opaque attribution token). This prevents a
// previously failed/missing scrape from being reused when Facebook publishes a
// post after showing the newly scraped preview in the composer.
export const listingPreviewObjectUrl = (listing, origin = listingPublicOrigin(listing)) => {
  const baseUrl = `${origin}/i/${String(listing.code || "").toUpperCase()}`;
  const version = shareVersion(listing);
  if (!version) return baseUrl;
  const query = new URLSearchParams({ v: version, preview: SOCIAL_PREVIEW_REVISION });
  return `${baseUrl}?${query.toString()}`;
};

const supplyIntents = new Set(["WTS", "WTL"]);

const postingHosts = new Set(["property.myeviv.com", "scmi.myeviv.com", "www.myeviv.com"]);

export const postingFootnoteOrigin = (locationRef = globalThis.location) => {
  const hostname = String(locationRef?.hostname || "").trim().toLowerCase();
  return hostname === "scmi.myeviv.com" ? "https://www.myeviv.com" : postingHosts.has(hostname) ? `https://${hostname}` : CATALOGUE_ORIGIN;
};

export const postingFootnoteUrl = (listing, origin = postingFootnoteOrigin()) => {
  const intent = String(listing.intent || "").toUpperCase();
  const destination = supplyIntents.has(intent)
    ? `${origin}/i/${String(listing.code || "").toUpperCase()}`
    : origin;
  const url = new URL(destination);
  url.searchParams.set("src", "c1");
  return url.toString();
};

export const postingShortLinkFootnote = (listing) => [
  "🤝 Co-broke welcome",
  "🏠 Listing details & photos:",
  postingFootnoteUrl(listing),
].join("\n");

export const withPostingShortLinkFootnote = (text, listing) => {
  const standardFootnotePattern = new RegExp(
    String.raw`(?:\r?\n){0,3}(?:🤝\s*Co-broke welcome\s*(?:\r?\n))?🏠\s*(?:Download\s+)?Listing details & photos(?:\s+(?:from|in))?:\s*(?:\r?\n)\s*https:\/\/(?:property|scmi|www|agenttools)\.myeviv\.com(?:\/i\/[A-Z0-9_-]+)?\/?(?:\?[^\s]*)?`,
    "gi",
  );
  const cleaned = String(text || "").replace(standardFootnotePattern, "").trim();
  return [cleaned, postingShortLinkFootnote(listing)].filter(Boolean).join("\n\n");
};

export const postingText = (listing, profile) => {
  const baseCode = String(listing.code || "").replace(/^(?:CMI-)+/, "");
  const displayCode = `${listing.visibility === "unlisted" ? "CMI-" : ""}${baseCode}`;
  if (listing.postingCopy) {
    const escapedCode = baseCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const copy = escapedCode
      ? listing.postingCopy.replace(new RegExp(`(?<![A-Za-z0-9_/-])(?:CMI-)*${escapedCode}(?![A-Za-z0-9_-])`, "g"), displayCode)
      : listing.postingCopy;
    return withPostingShortLinkFootnote(copy, listing);
  }

  const facts = [
    listing.propertyType && `Property type: ${listing.propertyType}`,
    listing.unitType && `Unit type: ${listing.unitType}`,
    Number.isFinite(listing.bedrooms) && `Bedrooms: ${listing.bedrooms}`,
    Number.isFinite(listing.bathrooms) && `Bathrooms: ${listing.bathrooms}`,
    listing.builtUpSqFt && `Built-up: ${Number(listing.builtUpSqFt).toLocaleString("en-MY")} sq ft`,
    listing.landSize && `Land size: ${listing.landSize}`,
    listing.furnishing && `Furnishing: ${listing.furnishing}`,
    listing.facing && `Facing: ${listing.facing}`,
  ].filter(Boolean);
  const features = (listing.features || []).filter(Boolean);
  return withPostingShortLinkFootnote([
    `${listing.intent} | ${displayCode}`,
    listing.title,
    `Location: ${listing.location}`,
    `Price: ${formatPrice(listing.price, listing.intent)}`,
    "",
    ...facts,
    ...(listing.description ? ["", listing.description] : []),
    ...(features.length ? ["", "Features:", ...features.map((item) => `- ${item}`)] : []),
    "",
    `Contact ${profile.displayName}`,
    `WhatsApp: ${profile.phoneDisplay}`,
  ].join("\n").trim(), listing);
};

export async function shareListing(listing) {
  const url = campaignUrl(listingShortUrl(listing), { source: "catalogue_share", medium: "share", campaign: "listing_share" });
  const data = { title: `${listing.displayCode || listing.code} · ${listing.title}`, text: `${listing.title} at ${listing.location}`, url };
  if (navigator.share) return navigator.share(data);
  await navigator.clipboard.writeText(url);
  return "copied";
}
