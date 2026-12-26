import type {
  PaymentMethod,
  SalePaymentResponse,
  SaleResponse,
} from "../types";
import { netSaleTotal } from "./returns";

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "CASH",
  "UPI",
  "CARD",
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
};

export interface PaymentBreakdownLine {
  method: PaymentMethod;
  label: string;
  amount: number;
}

export function formatPaymentMethod(
  method: PaymentMethod | null | undefined
): string {
  if (!method) return "No payment";
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

/*
 * Newer responses always carry the persisted payment rows. Older responses
 * only have the single legacy paymentMethod field, so fall back to one
 * synthetic row for display-only helpers (never send this back as a payment).
 */
export function getSalePayments(sale: SaleResponse): SalePaymentResponse[] {
  if (sale.payments && sale.payments.length > 0) {
    return sale.payments;
  }

  if (sale.paymentMethod) {
    return [
      {
        id: -1,
        method: sale.paymentMethod,
        amount: sale.total,
        createdAt: sale.createdAt,
      },
    ];
  }

  return [];
}

/*
 * Payment rows are persisted independently, so a cashier may record two
 * entries with the same method. Group them by method in first-seen order
 * for compact receipts, reports, and badges.
 */
export function getPaymentBreakdown(
  sale: SaleResponse
): PaymentBreakdownLine[] {
  const totals = new Map<PaymentMethod, number>();

  for (const payment of getSalePayments(sale)) {
    totals.set(
      payment.method,
      (totals.get(payment.method) ?? 0) + payment.amount
    );
  }

  return [...totals.entries()].map(([method, amount]) => ({
    method,
    label: PAYMENT_METHOD_LABELS[method] ?? method,
    amount,
  }));
}

export function paymentMethodsLabel(sale: SaleResponse): string {
  const lines = getPaymentBreakdown(sale);

  if (lines.length === 0) return "No payment";
  return lines.map((line) => line.label).join(" + ");
}

/*
 * Compact human label: single payments stay just "Cash" / "UPI" / "Card";
 * splits add each tendered amount so reports and detail rows are explicit.
 */
export function paymentBreakdownLabel(sale: SaleResponse): string {
  const lines = getPaymentBreakdown(sale);

  if (lines.length === 0) return "No payment";
  if (lines.length === 1) return lines[0].label;

  return lines
    .map((line) => `${line.label} ₹${line.amount.toFixed(2)}`)
    .join(" + ");
}

export function paymentBreakdownCsv(sale: SaleResponse): string {
  const lines = getPaymentBreakdown(sale);

  if (lines.length === 0) return "";
  return lines
    .map((line) => `${line.method} ${line.amount.toFixed(2)}`)
    .join("; ");
}

/*
 * Reporting uses sale totals net of approved refunds but does not know which
 * tender was refunded. Allocate the net sale total proportionally across
 * the recorded split so the payment mix still sums to net revenue.
 */
export function allocateSalePayments(
  sale: SaleResponse
): Record<PaymentMethod, number> {
  const allocation: Record<PaymentMethod, number> = {
    CASH: 0,
    UPI: 0,
    CARD: 0,
  };

  const net = Math.max(0, netSaleTotal(sale));
  const payments = getSalePayments(sale);
  const paid = payments.reduce(
    (sum, payment) => sum + Math.max(0, payment.amount),
    0
  );

  if (paid > 0) {
    for (const payment of payments) {
      if (payment.amount <= 0) continue;
      allocation[payment.method] += net * (payment.amount / paid);
    }
    return allocation;
  }

  if (sale.paymentMethod) {
    allocation[sale.paymentMethod] += net;
  }

  return allocation;
}

export function parsePaymentAmount(raw: string): {
  cents: number | null;
  error: string | null;
} {
  const trimmed = raw.trim();

  if (!trimmed) {
    return { cents: null, error: "Enter an amount." };
  }

  // Plain unsigned decimal only: no exponents, signs, or separators.
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) {
    return { cents: null, error: "Enter a valid amount." };
  }

  const [whole, fraction = ""] = trimmed.split(".");

  if (fraction.length > 2) {
    return { cents: null, error: "Use at most 2 decimal places." };
  }

  // Convert the digits straight to paise so binary float drift never
  // causes a valid rupee amount to be rejected.
  const wholeNumber = whole === "" ? 0 : Number(whole);
  const paise = fraction === "" ? 0 : Number(fraction.padEnd(2, "0"));
  const cents = wholeNumber * 100 + paise;

  if (!Number.isSafeInteger(cents)) {
    return { cents: null, error: "Amount is too large." };
  }

  if (cents <= 0) {
    return { cents: null, error: "Amount must be greater than 0." };
  }

  return { cents, error: null };
}
