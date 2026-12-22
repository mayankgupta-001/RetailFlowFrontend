/*
 * GST and cost-basis maths shared by reporting pages.
 *
 * This mirrors the backend GstCalculator exactly, in integer paise, so
 * the dashboard, analytics and CSV exports reconcile to the paisa with
 * the backend's stored splits and damaged-cost report:
 *
 *   taxable = inclusive * 100 / (100 + rate)   (HALF_UP to paise)
 *   tax     = inclusive - taxable
 *   cgst    = tax / 2                          (HALF_UP to paise)
 *   sgst    = tax - cgst
 *
 * Cost basis is ITC-aware. When input tax credit is claimable, the
 * input GST is recoverable, so COGS is the GST-exclusive portion of
 * the line's total GST-inclusive cost. Otherwise the full inclusive
 * cost is the expense. The split is applied to the line total, never
 * per unit, so quantity cannot introduce a rounding drift.
 */

export interface TaxSplit {
  taxableAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
}

interface TaxSplitPaise {
  taxablePaise: bigint;
  taxPaise: bigint;
  cgstPaise: bigint;
  sgstPaise: bigint;
}

function toHundredths(value: number): bigint {
  if (!Number.isFinite(value)) {
    throw new RangeError("Amount must be a finite number");
  }

  const negative = value < 0;
  const text = Math.abs(value).toString();

  // Exponent notation only appears for extreme values, which never come
  // from API money fields. Fall back to normal rounding for those.
  if (text.includes("e") || text.includes("E")) {
    const rounded = BigInt(Math.round(Math.abs(value) * 100));
    return negative ? -rounded : rounded;
  }

  const [whole, fraction = ""] = text.split(".");
  const padded = (fraction + "00").slice(0, 2);
  const third = fraction.length > 2 ? Number(fraction[2]) : 0;

  let hundredths = BigInt(whole + padded);
  if (third >= 5) hundredths += 1n;

  return negative ? -hundredths : hundredths;
}

function fromPaise(paise: bigint): number {
  return Number(paise) / 100;
}

// HALF_UP division for non-negative integers.
function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function splitInclusivePaise(
  amountPaise: bigint,
  taxRate: number | null | undefined
): TaxSplitPaise {
  if (amountPaise < 0n) {
    throw new RangeError("Amount cannot be negative");
  }

  const rate = taxRate ?? 0;

  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new RangeError("Tax rate must be between 0 and 100");
  }

  // Convert the rate to basis points so the division stays integral.
  const rateBasisPoints = toHundredths(rate);

  const taxablePaise =
    rateBasisPoints === 0n
      ? amountPaise
      : roundHalfUpDiv(
          amountPaise * 10000n,
          10000n + rateBasisPoints
        );

  // Derive tax from the remainder so taxable + tax == amount exactly.
  const taxPaise = amountPaise - taxablePaise;
  const cgstPaise = roundHalfUpDiv(taxPaise, 2n);
  const sgstPaise = taxPaise - cgstPaise;

  return { taxablePaise, taxPaise, cgstPaise, sgstPaise };
}

export function splitInclusiveTax(
  inclusiveAmount: number,
  taxRate: number | null | undefined
): TaxSplit {
  if (!Number.isFinite(inclusiveAmount) || inclusiveAmount < 0) {
    throw new RangeError("Amount must be a non-negative finite number");
  }

  const split = splitInclusivePaise(
    toHundredths(inclusiveAmount),
    taxRate
  );

  return {
    taxableAmount: fromPaise(split.taxablePaise),
    taxAmount: fromPaise(split.taxPaise),
    cgstAmount: fromPaise(split.cgstPaise),
    sgstAmount: fromPaise(split.sgstPaise),
  };
}

export function costBasis(
  inclusiveUnitCost: number | null | undefined,
  quantity: number,
  purchaseTaxRate: number | null | undefined,
  itcEligible: boolean | null | undefined
): number | null {
  if (inclusiveUnitCost == null) return null;

  if (!Number.isFinite(inclusiveUnitCost) || inclusiveUnitCost < 0) {
    throw new RangeError("Cost price must be a non-negative finite number");
  }

  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new RangeError("Quantity must be a non-negative integer");
  }

  const totalInclusivePaise =
    toHundredths(inclusiveUnitCost) * BigInt(quantity);

  if (!itcEligible) {
    return fromPaise(totalInclusivePaise);
  }

  return fromPaise(
    splitInclusivePaise(totalInclusivePaise, purchaseTaxRate).taxablePaise
  );
}
