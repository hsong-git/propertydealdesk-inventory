import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { enquiryText, shareListing, whatsappUrl } from "../src/utils/listing.js";
import { anonymousBrowserLabel } from "../src/utils/anonymousBrowser.js";
import { listingMediaLinks, initialListingGallery } from "../src/utils/listingMedia.js";
import { requirementPropertyMessageLines } from "../src/data/requirementContract.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("deposits step requires an explicit agreement checkbox, not Yes No tiles", () => {
  const page = fs.readFileSync(path.join(projectRoot, "src/pages/RequirementPage.jsx"), "utf8");
  assert.match(page, /type="checkbox" required checked=\{form\.requirements\.depositAgreement === "Yes"\}/);
  assert.match(page, /event\.target\.checked \? "Yes" : ""/);
  assert.match(page, /step === 4 && form\.intent === "rent" && form\.requirements\.depositAgreement !== "Yes"/);
  assert.doesNotMatch(page, /<ChoiceTiles label="Are you agreeable\?"/);
});

test("listing agent is hidden initially and revealed only by the intent badge", () => {
  const page = fs.readFileSync(path.join(projectRoot, "src/pages/PropertyPage.jsx"), "utf8");
  assert.match(page, /\[agentNameVisible, setAgentNameVisible\] = useState\(false\)/);
  assert.match(page, /setAgentNameVisible\(false\)/);
  assert.match(page, /listing\.cmiAgentName && agentNameVisible \? <small id="detail-listing-agent"/);
  assert.match(page, /aria-expanded=\{agentNameVisible\} aria-controls="detail-listing-agent" onClick=\{\(\) => setAgentNameVisible\(visible => !visible\)\}/);
});

test("Room enquiry UI skips storeys in the picker, next-step guard, review and messages", () => {
  const page = fs.readFileSync(path.join(projectRoot,"src/pages/RequirementPage.jsx"),"utf8");
  const picker = fs.readFileSync(path.join(projectRoot,"src/components/RequirementPropertyTypes.jsx"),"utf8");
  assert.match(picker,/requirementHasStoreys\(choice.propertyType\) \? <section/);
  assert.match(page,/requirementPropertyChoices\(form.requirements\)\.some\(choice => requirementNeedsStoreys\(choice.propertyType\)/);
  assert.match(page,/key !== "storeys" \|\| requirementHasStoreys\(values.propertyType\)/);
  assert.match(page,/requirements.storeys = requirements.hasStoreys \? \(current.requirements.storeys \|\| 1\) : null/);
  assert.deepEqual(requirementPropertyMessageLines({ propertyTypes: [{ propertyType: "Room", storeys: null }] }), ["*Property type:* Room"]);
});

test("enquiry messages include the catalogue listing URL and selected offer intent", () => {
  for (const origin of ["https://property.myeviv.com", "https://scmi.myeviv.com"]) {
    for (const visibility of ["public", "unlisted"]) {
      const listing = {code:"WTSL0008",displayCode:visibility === "unlisted" ? "CMI-WTSL0008" : "WTSL0008",slug:"sample-house",title:"House & garden",location:"Bandar Botanic",intent:"WTL",alternateIntent:"WTS",visibility};
      for (const intent of ["WTL", "WTS"]) {
        const message = enquiryText(listing,"HS Ong",{origin,intent});
        const url = new URL(message.split("\n").at(-1));
        assert.equal(url.origin,origin);
        assert.equal(url.pathname,"/property/sample-house");
        assert.equal(url.searchParams.get("intent"),intent);
        assert.ok(message.includes(listing.displayCode));
        assert.equal(new URL(whatsappUrl("60163132865",message)).searchParams.get("text"),message);
      }
      assert.match(enquiryText(listing,"HS Ong"),/https:\/\/property\.myeviv\.com\/property\/sample-house\?intent=WTL$/);
      assert.match(enquiryText(listing,"HS Ong",{origin,intent:"invalid"}),/\?intent=WTL$/);
    }
  }
  const card = fs.readFileSync(path.join(projectRoot,"src/components/PropertyCard.jsx"),"utf8");
  const detail = fs.readFileSync(path.join(projectRoot,"src/pages/PropertyPage.jsx"),"utf8");
  assert.match(card,/enquiryText\(listing, agentProfile.displayName, \{ intent: displayedIntent \}\)/);
  assert.match(detail,/enquiryText\(listing, agentProfile.displayName, \{ intent: displayIntent \}\)/);
});

test("all three admin detail pages have a direct return to administration", () => {
  const component = fs.readFileSync(path.join(projectRoot,"src/components/AdminBackLink.jsx"),"utf8");
  assert.match(component,/to="\/admin"/);
  assert.match(component,/Back to Administration/);
  assert.doesNotMatch(component,/navigate\(-1\)|history\.back/);
  for (const page of ["AnalyticsAdminPage", "RequirementsAdminPage", "PhotoDownloadsAdminPage"]) {
    const source = fs.readFileSync(path.join(projectRoot,`src/pages/${page}.jsx`),"utf8");
    assert.match(source,/<AdminBackLink \/>/);
  }
});

test("SMI and CMI cards only link to existing media and preserve intent", () => {
  for (const inventoryKind of ["SMI", "CMI"]) {
    const listing = { inventoryKind, layouts: ["layout.webp"], videos: ["video.mp4"] };
    assert.deepEqual(listingMediaLinks(listing, "/property/unit?intent=WTL").map(({ href }) => href), ["/property/unit?intent=WTL&media=layout", "/property/unit?intent=WTL&media=videos"]);
    assert.equal(initialListingGallery(listing, "layout"), "layout");
    assert.equal(initialListingGallery(listing, "videos"), "videos");
  }
  assert.deepEqual(listingMediaLinks({}, "/property/unit"), []);
  assert.equal(listingMediaLinks({ videos: ["video.mp4"] }, "/property/unit")[0].href, "/property/unit?media=videos");
  assert.equal(initialListingGallery({}, "layout"), "photos");
  assert.equal(initialListingGallery({ layouts: ["layout.webp"] }, "videos"), "photos");
  assert.equal(initialListingGallery({}, "unknown"), "photos");
});

test("photo and video switches sit below the main picture and above thumbnails", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "PropertyPage.jsx"), "utf8");
  assert.ok(source.indexOf('gallery-main') < source.indexOf('className="gallery-video-controls"'));
  assert.ok(source.indexOf('className="gallery-video-controls"') < source.indexOf('className="gallery-thumbnails"'));
  const controls = source.slice(source.indexOf('aria-label={tSite("Property media")}'), source.indexOf('aria-label={tSite("Choose video")}'));
  assert.ok(controls.indexOf('tSite("Photos")') < controls.indexOf('tSite("Layout")'));
  assert.ok(controls.indexOf('tSite("Layout")') < controls.indexOf('tSite("Videos")'));
});

test("detail-page photos preserve their complete image while reserving stable gallery space", () => {
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.match(css, /\.gallery-main \{[^}]*min-height: 280px;[^}]*aspect-ratio: 16\/10;/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.gallery-main \{ min-height: 0; \}/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.detail-layout, \.detail-main, \.gallery, \.gallery-main, \.gallery-thumbnails \{ width: 100%; \}/);
  assert.match(css, /\.gallery-open \{[^}]*height: 100%;[^}]*position: absolute;/);
  assert.match(css, /\.gallery-open \.watermarked-image \{ width: 100%; height: 100%; position: absolute; inset: 0; \}/);
  assert.match(css, /\.gallery-open \.watermarked-image > img \{ width: 100%; height: 100%; object-fit: contain; object-position: center; \}/);
  assert.match(css, /\.gallery-open:hover \.watermarked-image > img \{ transform: none; \}/);
});

test("anonymous audit IDs are readable and distinguish browser activity", () => {
  assert.equal(anonymousBrowserLabel("a7".repeat(32)), "ANON-A7A7A7A7A7A7A7A7");
  assert.equal(anonymousBrowserLabel(null), "—");
  assert.equal(anonymousBrowserLabel("invalid"), "—");
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "PhotoDownloadsAdminPage.jsx"), "utf8");
  assert.match(source, /groupPhotoAudit\(state.events, sort\)/);
  assert.match(source, /anonymousBrowserLabel\(group.browserId\)/);
  assert.match(source, /<details className="photo-audit-group"/);
  assert.match(source, /useState\("latest"\)/);
  assert.match(source, /may belong to different browsers/);
});

test("property page does not render a separate Copy short link action", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "PropertyPage.jsx"), "utf8");
  assert.doesNotMatch(source, /Copy short link|Short link copied|onCopyShortLink|shortLinkCopied/);
  assert.match(source, /Share property/);
});

test("analytics top listings explain metrics and preview the main photo", () => {
  const page = fs.readFileSync(path.join(projectRoot, "src", "pages", "AnalyticsAdminPage.jsx"), "utf8");
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.match(page, /Views count every detail-page view\. Sessions count distinct browser-tab sessions\./);
  assert.match(page, /const photo = listing\?\.photos\?\.\[0\]/);
  assert.match(page, /className="analytics-listing-tooltip"/);
  assert.match(css, /\.analytics-listing-preview:hover \.analytics-listing-tooltip, \.analytics-listing-preview:focus-within \.analytics-listing-tooltip/);
});

test("analytics reports all four discreet posting sources", () => {
  const page = fs.readFileSync(path.join(projectRoot, "src", "pages", "AnalyticsAdminPage.jsx"), "utf8");
  assert.match(page, /Tracked posting links/);
  assert.match(page, /\["whatsapp", "facebook", "iproperty", "mudah"\]/);
  assert.match(page, /filtered\.postingTracking/);
  assert.match(page, /PostingSourceChart/);
  assert.match(page, /filtered\.postingDaily/);
  assert.doesNotMatch(page, /CloudflareReferrersReport/);
  assert.match(page, /listingSourceBreakdown\(sources\)/);
  assert.match(page, /source\.postingCode/);
  assert.match(page, /aria-label=\{`Traffic sources for \$\{row\.listing_code\}`\}/);
  assert.match(page, /<details className="analytics-interest-sources"><summary>Interest &amp; leads<\/summary>/);
  assert.ok(page.indexOf('<table aria-label={`Traffic sources for') < page.indexOf('<details className="analytics-interest-sources">'));
});

test("legacy ZIP photo downloads are no longer rendered", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "PropertyPage.jsx"), "utf8");
  assert.doesNotMatch(source, /PhotoDownloadButton/);
  assert.doesNotMatch(source, /photoDownloadsEnabled/);
});

test("posting chart lines use distinct contrasting colors and matching legend patterns", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src/components/PostingSourceChart.jsx"), "utf8");
  const colors = [...source.matchAll(/color: "(#[0-9A-F]{6})"/g)].map(match => match[1]);
  assert.deepEqual(colors, ["#0057B8", "#C84B00", "#007A3D", "#8A2BE2"]);
  assert.equal(new Set(colors).size,4);
  for (const color of colors) {
    const channels = color.slice(1).match(/../g).map(hex => parseInt(hex,16)/255).map(c => c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
    const luminance = channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
    assert.ok(1.05/(luminance+0.05)>=3,`${color} should contrast with the white chart background`);
  }
  assert.equal((source.match(/stroke=\{s.color\}/g)||[]).length,2);
  assert.equal((source.match(/strokeDasharray=\{s.dash\}/g)||[]).length,2);
  assert.match(source,/dash: "8 6"/);
});

test("photo sharing audit links SMI codes and shortens browser details", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "PhotoDownloadsAdminPage.jsx"), "utf8");
  assert.match(source, /href=\{`\/i\/\$\{encodeURIComponent\(String\(event\.listing_code/);
  assert.match(source, /function browserLabel\(userAgent\)/);
  assert.match(source, /const os = \/Android/);
  assert.match(source, /function shareMethodLabel\(method\)/);
  assert.match(source, /shareMethodLabel\(event\.share_client\)/);
  assert.match(source, /className="browser-detail"/);
});

test("both legacy admin links open the shared administration landing page", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "App.jsx"), "utf8");
  assert.match(source, /path="admin" element=\{<AdminLandingPage \/>\}/);
  assert.match(source, /path="admin\/inquiries" element=\{<AdminLandingPage \/>\}/);
  assert.match(source, /path="admin\/photo-downloads" element=\{<AdminLandingPage \/>\}/);
  assert.match(source, /path="admin\/inquiries\/manage" element=\{<RequirementsAdminPage \/>\}/);
  assert.match(source, /path="admin\/photo-downloads\/audit" element=\{<PhotoDownloadsAdminPage \/>\}/);
});

test("selected photo sharing is enabled unless explicitly disabled", () => {
  const page = fs.readFileSync(path.join(projectRoot, "src", "pages", "PropertyPage.jsx"), "utf8");
  const sharing = fs.readFileSync(path.join(projectRoot, "src", "components", "ShareSelectedPhotosButton.jsx"), "utf8");
  const styles = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.match(page, /VITE_ENABLE_PHOTO_SHARING !== "false"/);
  assert.match(page, /activeGallery === "photos" && photoSharingEnabled && galleryPhotos\.length > 0/);
  assert.match(sharing, /createWatermarkedJpegFile/);
  assert.match(sharing, /WhatsApp App/);
  assert.match(sharing, /WhatsApp Web/);
  assert.match(sharing, /Download selected photos/);
  assert.match(sharing, /hasSelection \? "primary is-ready" : "secondary"/);
  assert.match(sharing, /photo-share-trigger-icon/);
  assert.match(styles, /\.selected-photo-share \{[^}]*justify-content: flex-end;[^}]*gap: 8px;/);
  assert.ok(sharing.indexOf('role="alert"') < sharing.indexOf('className={`button photo-share-trigger'));
  assert.match(sharing, /current\.error === "Select at least one photo first\."/);
  assert.match(sharing, /Open WhatsApp after downloading/);
  assert.match(sharing, /attach the downloaded JPG photos separately/);
  assert.doesNotMatch(sharing, /photo-share\/session|state\.name|state\.email|state\.contactNumber|stage: "register"/);
  assert.match(sharing, /credentials: "same-origin"/);
  assert.match(sharing, /No personal details required/);
  assert.ok(sharing.indexOf('await recordShare("native");') < sharing.indexOf('await navigator.share({'));
  assert.doesNotMatch(sharing, /if \(error\?\.name === "AbortError"\) await recordShare\("native"\)/);
});

test("property cards expose a compact Copy posting action", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "components", "PropertyCard.jsx"), "utf8");
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.match(source, /postingText\(listing, agentProfile\)/);
  assert.match(source, /property-price-row/);
  assert.match(source, /copy-posting-control/);
  assert.match(source, /copy-posting-icon-button/);
  assert.match(source, /copy-posting-prompt/);
  assert.match(source, /tSite\("Copied"\)/);
  assert.match(source, /Copy posting/);
  assert.match(css, /\.property-price-row/);
  assert.match(css, /\.copy-posting-control/);
  assert.match(css, /\.copy-posting-icon-button/);
  assert.match(css, /\.copy-posting-prompt/);
  assert.match(css, /right: 38px/);
  assert.match(css, /width: 32px/);
});

test("intent pills are shown in listing headers and never cover catalogue or gallery photos", () => {
  const card = fs.readFileSync(path.join(projectRoot, "src", "components", "PropertyCard.jsx"), "utf8");
  const related = fs.readFileSync(path.join(projectRoot, "src", "components", "RelatedListings.jsx"), "utf8");
  const page = fs.readFileSync(path.join(projectRoot, "src", "pages", "PropertyPage.jsx"), "utf8");
  const staticCards = fs.readFileSync(path.join(projectRoot, "scripts", "catalogue-html.mjs"), "utf8");
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.doesNotMatch(card, /listing\.adPage \? null : <span className=\{`intent/);
  assert.doesNotMatch(related, /listing\.adPage \? null : <span className=\{`intent/);
  assert.doesNotMatch(page, /galleryPhotos\[activePhoto\] === listing\.adPage \? null : <span className=\{`intent/);
  assert.doesNotMatch(staticCards, /listing\.adPage \? "" : `<span class="intent/);
  assert.match(card, /property-reference[\s\S]{0,900}<span className=\{`intent/);
  assert.match(related, /property-reference[\s\S]{0,400}<span className=\{`intent/);
  const detailReference = page.split('<div className="property-reference">')[1].split('</div>')[0];
  assert.match(detailReference, /detail-intent-badges[\s\S]*<span key=\{offer.intent\} className=\{`intent/);
  assert.match(staticCards, /property-reference[\s\S]{0,300}<span class="intent/);
  assert.match(css, /\.property-photo \.watermarked-image\.is-ad-page > img \{ width: 100%; height: auto; object-fit: contain; \}/);
});

test("intent selection remains outside the collapsible mobile filter drawer", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "components", "CatalogueFilters.jsx"), "utf8");
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.ok(source.indexOf('className="filter-toggle-field persistent-intent-filter"') < source.indexOf("advanced-filter-shell"));
  assert.equal((source.match(/<legend>\{tSite\("Intent"\)\}<\/legend>/g) || []).length, 1);
  assert.match(css, /\.persistent-intent-filter \{[^}]*width: min\(100%,240px\);/);
  assert.ok(source.indexOf('className="primary-filter-toggles"') < source.indexOf("advanced-filter-shell"));
  assert.match(css, /\.primary-filter-toggles \{[^}]*display: flex;[^}]*flex-wrap: wrap;/);
  assert.match(css, /\.inventory-classification-field \{[^}]*width: min\(100%,264px\);/);
  assert.match(css, /\.inventory-classification-toggle button \{[^}]*flex: 1;[^}]*text-align: center;/);
});

test("homepage profile keeps a compact mobile action row", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "components", "ProfilePanel.jsx"), "utf8");
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.doesNotMatch(source, /mobile-browse-properties/);
  assert.doesNotMatch(source, /profile-requirement-link|Find me a property/);
  assert.match(source, /profile-name-card-icon[\s\S]*aria-label=\{tSite\("View Name Card"\)\}/);
  assert.match(css, /\.profile-panel:not\(\.expanded\) \{[^}]*grid-template-columns: clamp\(140px, 30vw, 180px\) minmax\(0,1fr\)/);
  assert.match(css, /\.profile-panel:not\(\.expanded\) \.area-list,[\s\S]*\.profile-actions > \.button\.tertiary,[\s\S]*display: none;/);
  assert.match(css, /\.profile-panel:not\(\.expanded\) \.profile-name-card-icon \{[^}]*width: 42px;[^}]*height: 36px;/);
  assert.match(css, /\.profile-panel:not\(\.expanded\) \.profile-copy \{ padding-right: 34px; \}/);
  assert.match(css, /@media \(max-width: 480px\)[\s\S]*\.profile-panel:not\(\.expanded\) \.portrait-wrap \{ width: 130px; height: 170px; \}/);
});

test("fullscreen photo viewer applies direction-aware slide classes", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "PropertyPage.jsx"), "utf8");
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");
  assert.match(source, /setLightboxSlide\(direction > 0 \? "next" : "previous"\)/);
  assert.match(source, /slide-\$\{lightboxSlide\}/);
  assert.match(source, /onAnimationEnd=\{\(\) => setLightboxSlide\(""\)\}/);
  assert.match(css, /\.lightbox-image\.slide-next/);
  assert.match(css, /@keyframes lightbox-slide-previous/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("missing property and short-link routes show unavailable listing guidance", () => {
  const shortRoute = fs.readFileSync(path.join(projectRoot, "src", "pages", "ShortListingRedirect.jsx"), "utf8");
  const propertyRoute = fs.readFileSync(path.join(projectRoot, "src", "pages", "PropertyPage.jsx"), "utf8");
  const state = fs.readFileSync(path.join(projectRoot, "src", "components", "ListingUnavailableState.jsx"), "utf8");
  const css = fs.readFileSync(path.join(projectRoot, "src", "styles", "site.css"), "utf8");

  assert.match(shortRoute, /Property no longer available/);
  assert.match(shortRoute, /ListingUnavailableState/);
  assert.doesNotMatch(shortRoute, /Property shortcut not found/);
  assert.match(propertyRoute, /ListingUnavailableState/);
  assert.match(state, /This property is no longer available/);
  assert.match(state, /sold, rented, withdrawn, or no longer available/);
  assert.match(state, /Browse current listings/);
  assert.match(state, /Contact HS Ong/);
  assert.match(css, /\.listing-unavailable-card/);
});

test("footer omits CMI Units while the bookmarked separate page stays available", () => {
  const layout = fs.readFileSync(path.join(projectRoot, "src", "components", "Layout.jsx"), "utf8");
  const page = fs.readFileSync(path.join(projectRoot, "src", "pages", "CmiPage.jsx"), "utf8");
  const home = fs.readFileSync(path.join(projectRoot, "src", "pages", "HomePage.jsx"), "utf8");
  assert.doesNotMatch(layout, /to="\/cmi">CMI Units/);
  assert.match(page, /listing.visibility === "unlisted"/);
  assert.match(page, /robots="noindex, nofollow"/);
  assert.match(page, /aria-label=\{tSite\("Search CMI units"\)\}/);
  assert.doesNotMatch(home, /allItems/);
});

test("Share property falls back to copying the public short URL", async () => {
  const previousNavigator = globalThis.navigator;
  const writes = [];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: {
        writeText: async (value) => {
          writes.push(value);
        },
      },
    },
  });

  try {
    const result = await shareListing({
      code: "wts0029",
      slug: "wts0029-example-property",
      title: "Example Property",
      location: "Klang",
    });
    assert.equal(result, "copied");
    const copied = new URL(writes[0]);
    assert.equal(copied.origin + copied.pathname, "https://www.myeviv.com/i/WTS0029");
    assert.equal(copied.searchParams.get("utm_source"), "catalogue_share");
    assert.equal(copied.searchParams.get("utm_campaign"), "listing_share");
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: previousNavigator,
    });
  }
});

test("enquiry shortcuts keep the requested locations regardless of inventory order", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "RequirementPage.jsx"), "utf8");
  const start = source.indexOf("  const quickLocations = ");
  const end = source.indexOf("  return <form", start);
  const expression = source.slice(start, end).trim().replace(/^const quickLocations = /, "").replace(/;$/, "");
  const getShortcuts = new Function("locations", `return (${expression});`);
  const locations = ["Bandar Botanic", "Bandar Bukit Raja", "Bandar Parklands", "Bandar Puteri Klang", "Banting", "Bayu Perdana", "Bukit Tinggi", "Klang"];
  const expected = [...locations.slice(0, 4), "Taman Sentosa", "Setia Alam", "Bukit Tinggi"];
  assert.deepEqual(getShortcuts(locations), expected);
  assert.deepEqual(getShortcuts([...locations].reverse()), expected);
  assert.deepEqual(getShortcuts([]), expected);
  assert.match(source, /locations\.map\(\(item\) => <option key=\{item\} value=\{item\}/);
});

test("requirement WhatsApp message omits applicant mobile number", () => {
  const source = fs.readFileSync(path.join(projectRoot, "src", "pages", "RequirementPage.jsx"), "utf8");
  const messageStart = source.indexOf("function requirementWhatsAppMessage");
  const messageEnd = source.indexOf("function Field", messageStart);
  assert.notEqual(messageStart, -1);
  assert.notEqual(messageEnd, -1);
  const messageSource = source.slice(messageStart, messageEnd);
  assert.match(messageSource, /`\*Name:\* \$\{profile\.name\}`/);
  assert.match(messageSource, /`\*Race:\*/);
  assert.doesNotMatch(messageSource, /\*Mobile:\*|profile\.mobile/);
});
