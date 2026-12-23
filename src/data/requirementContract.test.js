import assert from "node:assert/strict";
import test from "node:test";
import { requirementPropertyChoices, formatRequirementPropertyChoices, requirementPropertyMessageLines } from "./requirementContract.js";

test("multi-type requests preserve independent counts and exempt Room", () => {
  const raw = validBase("buy");
  Object.assign(raw.requirements, { purchaseTimeline: "Within 3 months", purpose: "Own Stay", loan: "Loan Required", propertyTypes: [{ propertyType: "Terrace House", storeys: 2 }, { propertyType: "Condominium/Apartment", floorPreference: "High", storeys: 9 }, { propertyType: "Room", storeys: 99 }] });
  const result = validateRequirementPayload(raw);
  assert.equal(result.valid, true);
  assert.deepEqual(result.value.requirements.propertyTypes.map(choice => choice.storeys), [2,null,null]);
  assert.equal(result.value.requirements.propertyTypes[1].floorPreference, "High");
  const persisted = JSON.parse(JSON.stringify(result.value.requirements));
  assert.equal(requirementPropertyChoices(persisted).length, 3);
  assert.equal(formatRequirementPropertyChoices(persisted), "Terrace House (Storeys: 2)\nCondominium/Apartment (Floor preference: High floor)\nRoom");
  assert.ok(requirementPropertyMessageLines(persisted).join("\n").includes("- Room"));
  for (const invalid of [[], [{ propertyType: "Terrace House", storeys: 1.5 }], [{ propertyType: "Office Lot", storeys: 0 }], [{ propertyType: "", storeys: 1 }], [{ propertyType: "Room" }, { propertyType: "Room" }]]) {
    raw.requirements.propertyTypes = invalid;
    assert.ok(validateRequirementPayload(raw).errors["requirements.propertyTypes"]);
  }
});
import { COUNTRY_OPTIONS, emptyRequirement, formatRequirementDate, formatRequirementReference, formatRoomSummary, isValidBudgetAmount, isValidMobileNumber, normalizeBudgetAmount, normalizeMobileNumber, parseRequirementDate, validateRequirementPayload, INQUIRY_PROPERTY_TYPE_OPTIONS, requirementStoreysLabel } from "./requirementContract.js";

const validBase = (intent) => ({
  ...emptyRequirement(), intent, consent: true, idempotencyKey: "12345678-1234-1234-1234-123456789012",
  profile: { name: "Test User", mobile: "012-345 6789", race: "Chinese", raceOther: "", country: "Malaysia", occupation: "Manager", companyName: "Example Sdn Bhd" },
  requirements: { ...emptyRequirement().requirements, propertyType: "Condominium", area: "Klang", budget: "2500", bedrooms: "3", bathrooms: "2", relationship: "Family", otherNeeds: "Near school" },
});

test("condos use required floor bands instead of numeric levels, while other types retain counts", () => {
  const raw = validBase("buy");
  Object.assign(raw.requirements, { purchaseTimeline: "Within 3 months", purpose: "Own Stay", loan: "Loan Required" });
  for (const floorPreference of ["Low", "Medium", "High"]) {
    raw.requirements.propertyTypes = [{ propertyType: "Condominium/Apartment", floorPreference, storeys: 12 }, { propertyType: "Office Lot", storeys: 2 }];
    const result = validateRequirementPayload(raw);
    assert.equal(result.valid, true);
    assert.equal(result.value.requirements.hasStoreys, false);
    assert.equal(result.value.requirements.storeys, null);
    assert.equal(result.value.requirements.propertyTypes[0].floorPreference, floorPreference);
    assert.equal(result.value.requirements.propertyTypes[1].storeys, 2);
    assert.deepEqual(requirementPropertyMessageLines({ propertyTypes: [result.value.requirements.propertyTypes[0]] }), ["*Property type:* Condominium/Apartment", `*Floor preference:* ${floorPreference} floor`]);
  }
  for (const floorPreference of ["", "Penthouse", undefined]) {
    raw.requirements.propertyTypes = [{ propertyType: "Condominium/Apartment", storeys: 1, floorPreference }];
    assert.ok(validateRequirementPayload(raw).errors["requirements.propertyTypes"]);
  }
  assert.equal(formatRequirementPropertyChoices({ propertyTypes: [{ propertyType: "Condominium/Apartment", storeys: 2 }] }), "Condominium/Apartment (Levels: 2)");
});

test("inquiry property choices replace Factory with Room and preserve saved type values", () => {
  assert.ok(INQUIRY_PROPERTY_TYPE_OPTIONS.includes("Room"));
  assert.ok(!INQUIRY_PROPERTY_TYPE_OPTIONS.includes("Factory"));
  for (const propertyType of ["Room", "Factory"]) {
    const payload = validBase("buy");
    Object.assign(payload.requirements, {propertyType, storeys: 2, purchaseTimeline:"Within 3 months", purpose:"Own Stay", loan:"Cash Purchase"});
    const result = validateRequirementPayload(payload);
    assert.equal(result.valid,true);
    assert.equal(result.value.requirements.propertyType,propertyType);
    assert.equal(result.value.requirements.storeys,propertyType === "Room" ? null : 2);
  }
});

test("count label changes only for the three specified property types", () => {
  for (const type of ["Condominium/Apartment", "Office Lot", "Shoplot", " office lot "]) {
    assert.equal(requirementStoreysLabel(type),"Number of Levels");
    assert.equal(requirementStoreysLabel(type,true),"Levels");
  }
  for (const type of ["Terrace House", "Room", "Semi-Detached House", "Bungalow", "Factory", "Other", ""]) {
    assert.equal(requirementStoreysLabel(type),"Number of Storeys");
    assert.equal(requirementStoreysLabel(type,true),"Storeys");
  }
});

test("deposit agreement accepts Yes or No only and preserves the selected answer", () => {
  for (const answer of ["Yes", "No", "Need to Discuss", ""]) {
    const payload = validBase("rent");
    Object.assign(payload.requirements, { moveInDate: "2026-09-01", peopleStaying: 1, pet: "No", furnishing: "Basic", tenancy: "Individual", tenancyPeriod: "1 year", depositAgreement: answer });
    const result = validateRequirementPayload(payload);
    assert.equal(result.valid, ["Yes", "No"].includes(answer));
    if (result.valid) assert.equal(result.value.requirements.depositAgreement, answer);
    else assert.ok(result.errors["requirements.depositAgreement"]);
  }
});

test("working adult count accepts zero and cannot exceed the people staying", () => {
  for (const [workingAdults, valid] of [[0,true], [1,true], [2,true], [3,false], [-1,false], [1.5,false], ["invalid",false], [undefined,true]]) {
    const payload = validBase("rent");
    Object.assign(payload.requirements, { moveInDate: "2026-09-01", peopleStaying: 2, workingAdults, pet: "No", furnishing: "Basic", tenancy: "Individual", tenancyPeriod: "1 year", depositAgreement: "Yes" });
    const result = validateRequirementPayload(payload);
    assert.equal(result.valid, valid, `workingAdults=${workingAdults}`);
    if (valid) assert.equal(result.value.requirements.workingAdults, workingAdults ?? null);
    else assert.ok(result.errors["requirements.workingAdults"]);
  }
});

test("validates the exact required Rent fields", () => {
  const payload = validBase("rent");
  Object.assign(payload.requirements, { moveInDate: "2026-09-01", peopleStaying: "4", pet: "No", furnishing: "Partial", tenancy: "Individual", tenancyPeriod: "2 years", depositAgreement: "Yes" });
  const result = validateRequirementPayload(payload);
  assert.equal(result.valid, true);
  assert.equal(result.value.requirements.peopleStaying, 4);
  assert.equal(result.value.requirements.propertyUsage, "Residential");
});

test("pet Yes requires type and a positive whole quantity; No discards stale pet details", () => {
  const payload = validBase("rent");
  Object.assign(payload.requirements, { moveInDate: "2026-12-01", peopleStaying: 1, pet: "Yes", furnishing: "Basic", tenancy: "Individual", tenancyPeriod: "1 year", depositAgreement: "Yes" });
  const missing = validateRequirementPayload(payload);
  assert.ok(missing.errors["requirements.petType"]);
  assert.ok(missing.errors["requirements.petQuantity"]);
  Object.assign(payload.requirements, { petType: "Cats", petQuantity: "2" });
  const valid = validateRequirementPayload(payload);
  assert.equal(valid.valid, true);
  assert.equal(valid.value.requirements.petType, "Cats");
  assert.equal(valid.value.requirements.petQuantity, 2);
  for (const quantity of ["", 0, -1, 1.5, 101, "two"]) {
    payload.requirements.petQuantity = quantity;
    assert.ok(validateRequirementPayload(payload).errors["requirements.petQuantity"], String(quantity));
  }
  Object.assign(payload.requirements, { pet: "No", petType: "Cats", petQuantity: 2 });
  const noPet = validateRequirementPayload(payload);
  assert.equal(noPet.valid, true);
  assert.equal(noPet.value.requirements.petType, "");
  assert.equal(noPet.value.requirements.petQuantity, null);
});

test("Other relationship requires bounded details and discards them for other choices", () => {
  const payload = validBase("rent");
  Object.assign(payload.requirements, { moveInDate: "2026-12-01", peopleStaying: 2, pet: "No", furnishing: "Basic", tenancy: "Individual", tenancyPeriod: "1 year", depositAgreement: "Yes", relationship: "Other" });
  for (const detail of [undefined, "", "   "]) {
    payload.requirements.relationshipOther = detail;
    assert.equal(validateRequirementPayload(payload).errors["requirements.relationshipOther"], "This field is required.");
  }
  payload.requirements.relationshipOther = "  Colleagues   sharing  ";
  const valid = validateRequirementPayload(payload);
  assert.equal(valid.valid, true);
  assert.equal(valid.value.requirements.relationshipOther, "Colleagues sharing");
  payload.requirements.relationshipOther = "x".repeat(200);
  assert.equal(validateRequirementPayload(payload).value.requirements.relationshipOther.length, 160);
  payload.requirements.relationship = "Family";
  assert.equal(validateRequirementPayload(payload).value.requirements.relationshipOther, "");
  assert.equal(validateRequirementPayload(payload).valid, true);
});

test("requires commercial activity when commercial property usage is selected", () => {
  const payload = validBase("rent");
  Object.assign(payload.requirements, { moveInDate: "2026-09-01", peopleStaying: "4", pet: "No", furnishing: "Partial", tenancy: "Individual", tenancyPeriod: "2 years", depositAgreement: "Yes", propertyUsage: "Commercial", commercialActivity: "" });
  let result = validateRequirementPayload(payload);
  assert.equal(result.valid, false);
  assert.equal(result.errors["requirements.commercialActivity"], "This field is required.");
  payload.requirements.commercialActivity = "Retail office";
  result = validateRequirementPayload(payload);
  assert.equal(result.valid, true);
  assert.equal(result.value.requirements.propertyUsage, "Commercial");
  assert.equal(result.value.requirements.commercialActivity, "Retail office");
});

test("does not require property usage or commercial activity for Buy inquiries", () => {
  const payload = validBase("buy");
  Object.assign(payload.requirements, { purchaseTimeline: "Within 6 months", purpose: "Own Stay", loan: "Loan Required", occupants: "3", propertyUsage: "", commercialActivity: "" });
  const result = validateRequirementPayload(payload);
  assert.equal(result.valid, true);
  assert.equal(result.value.requirements.propertyUsage, "");
  assert.equal(result.value.requirements.commercialActivity, "");
});

test("requires Other race details and all Buy choices", () => {
  const payload = validBase("buy");
  payload.profile.race = "Others";
  Object.assign(payload.requirements, { purchaseTimeline: "Within 6 months", purpose: "Own Stay", loan: "Loan Required", occupants: "3" });
  let result = validateRequirementPayload(payload);
  assert.equal(result.valid, false);
  assert.equal(result.errors["profile.raceOther"], "This field is required.");
  payload.profile.raceOther = "Eurasian";
  result = validateRequirementPayload(payload);
  assert.equal(result.valid, true);
});

test("requires race selection and accepts every listed race", () => {
  const payload = validBase("buy");
  Object.assign(payload.requirements, { purchaseTimeline: "Within 6 months", purpose: "Own Stay", loan: "Loan Required", occupants: "3" });
  payload.profile.race = "";
  assert.equal(Boolean(validateRequirementPayload(payload).errors["profile.race"]), true);
  for (const race of ["Malay", "Chinese", "Indian"]) {
    payload.profile.race = race;
    assert.equal(validateRequirementPayload(payload).valid, true, race);
  }
});

test("requires and preserves Other country and race details", () => {
  const payload = validBase("buy");
  Object.assign(payload.requirements, { purchaseTimeline: "Within 6 months", purpose: "Own Stay", loan: "Loan Required", occupants: "3" });
  payload.profile.country = "Other";
  payload.profile.race = "Others";
  let result = validateRequirementPayload(payload);
  assert.equal(result.valid, false);
  assert.equal(result.errors["profile.countryOther"], "This field is required.");
  assert.equal(result.errors["profile.raceOther"], "This field is required.");
  payload.profile.countryOther = "Argentina";
  payload.profile.raceOther = "Mestizo";
  result = validateRequirementPayload(payload);
  assert.equal(result.valid, true);
  assert.equal(result.value.profile.countryOther, "Argentina");
  assert.equal(result.value.profile.raceOther, "Mestizo");
});

test("formats requirement references and rooms in R then B order", () => {
  assert.equal(formatRequirementReference("WTR", 1), "WTR000001");
  assert.equal(formatRequirementReference("WTB", 42), "WTB000042");
  assert.equal(formatRoomSummary(4, 3), "4R 3B");
  assert.equal(formatRoomSummary("", ""), "");
  assert.equal(formatRoomSummary(4, 3).includes("3B 4R"), false);
});

test("accepts and normalizes local and international mobile formats", () => {
  const examples = [
    ["012-345 6789", "+60123456789", "Malaysia"],
    ["+1 (415) 555-2671", "+14155552671", "United States"],
    ["+44 20 7946 0958", "+442079460958", "United Kingdom"],
    ["+65 8123 4567", "+6581234567", "Singapore"],
    ["0044 20 7946 0958", "+442079460958", "United Kingdom"],
  ];
  for (const [formatted, canonical, country] of examples) {
    assert.equal(isValidMobileNumber(formatted), true, formatted);
    assert.equal(normalizeMobileNumber(formatted, country), canonical);
  }
});

test("defaults the applicant country to Malaysia and supports changing country context", () => {
  assert.equal(emptyRequirement().profile.country, "Malaysia");
  assert.equal(COUNTRY_OPTIONS.some(([name, code]) => name === "United States" && code === "+1"), true);
  assert.equal(normalizeMobileNumber("415 555 2671", "United States"), "+14155552671");
  assert.equal(normalizeMobileNumber("0812 3456 789", "Indonesia"), "+628123456789");
});

test("uses the requested defaults for rent and buy requirements", () => {
  const rent = emptyRequirement("rent").requirements;
  assert.deepEqual({ bedrooms: rent.bedrooms, bathrooms: rent.bathrooms, peopleStaying: rent.peopleStaying, pet: rent.pet, furnishing: rent.furnishing, tenancy: rent.tenancy, tenancyPeriod: rent.tenancyPeriod, relationship: rent.relationship }, { bedrooms: 1, bathrooms: 1, peopleStaying: 1, pet: "No", furnishing: "Basic", tenancy: "Individual", tenancyPeriod: "1 year", relationship: "Family" });
  const buy = emptyRequirement("buy").requirements;
  assert.equal(buy.pet, "");
  assert.equal(buy.furnishing, "");
  assert.equal(buy.tenancy, "");
  assert.equal(buy.tenancyPeriod, "");
  assert.equal(buy.relationship, "");
  assert.equal(buy.bedrooms, 1);
  assert.equal(buy.bathrooms, 1);
  assert.equal(buy.occupants, 1);
  assert.equal(buy.purpose, "Own Stay");
  assert.equal(buy.loan, "Loan Required");
  assert.equal(buy.propertyUsage, "");
  assert.equal(buy.commercialActivity, "");
});

test("requires a country value without rejecting legacy non-empty country names", () => {
  const payload = validBase("buy");
  Object.assign(payload.requirements, { purchaseTimeline: "Within 6 months", purpose: "Own Stay", loan: "Loan Required", occupants: "3" });
  payload.profile.country = "";
  const result = validateRequirementPayload(payload);
  assert.equal(result.errors["profile.country"], "This field is required.");
});

test("rejects malformed, short, overlong, and letter-containing mobile values", () => {
  for (const value of ["123456", "+", "+01 2345678", "+1 415 555 ABCD", "1234567890123456", "000000000"]) {
    assert.equal(isValidMobileNumber(value), false, value);
  }
});

test("accepts bounded positive custom budgets and rejects invalid amounts", () => {
  assert.equal(isValidBudgetAmount("2750"), true);
  assert.equal(isValidBudgetAmount("750000"), true);
  for (const value of ["", "0", "-1", "abc", "1e12", null]) assert.equal(isValidBudgetAmount(value), false, String(value));
  const payload = validBase("rent");
  Object.assign(payload.requirements, { moveInDate: "2026-09-01", peopleStaying: "4", pet: "No", furnishing: "Partial", tenancy: "Individual", tenancyPeriod: "2 years", depositAgreement: "Yes", budget: "0" });
  const result = validateRequirementPayload(payload);
  assert.equal(Boolean(result.errors["requirements.budget"]), true);
});

test("requires storeys for non-Room property requests", () => {
  const payload = validBase("buy");
  Object.assign(payload.requirements, { propertyType: "Terrace House", storeys: "", purchaseTimeline: "Within 6 months", purpose: "Own Stay", loan: "Loan Required" });
  let result = validateRequirementPayload(payload);
  assert.equal(result.valid, false);
  assert.equal(result.errors["requirements.storeys"], "This field is required.");
  payload.requirements.storeys = 2;
  result = validateRequirementPayload(payload);
  assert.equal(result.valid, true);
  assert.equal(result.value.requirements.storeys, 2);
});

test("Room enquiries do not require storeys and discard stale or supplied storeys", () => {
  for (const intent of ["rent", "buy"]) for (const propertyType of ["Room", " room ", "ROOM"]) for (const storeys of [undefined, "", null, 4, "bad"]) {
    const payload = validBase(intent);
    Object.assign(payload.requirements, { propertyType, storeys, moveInDate:"2026-12-01", peopleStaying:1, pet:"No", furnishing:"Basic", tenancy:"Individual", tenancyPeriod:"1 year", depositAgreement:"Yes", purchaseTimeline:"Within 3 months",purpose:"Own Stay",loan:"Cash Purchase" });
    const result = validateRequirementPayload(payload);
    assert.equal(result.valid,true,JSON.stringify(result.errors));
    assert.equal(result.value.requirements.hasStoreys,false);
    assert.equal(result.value.requirements.storeys,null);
  }
  for (const propertyType of ["Condominium/Apartment", "Office Lot", "Shoplot", "Terrace House"]) {
    const payload = validBase("buy");
    Object.assign(payload.requirements,{propertyType,storeys:"",purchaseTimeline:"Within 3 months",purpose:"Own Stay",loan:"Cash Purchase"});
    assert.equal(validateRequirementPayload(payload).errors["requirements.storeys"],"This field is required.");
  }
});

test("normalizes the Rent RM35000 typo to an unambiguous RM3500 amount", () => {
  assert.equal(normalizeBudgetAmount("rent", "35000"), 3500);
  assert.equal(normalizeBudgetAmount("buy", "35000"), 35000);
  assert.equal(normalizeBudgetAmount("rent", "3500"), 3500);
});

test("parses and formats dd/mm/yyyy dates, including leap dates", () => {
  assert.equal(parseRequirementDate("31/12/2026"), "2026-12-31");
  assert.equal(parseRequirementDate("29/02/2028"), "2028-02-29");
  assert.equal(formatRequirementDate("2026-09-01"), "01/09/2026");
  for (const value of ["31/02/2026", "29/02/2027", "1/1/2026", "31/13/2026", "not-a-date"]) assert.equal(parseRequirementDate(value), null, value);
});
