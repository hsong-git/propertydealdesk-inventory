import { listingShortUrl } from "./listing.js";
import { mortgageEstimate, purchaseCosts, rentalMoveInEstimate, rentalBookingEstimate } from "./propertyTools.js";

export const MORTGAGE_NOTE = "For estimation only. Stamp duty follows the standard scale; eligible first-home buyers may receive exemptions. Your bank determines the final loan margin and interest rate.";
export const RENTAL_NOTE = "A booking fee equivalent to 1 month’s rent plus 8% SST is payable to secure the unit. The remaining balance is payable upon signing the Tenancy Agreement (TA) and unit handover.";

// Use the visible calculation values; rental shares omit unnecessary .00 decimals.
export function estimateShareText({ listing, kind, amount, margin, rate, years, months, origin, t = text => text, money }) {
  if (!listing || !money) return "";
  const rental = kind === "WTL";
  const estimate = rental ? rentalMoveInEstimate(amount, months) : mortgageEstimate(amount, margin, rate, years);
  if (!estimate) return "";
  const costs = rental ? null : purchaseCosts(Number(amount), estimate.principal, estimate.monthly);
  if (!rental && !costs) return "";
  const row = (label, value) => `${t(label)}: ${value}`;
  const item = (label, value) => `* ${row(label, value)}`;
  const total = (label, value) => `*${row(label, value)}*`;
  const mortgageMoney = value => money(value).replace(/^RM\s*/u, "RM");
  const cash = value => value == null ? t("Ask a solicitor") : mortgageMoney(value);
  const url = new URL(listingShortUrl(listing, origin));
  url.searchParams.set("intent", rental ? "WTL" : "WTS");
  if (rental) {
    const number = value => new Intl.NumberFormat("en-MY", { maximumFractionDigits: 2 }).format(value);
    const compact = value => `RM${new Intl.NumberFormat("en-MY", { useGrouping: false, maximumFractionDigits: 2 }).format(value)}`;
    const summary = value => value == null ? t("Quote needed") : `RM ${number(value)}`;
    const booking = `RM${new Intl.NumberFormat("en-MY", { useGrouping: false, maximumFractionDigits: 2 }).format(rentalBookingEstimate(amount).total)}`;
    const separator = "=====================";
    return [
      `*${t("Rental move-in estimate")}*`, "",
      separator, `${t("Monthly rent")}: *${compact(Number(amount))}*`,
      `${t("Tenancy term")}: *${t("{months} months", { months: Number(months) })}*`, "",
      `*${t("Deposits & advance rental")}: ${compact(estimate.rentalSubtotal)}*`,
      `- ${t("2 mths Rental deposit")}: ${compact(estimate.rentalDeposit)}`,
      `- ${t("1 mth Utility deposit")}: ${compact(estimate.utilityDeposit)}`,
      `- ${t("1 mth Advance rental")}: ${compact(estimate.advance)}`, "",
      `*${t("TA & legal fees")}: ${summary(estimate.agreementCosts)}*`,
      `- ${t("TA stamping")}: ${compact(estimate.stampingTotal)}`,
      `- ${t("TA/legal fee")}: ${summary(estimate.legalFee)}`, "",
      `*${t("Total First Payment")}: ${summary(estimate.upfront)}*`, separator, "",
      `*${t("Booking Payment")}*`, `- ${t("Booking: 1 mth’s rent + 8%SST")}: *${booking}*`,
      `- ${t("Balance pay at TA signing and handover.")}`, "", url.href
    ].join("\n");
  }
  const details = [
    "=====================", row("Property price", `*${mortgageMoney(Number(amount))}*`),
    total("Monthly instalment", `${mortgageMoney(estimate.monthly)}${t("/month")}`), "",
    `*${t("Loan Details Assumption")}*`,
    item("Loan amount", money(estimate.principal)), item("Loan margin(%)", `${Number(margin)}%`),
    item("Interest rate(%)", `${Number(rate)}%`), item("Loan tenure(years)", String(Number(years))), "",
    total("Estimated cash upfront", cash(costs.upfront)), item("Down payment", mortgageMoney(estimate.downPayment)),
    item("Stamp duty (transfer)", mortgageMoney(costs.transferDuty)), item("Stamp duty (loan, 0.5%)", mortgageMoney(costs.loanDuty)),
    item("Legal fee SPA (est.)", cash(costs.spaLegal)), item("Legal fee loan (est.)", cash(costs.loanLegal)), "",
    `${t("Estimate income")} : *${mortgageMoney(costs.illustrativeIncome)} ${t("/ month")}*`, "",
    t("Income estimate assumes no other debts."), "=====================", "",
    `*${t("Disclaimer of the above calculation")}*`,
    `* ${t("Estimates only")}`, `* ${t("Exemptions may apply")}`,
    `* ${t("Final rates and financing are subject to bank approval")}`
  ];
  return [`*${t("Mortgage estimate")}*`, "", ...details, "", url.href].join("\n");
}
