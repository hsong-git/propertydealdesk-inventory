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
  const row = (label, value) => `*${t(label)}:* ${value}`;
  const cash = value => value == null ? t(rental ? "Quote needed" : "Ask a solicitor") : money(value);
  const url = new URL(listingShortUrl(listing, origin));
  url.searchParams.set("intent", rental ? "WTL" : "WTS");
  const details = rental ? [
    row("Monthly rent (RM)", money(Number(amount))), row("Tenancy term", t("{months} months", { months: Number(months) })), "",
    row("Estimated move-in cash", cash(estimate.upfront)), "", `*${t("Deposits & advance rental")}*`,
    row("Rental deposit (2 months)", `${money(estimate.rentalDeposit)} (${t("Refundable")})`),
    row("Utility deposit (1 month)", `${money(estimate.utilityDeposit)} (${t("Refundable")})`),
    row("Advance rental (1 month)", money(estimate.advance)), row("Deposits & advance subtotal", money(estimate.rentalSubtotal)), "",
    `*${t("TA & legal fees")}*`, row("TA stamping", money(estimate.stampingTotal)),
    row("TA preparation / legal fee", cash(estimate.legalFee)), row("TA & legal fees subtotal", cash(estimate.agreementCosts)),
    "", t(RENTAL_NOTE), t("Estimates only. Confirm the final amount with HS Ong.")
  ] : [
    row("Property price (RM)", money(Number(amount))), row("Loan margin (%)", `${Number(margin)}%`),
    row("Annual interest rate (%)", `${Number(rate)}%`), row("Loan tenure (years)", String(Number(years))), "",
    row("Monthly instalment", `${money(estimate.monthly)} ${t("/ month")}`), row("Loan amount", money(estimate.principal)), "",
    `*${t("Upfront cash breakdown")}*`, row("Down payment", money(estimate.downPayment)),
    row("Stamp duty (transfer)", money(costs.transferDuty)), row("Stamp duty (loan, 0.5%)", money(costs.loanDuty)),
    row("Legal fee SPA (est.)", cash(costs.spaLegal)), row("Legal fee loan (est.)", cash(costs.loanLegal)),
    row("Estimated cash upfront", cash(costs.upfront)), "",
    row("Illustrative income at 60% DSR", `${money(costs.illustrativeIncome)} ${t("/ month")}`),
    t("DSR (Debt Service Ratio) is the share of monthly income used for debt repayments. This estimate divides the mortgage payment by 60%, assuming no other debts. Banks also consider your other commitments; this is not a salary requirement or loan approval."),
    "", t(MORTGAGE_NOTE)
  ];
  return [`*${t(rental ? "Rental move-in estimate" : "Mortgage estimate")}*`, `${listing.displayCode || listing.code} · ${listing.title}`, "", ...details, "", url.href].join("\n");
}
