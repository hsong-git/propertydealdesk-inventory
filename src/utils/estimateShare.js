import { listingShortUrl } from "./listing.js";
import { mortgageEstimate, purchaseCosts, rentalMoveInEstimate } from "./propertyTools.js";

export const MORTGAGE_NOTE = "For estimation only. Stamp duty follows the standard scale; eligible first-home buyers may receive exemptions. Your bank determines the final loan margin and interest rate.";
export const RENTAL_NOTE = "A booking fee equivalent to 1 month’s rent plus 8% SST is payable to secure the unit. The remaining balance is payable upon signing the Tenancy Agreement (TA) and unit handover.";

// Use the same calculated values and currency formatter as the visible estimate.
export function estimateShareText({ listing, kind, amount, margin, rate, years, months, origin, t = text => text, money }) {
  if (!listing || !money) return "";
  const rental = kind === "WTL";
  const estimate = rental ? rentalMoveInEstimate(amount, months) : mortgageEstimate(amount, margin, rate, years);
  if (!estimate) return "";
  const costs = rental ? null : purchaseCosts(Number(amount), estimate.principal, estimate.monthly);
  if (!rental && !costs) return "";
  const row = (label, value) => `${t(label)}: ${value}`;
  const item = (label, value) => `  • ${row(label, value)}`;
  const total = (label, value) => `*${row(label, value)}*`;
  const cash = value => value == null ? t(rental ? "Quote needed" : "Ask a solicitor") : money(value);
  const url = new URL(listingShortUrl(listing, origin));
  url.searchParams.set("intent", rental ? "WTL" : "WTS");
  const details = rental ? [
    row("Monthly rent (RM)", money(Number(amount))), row("Tenancy term", t("{months} months", { months: Number(months) })), "",
    total("Deposits & advance rental", money(estimate.rentalSubtotal)),
    item("Rental deposit (2 months)", `${money(estimate.rentalDeposit)} (${t("Refundable")})`),
    item("Utility deposit (1 month)", `${money(estimate.utilityDeposit)} (${t("Refundable")})`),
    item("Advance rental (1 month)", money(estimate.advance)), "",
    total("TA & legal fees", cash(estimate.agreementCosts)),
    item("TA stamping", money(estimate.stampingTotal)), item("TA preparation / legal fee", cash(estimate.legalFee)), "",
    total("Estimated move-in cash", cash(estimate.upfront)), "",
    t("Booking: 1 month’s rent + 8% SST. Balance due at TA signing and handover."),
    t("Estimates only. Confirm the final amount with HS Ong.")
  ] : [
    row("Property price (RM)", money(Number(amount))),
    total("Monthly instalment", `${money(estimate.monthly)} ${t("/ month")}`),
    item("Loan amount", money(estimate.principal)), item("Loan margin (%)", `${Number(margin)}%`),
    item("Annual interest rate (%)", `${Number(rate)}%`), item("Loan tenure (years)", String(Number(years))), "",
    total("Estimated cash upfront", cash(costs.upfront)), item("Down payment", money(estimate.downPayment)),
    item("Stamp duty (transfer)", money(costs.transferDuty)), item("Stamp duty (loan, 0.5%)", money(costs.loanDuty)),
    item("Legal fee SPA (est.)", cash(costs.spaLegal)), item("Legal fee loan (est.)", cash(costs.loanLegal)), "",
    row("Illustrative income at 60% DSR", `${money(costs.illustrativeIncome)} ${t("/ month")}`),
    t("Income estimate assumes no other debts; not a loan approval."), "",
    t("Estimates only. Exemptions may apply; final rates and financing are subject to bank approval.")
  ];
  return [`*${t(rental ? "Rental move-in estimate" : "Mortgage estimate")}*`, "", `${listing.displayCode || listing.code} · ${listing.title}`, "", ...details, "", url.href].join("\n");
}
