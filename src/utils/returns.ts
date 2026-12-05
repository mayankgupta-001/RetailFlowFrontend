import type { SaleItemResponse, SaleResponse } from "../types";

/*
 * Fired after a return is created, approved or rejected. The sidebar
 * badge and any open return list listen for it so they do not show a
 * stale pending count.
 */
export const RETURNS_CHANGED_EVENT = "returns:changed";

export function notifyReturnsChanged(): void {
  window.dispatchEvent(new Event(RETURNS_CHANGED_EVENT));
}

/*
 * Reporting stays "gross collected minus what was refunded". The backend
 * caches the approved refunds on every sale and line, so these helpers
 * keep the dashboard, reports and analytics consistent without a second
 * request.
 */

export function netSaleTotal(sale: SaleResponse): number {
  return sale.total - (sale.returnedTotal ?? 0);
}

export function netSaleTaxable(sale: SaleResponse): number {
  return (sale.taxableAmount ?? 0) - (sale.refundedTaxableAmount ?? 0);
}

export function netSaleTax(sale: SaleResponse): number {
  return (sale.taxAmount ?? 0) - (sale.refundedTaxAmount ?? 0);
}

export function netSaleCgst(sale: SaleResponse): number {
  return (sale.cgstAmount ?? 0) - (sale.refundedCgstAmount ?? 0);
}

export function netSaleSgst(sale: SaleResponse): number {
  return (sale.sgstAmount ?? 0) - (sale.refundedSgstAmount ?? 0);
}

export function netItemQuantity(item: SaleItemResponse): number {
  return item.quantity - (item.returnedQuantity ?? 0);
}

export function netItemSubtotal(item: SaleItemResponse): number {
  return item.subtotal - (item.refundedAmount ?? 0);
}

export function netItemTaxable(item: SaleItemResponse): number {
  return (item.taxableAmount ?? 0) - (item.refundedTaxableAmount ?? 0);
}

export function netItemTax(item: SaleItemResponse): number {
  return (item.taxAmount ?? 0) - (item.refundedTaxAmount ?? 0);
}

export function netItemCgst(item: SaleItemResponse): number {
  return (item.cgstAmount ?? 0) - (item.refundedCgstAmount ?? 0);
}

export function netItemSgst(item: SaleItemResponse): number {
  return (item.sgstAmount ?? 0) - (item.refundedSgstAmount ?? 0);
}

// Units that can still be put into a new return request. Approved and
// pending quantities both reserve their share, so neither is offered.
export function returnableQuantity(item: SaleItemResponse): number {
  return (
    item.quantity -
    (item.returnedQuantity ?? 0) -
    (item.pendingReturnQuantity ?? 0)
  );
}

export function hasReturnableItems(sale: SaleResponse): boolean {
  return sale.items.some((item) => returnableQuantity(item) > 0);
}
