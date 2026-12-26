import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Camera,
  Check,
  Plus,
  ScanBarcode,
  ShoppingCart,
  Trash2,
  Printer,
  RotateCcw,
  Tag,
  Volume2,
  VolumeX,
  MessageCircle,
} from "lucide-react";

import type {
  CartItem,
  CheckoutPaymentRequest,
  Discount,
  PaymentMethod,
  Product,
  SaleResponse,
  StoreSettings,
} from "../types";

import {
  getProductByBarcode,
  checkout,
  getStoreSettings,
  listDiscounts,
} from "../api";

import CameraScanner from "../components/CameraScanner";
import ProductSearchBar from "../components/ProductSearchBar";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import QuantityStepper from "../components/QuantityStepper";
import WhatsAppReceipt from "../components/WhatsAppReceipt";

import {
  openReceiptWindow,
} from "../utils/receipt";

import {
  isScanSoundEnabled,
  playScanFeedback,
  setScanSoundEnabled,
} from "../utils/scanFeedback";

import {
  formatTaxRate,
  groupTaxByRate,
} from "../utils/tax";

import {
  getPaymentBreakdown,
  parsePaymentAmount,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
} from "../utils/payments";

import {
  useToast,
} from "../contexts/ToastContext";

interface CheckoutPageProps {
  cart: CartItem[];
  setCart: React.Dispatch<
    React.SetStateAction<CartItem[]>
  >;
  products: Product[];
  /** Called after a sale so the shared product list picks up new stock. */
  onStockChanged?: () => void;
}

// One key per cart. The backend stores it with the sale, so a retry
// after a timeout or double click returns the original invoice.
function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `ck-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function formatReceiptDate(value: string): string {
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface SplitPaymentRow {
  id: number;
  method: PaymentMethod;
  amount: string;
}

const PAYMENT_METHOD_OPTIONS = PAYMENT_METHODS.map((value) => ({
  value,
  label: PAYMENT_METHOD_LABELS[value],
}));

export default function CheckoutPage({
  cart,
  setCart,
  products,
  onStockChanged,
}: CheckoutPageProps) {
  const [barcodeInput, setBarcodeInput] =
    useState("");

  const [scanError, setScanError] =
    useState<string | null>(null);

  const [scanNotice, setScanNotice] =
    useState<string | null>(null);

  // A keyed flash so the same animation can replay on consecutive scans.
  const [scanFlash, setScanFlash] = useState<{
    kind: "ok" | "error";
    key: number;
  } | null>(null);

  const [soundOn, setSoundOn] = useState(() =>
    isScanSoundEnabled()
  );

  const [discount, setDiscount] =
    useState(0);

  // Scheduled (admin-created) vs manual discount. Mutually exclusive:
  // the backend rejects a checkout that combines both.
  const [discountMode, setDiscountMode] =
    useState<"manual" | "scheduled">("manual");

  const [discounts, setDiscounts] =
    useState<Discount[]>([]);

  // Needed for the receipt header (shop name, GSTIN) and the invoice
  // label. Non-critical: the receipt falls back to the app name.
  const [store, setStore] =
    useState<StoreSettings | null>(null);

  const [selectedDiscountId, setSelectedDiscountId] =
    useState<number | null>(null);

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("CASH");

  // Single keeps the existing one-tap method buttons (and legacy payload).
  // Split edits explicit per-method amounts and submits the payments list.
  const [paymentMode, setPaymentMode] =
    useState<"single" | "split">("single");

  const [splitRows, setSplitRows] =
    useState<SplitPaymentRow[]>([]);

  const [splitAttempted, setSplitAttempted] =
    useState(false);

  const nextSplitRowId = useRef(1);

  const [submitting, setSubmitting] =
    useState(false);

  const [checkoutError, setCheckoutError] =
    useState<string | null>(null);

  const [receipt, setReceipt] =
    useState<SaleResponse | null>(null);

  const inputRef =
    useRef<HTMLInputElement>(null);

  const flashKey = useRef(0);

  // Synchronous guard: React state updates are async, so two fast
  // clicks (or F4 plus a click) can both pass the `submitting` check.
  const inFlight = useRef(false);

  // F4 means "pay" on the cart and "start the next sale" on a receipt.
  const f4Action = useRef<() => void>(() => {});

  // Kept for as long as the cart, discount and payment method are
  // unchanged, so retrying a failed checkout cannot create a second sale.
  const idempotency = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);

  const [cameraEnabled, setCameraEnabled] =
    useState(false);

  const [searchQuery, setSearchQuery] =
    useState("");

  const { showToast } = useToast();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadDiscounts() {
      try {
        const data = await listDiscounts();
        if (!cancelled) {
          setDiscounts(data);
        }
      } catch {
        // Non-critical: checkout still works without discounts.
        if (!cancelled) {
          setDiscounts([]);
        }
      }
    }

    loadDiscounts();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    getStoreSettings()
      .then((data) => {
        if (!cancelled) setStore(data);
      })
      .catch(() => {
        // Receipts still print without store details.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Point F4 at the current action without re-binding the listener:
  // pay on the cart, start a fresh sale on a receipt.
  useEffect(() => {
    f4Action.current = receipt
      ? () => setReceipt(null)
      : () => {
          void handleCheckout();
        };
  });

  // Barcode scanners are keyboards. When focus has drifted (a cart
  // button, the page body), route printable keys into the barcode box
  // so a scan still works, and keep the F-key shortcuts alive there.
  useEffect(() => {
    function focusBarcode() {
      inputRef.current?.focus();
      inputRef.current?.select();
    }

    function handleGlobalKey(event: KeyboardEvent) {
      if (event.key === "F2") {
        event.preventDefault();
        focusBarcode();
        return;
      }

      if (event.key === "F4") {
        event.preventDefault();
        f4Action.current();
        return;
      }

      if (event.key === "Escape") {
        setBarcodeInput("");
        setSearchQuery("");
        setScanError(null);
        setScanNotice(null);

        if (inputRef.current) {
          event.preventDefault();
          focusBarcode();
        }

        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target;

      if (
        target instanceof Element &&
        target.closest(
          "input, textarea, select, [contenteditable='true']"
        )
      ) {
        return;
      }

      // The receipt view has no scanner box; don't buffer keystrokes
      // meant for the next screen. Space is left alone so it still
      // activates whichever button has focus.
      if (
        event.isComposing ||
        event.key.length !== 1 ||
        event.key === " " ||
        !inputRef.current
      ) {
        return;
      }

      event.preventDefault();

      // Start a fresh code. Focus lands in the box on this first key,
      // so the rest of a scanner burst is typed natively into it and a
      // stale failed code can't be prepended to the new one.
      setBarcodeInput(event.key);
      setScanError(null);
      setScanNotice(null);
      inputRef.current.focus();
      inputRef.current.select();
    }

    document.addEventListener("keydown", handleGlobalKey);

    return () => {
      document.removeEventListener("keydown", handleGlobalKey);
    };
  }, []);

  function addToCart(
    product: Product,
    options?: { quiet?: boolean }
  ) {
    // The cart is the checkout payload; freeze it while a sale is in
    // flight so the request and the screen can't disagree.
    if (inFlight.current) return;

    setCart((prev) => {
      const existing = prev.find(
        (item) =>
          item.product.id === product.id
      );

      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity:
                  item.quantity + 1,
              }
            : item
        );
      }

      return [
        ...prev,
        {
          product,
          quantity: 1,
        },
      ];
    });

    // Scanning already gets a beep, a flash and a live line; a toast on
    // top of that is just noise when the next item is already moving.
    if (!options?.quiet) {
      showToast(
        `${product.name} added to cart`,
        "info"
      );
    }
  }

  function signalScan(kind: "ok" | "error") {
    flashKey.current += 1;

    setScanFlash({
      kind,
      key: flashKey.current,
    });

    playScanFeedback(
      kind === "ok" ? "success" : "error"
    );
  }

  async function lookupAndAddByBarcode(
    barcode: string
  ): Promise<boolean> {
    const trimmed =
      barcode.trim();

    if (!trimmed || inFlight.current) {
      return false;
    }

    try {
      const product =
        await getProductByBarcode(
          trimmed
        );

      if (product.stock <= 0) {
        setScanError(
          `${product.name} is out of stock`
        );
        setScanNotice(null);
        signalScan("error");
        return false;
      }

      addToCart(product, { quiet: true });
      setScanError(null);
      setScanNotice(`Added ${product.name}`);
      signalScan("ok");
      return true;
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : "No product found for that barcode"
      );
      setScanNotice(null);
      signalScan("error");
      return false;
    }
  }

  async function handleScan(
    e: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (e.key !== "Enter") {
      return;
    }

    e.preventDefault();

    const added = await lookupAndAddByBarcode(
      barcodeInput
    );

    // Keep an unrecognised code in the box so it can be checked or
    // rescanned; on success clear it for the next item.
    if (added) {
      setBarcodeInput("");
    }

    inputRef.current?.focus();
    inputRef.current?.select();
  }

  function handleCameraScan(
    code: string
  ) {
    lookupAndAddByBarcode(code);
  }

  function handlePrintReceipt() {
    if (!receipt) return;

    if (!openReceiptWindow(receipt, { store })) {
      showToast(
        "Pop-up blocked. Allow pop-ups to print receipts.",
        "error"
      );
    }
  }

  function updateQuantity(
    productId: number,
    quantity: number
  ) {
    if (inFlight.current) return;

    if (quantity <= 0) {
      setCart((prev) =>
        prev.filter(
          (item) =>
            item.product.id !==
            productId
        )
      );

      return;
    }

    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? {
              ...item,
              quantity,
            }
          : item
      )
    );
  }

  function removeItem(
    productId: number
  ) {
    if (inFlight.current) return;

    setCart((prev) =>
      prev.filter(
        (item) =>
          item.product.id !==
          productId
      )
    );
  }

  const subtotal = cart.reduce(
    (sum, item) =>
      sum +
      item.product.sellingPrice *
        item.quantity,
    0
  );

  // Only enabled discounts whose window contains "now" are offered;
  // the backend re-validates all of this at checkout.
  const applicableDiscounts = discounts.filter(
    (d) =>
      d.active &&
      new Date() >= new Date(d.startAt) &&
      new Date() <= new Date(d.endAt)
  );

  const selectedDiscount =
    discountMode === "scheduled"
      ? applicableDiscounts.find(
          (d) => d.id === selectedDiscountId
        ) ?? null
      : null;

  // Frontend estimate only — the backend computes the final amount.
  const discountAmount =
    discountMode === "scheduled" && selectedDiscount
      ? Math.min(
          selectedDiscount.type === "PERCENTAGE"
            ? (subtotal * selectedDiscount.value) / 100
            : selectedDiscount.value,
          subtotal
        )
      : discount;

  const total = Math.max(
    subtotal - discountAmount,
    0
  );

  const totalCents = Math.max(0, Math.round(total * 100));

  const parsedSplitRows =
    paymentMode === "split"
      ? splitRows.map((row) => {
          const parsed = parsePaymentAmount(row.amount);
          return {
            row,
            cents: parsed.cents,
            error: parsed.error,
          };
        })
      : [];

  const splitEnteredCents = parsedSplitRows.reduce(
    (sum, entry) => sum + (entry.cents ?? 0),
    0
  );
  const splitDifferenceCents = totalCents - splitEnteredCents;
  const hasInvalidSplitRow = parsedSplitRows.some(
    (entry) => entry.cents === null
  );

  function createSplitRow(method: PaymentMethod): SplitPaymentRow {
    const id = nextSplitRowId.current;
    nextSplitRowId.current += 1;
    return { id, method, amount: "" };
  }

  function resetPaymentFeedback() {
    setSplitAttempted(false);
    setCheckoutError(null);
  }

  function handleSelectSinglePayment(next: PaymentMethod) {
    if (inFlight.current || submitting) return;
    setPaymentMethod(next);
    resetPaymentFeedback();
  }

  function handlePaymentModeChange(next: "single" | "split") {
    if (inFlight.current || submitting || paymentMode === next) return;

    if (next === "split" && splitRows.length === 0) {
      const secondary =
        PAYMENT_METHODS.find((method) => method !== paymentMethod) ?? "CASH";
      setSplitRows([
        createSplitRow(paymentMethod),
        createSplitRow(secondary),
      ]);
    }

    setPaymentMode(next);
    resetPaymentFeedback();
  }

  function updateSplitRow(
    id: number,
    patch: Partial<Pick<SplitPaymentRow, "method" | "amount">>
  ) {
    if (inFlight.current) return;

    setSplitRows((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );

    resetPaymentFeedback();
  }

  function addSplitRow() {
    if (inFlight.current || submitting) return;

    const used = new Set(splitRows.map((row) => row.method));
    const nextMethod =
      PAYMENT_METHODS.find((method) => !used.has(method)) ?? "CASH";
    const row = createSplitRow(nextMethod);

    setSplitRows((rows) => [...rows, row]);
    resetPaymentFeedback();
  }

  function removeSplitRow(id: number) {
    if (inFlight.current || submitting) return;

    setSplitRows((rows) =>
      rows.length <= 1 ? rows : rows.filter((row) => row.id !== id)
    );

    resetPaymentFeedback();
  }

  function validateSplitPayment(): {
    payments: CheckoutPaymentRequest[] | null;
    error: string | null;
  } {
    if (totalCents <= 0) {
      return {
        payments: null,
        error:
          "Split payment needs a total greater than ₹0.00. Switch to Single to complete this sale.",
      };
    }

    if (parsedSplitRows.length === 0) {
      return { payments: null, error: "Add at least one payment entry." };
    }

    for (let index = 0; index < parsedSplitRows.length; index += 1) {
      const entry = parsedSplitRows[index];

      if (entry.cents === null) {
        return {
          payments: null,
          error: `Payment ${index + 1}: ${
            entry.error ?? "Enter a valid amount."
          }`,
        };
      }
    }

    if (splitEnteredCents < totalCents) {
      return {
        payments: null,
        error: `Payments are ₹${(
          (totalCents - splitEnteredCents) /
          100
        ).toFixed(2)} short of the total.`,
      };
    }

    if (splitEnteredCents > totalCents) {
      return {
        payments: null,
        error: `Payments exceed the total by ₹${(
          (splitEnteredCents - totalCents) /
          100
        ).toFixed(2)}.`,
      };
    }

    return {
      payments: parsedSplitRows.map((entry) => ({
        method: entry.row.method,
        amount: (entry.cents ?? 0) / 100,
      })),
      error: null,
    };
  }

  async function handleCheckout() {
    if (inFlight.current || cart.length === 0) {
      return;
    }

    let splitPayments: CheckoutPaymentRequest[] | null = null;

    if (paymentMode === "split") {
      const validation = validateSplitPayment();

      if (!validation.payments) {
        setSplitAttempted(totalCents > 0);
        setCheckoutError(validation.error);
        return;
      }

      splitPayments = validation.payments;
    }

    inFlight.current = true;
    setSubmitting(true);
    setCheckoutError(null);

    // Same cart + same money = same key. Editing the cart, discount or
    // payment state changes the fingerprint and therefore the key. Split
    // entries are sorted like the backend's idempotency canonicalization
    // so reordering the same tenders still replays the original sale.
    const lines = cart
      .map((item) => [item.product.id, item.quantity] as const)
      .sort((a, b) => a[0] - b[0]);

    const paymentState =
      splitPayments !== null
        ? {
            payments: splitPayments
              .map(
                (payment) =>
                  `${payment.method}:${payment.amount.toFixed(2)}`
              )
              .sort(),
          }
        : { paymentMethod };

    const fingerprint = JSON.stringify({
      lines,
      discount: discountMode === "scheduled" ? 0 : discount,
      discountId:
        discountMode === "scheduled" ? selectedDiscountId : null,
      ...paymentState,
    });

    if (
      !idempotency.current ||
      idempotency.current.fingerprint !== fingerprint
    ) {
      idempotency.current = {
        fingerprint,
        key: createIdempotencyKey(),
      };
    }

    const idempotencyKey = idempotency.current.key;

    try {
      const result =
        await checkout(
          cart.map((item) => ({
            productId:
              item.product.id,
            quantity:
              item.quantity,
          })),
          discountMode === "scheduled" ? 0 : discount,
          splitPayments ?? paymentMethod,
          discountMode === "scheduled"
            ? selectedDiscountId ?? undefined
            : undefined,
          idempotencyKey
        );

      // The sale is committed; the next cart must get a fresh key.
      idempotency.current = null;

      setReceipt(result);
      setCart([]);
      setDiscount(0);
      setSelectedDiscountId(null);
      setPaymentMode("single");
      setSplitRows([]);
      setSplitAttempted(false);
      setScanError(null);
      setScanNotice(null);
      setScanFlash(null);

      // The backend already decremented stock; pull the fresh product
      // list in the background so no screen keeps showing old counts.
      onStockChanged?.();
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : "Checkout failed"
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  /* ---------------- Receipt ---------------- */

  if (receipt) {
    const shopName = store?.shopName?.trim() || "RetailFlow";
    const contactLine = [
      store?.phone,
      store?.stateCode ? `State ${store.stateCode}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const isTaxInvoice =
      receipt.taxAmount != null && Boolean(store?.gstRegistered);
    const taxGroups =
      receipt.taxAmount != null
        ? groupTaxByRate(receipt.items)
        : [];
    const receiptPayments = getPaymentBreakdown(receipt);

    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-700/20 bg-emerald-700/10 text-emerald-800">
            <Check size={22} strokeWidth={2.25} />
          </div>

          <p className="mt-4 font-label text-[10px] font-medium uppercase tracking-[0.18em] text-ink/45">
            {isTaxInvoice ? "Tax invoice" : "Invoice"} ·{" "}
            {receipt.invoiceNumber}
          </p>

          <h1 className="mt-1.5 font-display text-4xl italic leading-tight tracking-[-0.02em] text-ink">
            Sale complete
          </h1>

          {receiptPayments.length === 0 ? (
            <p className="mt-2 text-sm text-ink/55">
              No payment recorded for this sale.
            </p>
          ) : receiptPayments.length === 1 ? (
            <p className="mt-2 text-sm text-ink/55">
              Payment received via{" "}
              <span className="font-semibold text-ink/80">
                {receiptPayments[0].label}
              </span>
              .
            </p>
          ) : (
            <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-sm text-ink/55">
              <span>Payment received via split:</span>
              {receiptPayments.map((line) => (
                <span
                  key={line.method}
                  className="font-semibold text-ink/80"
                >
                  {line.label} ₹{line.amount.toFixed(2)}
                </span>
              ))}
            </p>
          )}
        </div>

        {/* Torn receipt paper */}
        <div className="mx-auto max-w-[420px] drop-shadow-[0_18px_24px_rgba(21,23,19,0.14)]">
          <article className="rf-receipt bg-paper-light px-6 pb-12 pt-7 font-label text-[11px] leading-[1.75] text-ink sm:px-8">
            <header className="text-center">
              <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-ink/45">
                Store receipt
              </p>

              <h2 className="mt-1.5 font-display text-3xl italic leading-none tracking-[-0.02em]">
                {shopName}
              </h2>

              {store?.address && (
                <p className="mx-auto mt-2 max-w-[62mm] whitespace-pre-line text-[10px] leading-relaxed text-ink/55">
                  {store.address}
                </p>
              )}

              {contactLine && (
                <p className="mt-0.5 text-[10px] text-ink/55">
                  {contactLine}
                </p>
              )}

              {store?.gstin && (
                <p className="mt-0.5 text-[10px] text-ink/55">
                  GSTIN {store.gstin}
                </p>
              )}
            </header>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-ink pt-2.5 text-[9px] font-semibold uppercase tracking-[0.14em]">
              <span>{isTaxInvoice ? "Tax invoice" : "Invoice"}</span>
              <span className="font-medium tracking-[0.08em] text-ink/50">
                Original
              </span>
            </div>

            {receipt.voided && (
              <p className="mt-2 border border-ink bg-ink px-2 py-1 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-paper-light">
                Voided — not a valid receipt
              </p>
            )}

            <dl className="mt-3 space-y-1 text-[10px]">
              <div className="flex justify-between gap-3">
                <dt className="uppercase tracking-[0.08em] text-ink/50">
                  Invoice
                </dt>
                <dd className="font-semibold">
                  {receipt.invoiceNumber}
                </dd>
              </div>

              <div className="flex justify-between gap-3">
                <dt className="uppercase tracking-[0.08em] text-ink/50">
                  Date
                </dt>
                <dd className="text-right font-semibold">
                  {formatReceiptDate(receipt.createdAt)}
                </dd>
              </div>

              {receipt.soldBy && (
                <div className="flex justify-between gap-3">
                  <dt className="uppercase tracking-[0.08em] text-ink/50">
                    Served by
                  </dt>
                  <dd className="font-semibold">{receipt.soldBy}</dd>
                </div>
              )}
            </dl>

            <div className="my-4 border-t border-dashed border-ink/20" />

            <ul className="space-y-2.5">
              {receipt.items.map((item) => {
                const unitPrice =
                  item.quantity > 0
                    ? item.subtotal / item.quantity
                    : item.subtotal;
                const meta = [
                  item.hsnCode ? `HSN ${item.hsnCode}` : "",
                  item.taxRate
                    ? `GST ${formatTaxRate(item.taxRate)}%`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-[13px] font-semibold leading-snug text-ink">
                        {item.productName}
                      </p>

                      <p className="mt-0.5 text-[10px] text-ink/50">
                        {item.quantity} × ₹{unitPrice.toFixed(2)}
                        {meta ? ` · ${meta}` : ""}
                      </p>
                    </div>

                    <p className="shrink-0 font-semibold tabular-nums text-ink">
                      ₹{item.subtotal.toFixed(2)}
                    </p>
                  </li>
                );
              })}
            </ul>

            <div className="my-4 border-t border-dashed border-ink/20" />

            <div className="space-y-1 tabular-nums text-[11px]">
              <div className="flex justify-between gap-3 text-ink/60">
                <span>Subtotal</span>
                <span>₹{receipt.subtotal.toFixed(2)}</span>
              </div>

              {receipt.discount > 0 && (
                <div className="flex justify-between gap-3 text-indigo-700">
                  <span>Discount</span>
                  <span>−₹{receipt.discount.toFixed(2)}</span>
                </div>
              )}

              {taxGroups.map((group) => (
                <div
                  key={group.rate}
                  className="flex justify-between gap-3 border-t border-dashed border-ink/20 pt-2 font-medium text-ink/80"
                >
                  <span>GST {formatTaxRate(group.rate)}% included</span>
                  <span>₹{group.taxAmount.toFixed(2)}</span>
                </div>
              ))}

              <div className="mt-2 flex items-baseline justify-between gap-3 border-t-2 border-ink pt-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                  Total
                </span>
                <span className="font-body text-2xl font-bold tracking-[-0.02em] tabular-nums">
                  ₹{receipt.total.toFixed(2)}
                </span>
              </div>
            </div>

            {receiptPayments.length > 1 ? (
              <div className="mt-4 border-t border-dashed border-ink/20 pt-3 text-[9px] uppercase tracking-[0.1em]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-ink/50">Paid via</span>
                  <span className="font-semibold tracking-[0.1em]">
                    Split
                  </span>
                </div>

                <div className="mt-2 space-y-1.5">
                  {receiptPayments.map((line) => (
                    <div
                      key={line.method}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="rounded-full border border-ink px-2.5 py-0.5 font-semibold tracking-[0.1em]">
                        {line.label}
                      </span>

                      <span className="text-[10px] font-semibold tabular-nums">
                        ₹{line.amount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-dashed border-ink/20 pt-3 text-[9px] uppercase tracking-[0.1em]">
                <span className="text-ink/50">Paid via</span>
                <span className="rounded-full border border-ink px-2.5 py-0.5 font-semibold tracking-[0.1em]">
                  {receiptPayments[0]?.label ?? "No payment"}
                </span>
              </div>
            )}

            <footer className="mt-6 text-center">
              <p className="font-display text-xl italic leading-none">
                Thank you
              </p>
              <p className="mt-1.5 text-[9px] text-ink/50">
                Keep this receipt for returns
              </p>
              <p className="mt-3 text-[9px] uppercase tracking-[0.24em] text-ink/45">
                {receipt.invoiceNumber}
              </p>
            </footer>
          </article>
        </div>

        {/* Actions sit outside the receipt paper */}
        <div className="mx-auto mt-6 max-w-[420px] space-y-4">
          <div className="rf-card p-5">
            <div className="flex items-center gap-2">
              <MessageCircle
                size={17}
                className="text-emerald-700"
              />

              <h2 className="text-sm font-semibold text-ink/90">
                Send receipt on WhatsApp
              </h2>
            </div>

            <div className="mt-3">
              <WhatsAppReceipt
                sale={receipt}
                store={store}
                onSent={() =>
                  showToast(
                    "WhatsApp opened — press Send in the chat.",
                    "success"
                  )
                }
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handlePrintReceipt}
              className="rf-button-secondary flex-1"
            >
              <Printer size={17} />
              Print receipt
            </button>

            <button
              type="button"
              onClick={() => setReceipt(null)}
              title="Start a new sale (F4)"
              className="rf-button-primary flex-1"
            >
              <RotateCcw size={17} />
              New sale
              <kbd className="ml-1 rounded bg-paper-light/20 px-1 py-0.5 text-[10px] font-bold">
                F4
              </kbd>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- Checkout ---------------- */

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ShoppingCart}
        eyebrow="Point of sale"
        title="Checkout"
        subtitle="Scan products, review the order and complete payment."
        actions={
          cart.length > 0 && (
            <span className="rf-badge-info">
              {cart.length} item{cart.length === 1 ? "" : "s"} in order
            </span>
          )
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        {/* Left */}
        <section className="space-y-6">
          {/* Barcode scanner */}
          <div className="rf-card p-5">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <p className="font-label text-[9px] font-medium uppercase tracking-[0.16em] text-ink/45">
                  Barcode
                </p>

                <h2 className="mt-0.5 text-base font-semibold tracking-[-0.01em] text-ink">
                  Scan product
                </h2>

                <p className="mt-0.5 text-sm text-ink/55">
                  Scan a barcode or search
                  manually.
                </p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundOn;

                    setSoundOn(next);
                    setScanSoundEnabled(next);
                  }}
                  className="rf-icon-button"
                  title={
                    soundOn
                      ? "Mute scan beeps"
                      : "Enable scan beeps"
                  }
                  aria-label={
                    soundOn
                      ? "Mute scan beeps"
                      : "Enable scan beeps"
                  }
                  aria-pressed={soundOn}
                >
                  {soundOn ? (
                    <Volume2 size={17} />
                  ) : (
                    <VolumeX size={17} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCameraEnabled(
                      (value) => !value
                    )
                  }
                  className={
                    cameraEnabled
                      ? "rf-button-danger"
                      : "rf-button-secondary"
                  }
                >
                  <Camera size={17} />

                  {cameraEnabled
                    ? "Disable camera"
                    : "Camera"}
                </button>
              </div>
            </div>

            {cameraEnabled && (
              <div className="mb-5 overflow-hidden rounded-xl border border-ink/10">
                <CameraScanner
                  enabled={
                    cameraEnabled
                  }
                  onScan={
                    handleCameraScan
                  }
                />
              </div>
            )}

            <div>
              <label className="rf-label">
                Barcode
              </label>

              <div className="relative">
                {scanFlash && (
                  <div
                    key={scanFlash.key}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-10 rounded-xl ${
                      scanFlash.kind === "ok"
                        ? "rf-scan-ok"
                        : "rf-scan-error"
                    }`}
                  />
                )}

                <ScanBarcode
                  size={19}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/45"
                />

                <input
                  ref={inputRef}
                  value={barcodeInput}
                  onChange={(e) => {
                    setBarcodeInput(
                      e.target.value
                    );
                    setScanError(null);
                    setScanNotice(null);
                  }}
                  onKeyDown={
                    handleScan
                  }
                  placeholder="Scan or type barcode and press Enter"
                  aria-label="Barcode"
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  className="rf-input pl-10"
                  autoFocus
                />
              </div>

              <div
                role="status"
                aria-live="polite"
                className="mt-2 min-h-9"
              >
                {scanError ? (
                  <p className="rounded-md border border-red-600/25 bg-red-600/10 px-2.5 py-1.5 text-sm text-red-700">
                    {scanError}
                  </p>
                ) : scanNotice ? (
                  <p className="rounded-md border border-emerald-700/20 bg-emerald-700/10 px-2.5 py-1.5 text-sm font-medium text-emerald-800">
                    {scanNotice}
                  </p>
                ) : (
                  <p className="text-xs text-ink/45">
                    <kbd className="rounded border border-ink/10 bg-paper px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink/55">
                      F2
                    </kbd>{" "}
                    scan ·{" "}
                    <kbd className="rounded border border-ink/10 bg-paper px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink/55">
                      F4
                    </kbd>{" "}
                    pay ·{" "}
                    <kbd className="rounded border border-ink/10 bg-paper px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink/55">
                      Esc
                    </kbd>{" "}
                    clear
                  </p>
                )}
              </div>
            </div>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-ink/10" />

              <span className="text-xs font-medium uppercase tracking-wide text-ink/45">
                or
              </span>

              <div className="h-px flex-1 bg-ink/10" />
            </div>

            <div>
              <label className="rf-label">
                Search products
              </label>

              <ProductSearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search by name, category or barcode..."
              />

              {searchQuery && (
                <div className="mt-2 overflow-hidden rounded-xl border border-ink/10 bg-paper-light">
                  {products
                    .filter(
                      (product) =>
                        product.name
                          .toLowerCase()
                          .includes(
                            searchQuery.toLowerCase()
                          ) ||
                        (
                          product.category ||
                          ""
                        )
                          .toLowerCase()
                          .includes(
                            searchQuery.toLowerCase()
                          ) ||
                        product.barcode
                          .toLowerCase()
                          .includes(
                            searchQuery.toLowerCase()
                          )
                    )
                    .slice(0, 8)
                    .map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => {
                          if (
                            product.stock >
                            0
                          ) {
                            addToCart(
                              product
                            );

                            setSearchQuery(
                              ""
                            );
                          }
                        }}
                        disabled={
                          product.stock ===
                          0
                        }
                        className="flex w-full items-center justify-between gap-4 border-b border-ink/[0.07] px-4 py-3 text-left transition last:border-b-0 hover:bg-paper disabled:opacity-40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink/90">
                            {product.name}
                          </p>

                          <p className="mt-1 text-xs text-ink/45">
                            {product.category ||
                              "Uncategorized"}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold text-ink/90">
                            ₹
                            {product.sellingPrice.toFixed(
                              2
                            )}
                          </p>

                          <p className="text-xs text-ink/45">
                            {product.stock}{" "}
                            available
                          </p>
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Cart */}
          <div className="rf-card overflow-hidden">
            <div className="rf-card-header">
              <div>
                <h2 className="rf-section-title">Cart</h2>

                <p className="rf-section-subtitle">
                  {cart.length} product
                  {cart.length === 1
                    ? ""
                    : "s"}{" "}
                  in order
                </p>
              </div>

              <ShoppingCart
                size={20}
                className="text-indigo-700"
              />
            </div>

            {cart.length === 0 ? (
              <EmptyState
                icon={ShoppingCart}
                title="Your cart is empty"
                message="Scan a product or search for one to begin."
              />
            ) : (
              <div className="divide-y divide-ink/[0.07]">
                {cart.map((item) => (
                  <div
                    key={
                      item.product.id
                    }
                    className="p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-ink/90">
                          {
                            item.product
                              .name
                          }
                        </h3>

                        <p className="mt-1 text-xs text-ink/45">
                          ₹
                          {item.product.sellingPrice.toFixed(
                            2
                          )}{" "}
                          each
                        </p>

                        {item.product.taxRate > 0 && (
                          <span className="mt-1 inline-flex rounded bg-ink/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink/55">
                            Incl.{" "}
                            {formatTaxRate(
                              item.product.taxRate
                            )}
                            % GST
                          </span>
                        )}
                      </div>

                      <p className="font-semibold tabular-nums text-ink">
                        ₹
                        {(
                          item.product
                            .sellingPrice *
                          item.quantity
                        ).toFixed(2)}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <QuantityStepper
                        value={item.quantity}
                        label={item.product.name}
                        disabled={submitting}
                        onChange={(quantity) =>
                          updateQuantity(
                            item.product.id,
                            quantity
                          )
                        }
                      />

                      <button
                        type="button"
                        onClick={() =>
                          removeItem(
                            item.product
                              .id
                          )
                        }
                        disabled={submitting}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-40"
                      >
                        <Trash2
                          size={14}
                        />
                        Remove
                      </button>
                    </div>

                    {item.quantity >
                      item.product.stock && (
                      <p className="mt-3 text-xs font-semibold text-amber-700">
                        Only{" "}
                        {item.product.stock}{" "}
                        in stock
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right */}
        <aside className="rf-card h-fit xl:sticky xl:top-24">
          <div className="rf-card-header">
            <div>
              <h2 className="rf-section-title">Order summary</h2>

              <p className="rf-section-subtitle">Review payment details.</p>
            </div>
          </div>

          <div className="space-y-5 p-5">
            {/* Discount */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-semibold text-ink/80">
                  Discount
                </label>

                {applicableDiscounts.length > 0 && (
                  <div className="flex rounded-lg border border-ink/10 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode("manual");
                        setSelectedDiscountId(null);
                      }}
                      className={`px-2.5 py-1 transition ${
                        discountMode === "manual"
                          ? "bg-indigo-700 text-white"
                          : "text-ink/55 hover:bg-paper"
                      }`}
                    >
                      Manual
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode("scheduled");
                        setDiscount(0);
                      }}
                      className={`px-2.5 py-1 transition ${
                        discountMode === "scheduled"
                          ? "bg-indigo-700 text-white"
                          : "text-ink/55 hover:bg-paper"
                      }`}
                    >
                      Scheduled
                    </button>
                  </div>
                )}
              </div>

              {discountMode === "scheduled" ? (
                applicableDiscounts.length === 0 ? (
                  <p className="rounded-lg bg-paper p-2 text-xs text-ink/55">
                    No scheduled discounts are running right now.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {applicableDiscounts.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setSelectedDiscountId(
                            selectedDiscountId === d.id ? null : d.id
                          )
                        }
                        disabled={submitting}
                        className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition disabled:opacity-50 ${
                          selectedDiscountId === d.id
                            ? "border-indigo-700 bg-indigo-700/10 text-indigo-800"
                            : "border-ink/10 bg-paper-light text-ink/70 hover:bg-paper"
                        }`}
                      >
                        <Tag size={15} className="shrink-0" />

                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {d.name}
                          </span>

                          <span className="block text-xs text-ink/45">
                            {d.type === "PERCENTAGE"
                              ? `${d.value}% off`
                              : `₹${d.value.toFixed(2)} off`}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )
              ) : (
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink/45">
                    ₹
                  </span>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={
                      discount || ""
                    }
                    disabled={submitting}
                    onChange={(e) =>
                      setDiscount(
                        parseFloat(
                          e.target.value
                        ) || 0
                      )
                    }
                    className="rf-input pl-8"
                    placeholder="0.00"
                  />
                </div>
              )}
            </div>

            {/* Payment */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink/80">
                  Payment method
                </p>

                <div
                  role="group"
                  aria-label="Payment mode"
                  className="flex overflow-hidden rounded-lg border border-ink/10 text-xs font-semibold"
                >
                  <button
                    type="button"
                    onClick={() => handlePaymentModeChange("single")}
                    disabled={submitting}
                    aria-pressed={paymentMode === "single"}
                    className={`px-2.5 py-1 transition disabled:opacity-50 ${
                      paymentMode === "single"
                        ? "bg-indigo-700 text-white"
                        : "text-ink/55 hover:bg-paper"
                    }`}
                  >
                    Single
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePaymentModeChange("split")}
                    disabled={submitting}
                    aria-pressed={paymentMode === "split"}
                    className={`px-2.5 py-1 transition disabled:opacity-50 ${
                      paymentMode === "split"
                        ? "bg-indigo-700 text-white"
                        : "text-ink/55 hover:bg-paper"
                    }`}
                  >
                    Split
                  </button>
                </div>
              </div>

              {paymentMode === "single" ? (
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHOD_OPTIONS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => handleSelectSinglePayment(value)}
                      disabled={submitting}
                      aria-pressed={paymentMethod === value}
                      className={`rounded-xl border px-3 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                        paymentMethod === value
                          ? "border-indigo-700 bg-indigo-700/10 text-indigo-800"
                          : "border-ink/10 bg-paper-light text-ink/70 hover:bg-paper"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs leading-relaxed text-ink/45">
                    Enter the amount collected with each method. Entries must
                    add up to the sale total.
                  </p>

                  <div className="space-y-2">
                    {splitRows.map((row, index) => {
                      const parsed = parsePaymentAmount(row.amount);
                      const showError =
                        parsed.error !== null &&
                        (splitAttempted || row.amount.trim() !== "");
                      const errorId = `split-payment-error-${row.id}`;

                      return (
                        <div key={row.id}>
                          <div className="flex items-center gap-2">
                            <select
                              value={row.method}
                              onChange={(e) =>
                                updateSplitRow(row.id, {
                                  method: e.target.value as PaymentMethod,
                                })
                              }
                              disabled={submitting}
                              aria-label={`Payment ${index + 1} method`}
                              className="rf-input w-[92px] shrink-0 px-2 py-2"
                            >
                              {PAYMENT_METHOD_OPTIONS.map((option) => (
                                <option
                                  key={option.value}
                                  value={option.value}
                                >
                                  {option.label}
                                </option>
                              ))}
                            </select>

                            <div className="relative min-w-0 flex-1">
                              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-ink/45">
                                ₹
                              </span>

                              <input
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                value={row.amount}
                                onChange={(e) =>
                                  updateSplitRow(row.id, {
                                    amount: e.target.value,
                                  })
                                }
                                disabled={submitting}
                                placeholder="0.00"
                                aria-label={`Payment ${index + 1} amount`}
                                aria-invalid={showError || undefined}
                                aria-describedby={
                                  showError ? errorId : undefined
                                }
                                className={`rf-input py-2 pl-6 pr-2 text-right tabular-nums ${
                                  showError
                                    ? "border-red-600/60"
                                    : ""
                                }`}
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => removeSplitRow(row.id)}
                              disabled={
                                submitting || splitRows.length <= 1
                              }
                              title="Remove payment entry"
                              aria-label={`Remove payment ${index + 1}`}
                              className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg border border-ink/10 text-ink/45 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-35"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>

                          {showError && (
                            <p
                              id={errorId}
                              className="mt-1 text-xs font-medium text-red-700"
                            >
                              {parsed.error}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={addSplitRow}
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-ink/20 px-3 py-2 text-xs font-semibold text-ink/60 transition hover:border-indigo-700/40 hover:bg-indigo-700/5 hover:text-indigo-800 disabled:opacity-50"
                  >
                    <Plus size={14} />
                    Add payment entry
                  </button>

                  {totalCents <= 0 ? (
                    <p
                      role="status"
                      className="rounded-lg border border-amber-600/20 bg-amber-500/10 px-3 py-2 text-xs font-medium leading-relaxed text-amber-800"
                    >
                      Split payment needs a total greater than ₹0.00. Switch
                      to Single to complete this sale.
                    </p>
                  ) : splitDifferenceCents === 0 &&
                    !hasInvalidSplitRow ? (
                    <p
                      role="status"
                      className="rounded-lg border border-emerald-700/20 bg-emerald-700/10 px-3 py-2 text-xs font-semibold text-emerald-800"
                    >
                      Payments balance the total of ₹{total.toFixed(2)}.
                    </p>
                  ) : splitDifferenceCents > 0 ? (
                    <div
                      role="status"
                      className="flex items-center justify-between gap-3 rounded-lg border border-amber-600/20 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800"
                    >
                      <span>Remaining</span>

                      <span className="font-semibold tabular-nums">
                        ₹{(splitDifferenceCents / 100).toFixed(2)}
                      </span>
                    </div>
                  ) : splitDifferenceCents < 0 ? (
                    <div
                      role="status"
                      className="flex items-center justify-between gap-3 rounded-lg border border-red-600/25 bg-red-600/10 px-3 py-2 text-xs font-medium text-red-700"
                    >
                      <span>Overpaid by</span>

                      <span className="font-semibold tabular-nums">
                        ₹{
                          (-splitDifferenceCents / 100).toFixed(2)
                        }
                      </span>
                    </div>
                  ) : (
                    <p
                      role="status"
                      className="rounded-lg border border-amber-600/20 bg-amber-500/10 px-3 py-2 text-xs font-medium leading-relaxed text-amber-800"
                    >
                      Finish entering every payment amount.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="space-y-3 border-t border-ink/10 pt-5">
              <div className="flex justify-between text-sm">
                <span className="text-ink/55">
                  Subtotal
                </span>

                <span className="font-medium text-ink/90">
                  ₹
                  {subtotal.toFixed(
                    2
                  )}
                </span>
              </div>

              <div className="flex justify-between text-sm">
                <span className="text-ink/55">
                  Discount
                </span>

                <span className="font-medium text-emerald-600">
                  -₹
                  {discountAmount.toFixed(
                    2
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-ink/10 pt-4">
                <span className="text-sm font-semibold text-ink/70">
                  Total payable
                </span>

                <span className="text-3xl font-semibold tracking-[-0.04em] tabular-nums text-ink">
                  ₹
                  {total.toFixed(
                    2
                  )}
                </span>
              </div>

              <p className="text-xs text-ink/45">
                Prices include GST — the tax
                breakup is on the receipt.
              </p>
            </div>

            {checkoutError && (
              <div className="rounded-xl border border-red-600/25 bg-red-600/10 p-3 text-sm text-red-700">
                {checkoutError}
              </div>
            )}

            <button
              type="button"
              onClick={
                handleCheckout
              }
              disabled={
                cart.length === 0 ||
                submitting
              }
              title="Complete sale (F4)"
              className="rf-button-primary w-full py-3.5"
            >
              {submitting ? (
                "Processing…"
              ) : (
                <>
                  <span>
                    Complete sale · ₹
                    {total.toFixed(2)}
                  </span>

                  <kbd className="ml-2 rounded bg-paper-light/20 px-1.5 py-0.5 text-[10px] font-bold">
                    F4
                  </kbd>
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}