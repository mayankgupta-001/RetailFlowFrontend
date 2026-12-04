import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Camera,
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

  async function handleCheckout() {
    if (inFlight.current || cart.length === 0) {
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    setCheckoutError(null);

    // Same cart + same money = same key. Editing the cart, discount or
    // payment method changes the fingerprint and therefore the key.
    const lines = cart
      .map((item) => [item.product.id, item.quantity] as const)
      .sort((a, b) => a[0] - b[0]);

    const fingerprint = JSON.stringify({
      lines,
      discount: discountMode === "scheduled" ? 0 : discount,
      discountId:
        discountMode === "scheduled" ? selectedDiscountId : null,
      paymentMethod,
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
          paymentMethod,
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
    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <ShoppingCart size={26} />
          </div>

          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Sale complete
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Invoice{" "}
            <span className="font-mono font-semibold text-slate-700">
              {receipt.invoiceNumber}
            </span>
          </p>
        </div>

        <div className="rf-card overflow-hidden">
          <div className="rf-card-header bg-slate-50/70">
            <h2 className="rf-section-title">Receipt</h2>
          </div>

          <div className="divide-y divide-slate-100">
            {receipt.items.map(
              (item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {item.productName}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {item.quantity} × ₹
                      {(
                        item.subtotal /
                        item.quantity
                      ).toFixed(2)}
                    </p>
                  </div>

                  <p className="font-semibold text-slate-900">
                    ₹
                    {item.subtotal.toFixed(
                      2
                    )}
                  </p>
                </div>
              )
            )}
          </div>

          <div className="space-y-3 border-t border-slate-200 p-5">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">
                Subtotal
              </span>

              <span className="font-medium text-slate-800">
                ₹
                {receipt.subtotal.toFixed(
                  2
                )}
              </span>
            </div>

            <div className="flex justify-between text-sm">
              <span className="text-slate-500">
                Discount
              </span>

              <span className="font-medium text-emerald-600">
                -₹
                {receipt.discount.toFixed(
                  2
                )}
              </span>
            </div>

            {receipt.taxAmount != null && (
              <>
                {groupTaxByRate(receipt.items).map(
                  (group) => (
                    <div
                      key={group.rate}
                      className="space-y-1 border-t border-dashed border-slate-200 pt-3 text-xs text-slate-500"
                    >
                      <div className="flex justify-between">
                        <span>
                          Taxable value (
                          {formatTaxRate(group.rate)}
                          %)
                        </span>

                        <span>
                          ₹
                          {group.taxableAmount.toFixed(
                            2
                          )}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span>
                          CGST{" "}
                          {formatTaxRate(group.rate / 2)}
                          %
                        </span>

                        <span>
                          ₹
                          {group.cgstAmount.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span>
                          SGST{" "}
                          {formatTaxRate(group.rate / 2)}
                          %
                        </span>

                        <span>
                          ₹
                          {group.sgstAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )
                )}
              </>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="font-semibold text-slate-700">
                Total
              </span>

              <span className="text-2xl font-bold text-slate-900">
                ₹
                {receipt.total.toFixed(
                  2
                )}
              </span>
            </div>

            <p className="text-sm text-slate-500">
              Paid via{" "}
              <span className="font-semibold text-slate-700">
                {receipt.paymentMethod}
              </span>
            </p>
          </div>

          <div className="border-t border-slate-200 p-5">
            <div className="flex items-center gap-2">
              <MessageCircle
                size={17}
                className="text-emerald-600"
              />

              <h2 className="text-sm font-semibold text-slate-800">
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

          <div className="flex gap-3 border-t border-slate-200 bg-slate-50 p-5">
            <button
              type="button"
              onClick={
                handlePrintReceipt
              }
              className="rf-button-secondary flex-1"
            >
              <Printer size={17} />
              Print receipt
            </button>

            <button
              type="button"
              onClick={() =>
                setReceipt(null)
              }
              title="Start a new sale (F4)"
              className="rf-button-primary flex-1"
            >
              <RotateCcw size={17} />
              New sale
              <kbd className="ml-1 rounded bg-white/20 px-1 py-0.5 text-[10px] font-bold">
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
                <h2 className="font-bold text-slate-900">
                  Scan product
                </h2>

                <p className="mt-1 text-sm text-slate-500">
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
              <div className="mb-5 overflow-hidden rounded-xl border border-slate-200">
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
              <label className="mb-2 block text-sm font-semibold text-slate-700">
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
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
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
                  <p className="rounded-lg bg-red-50 p-2 text-sm text-red-600">
                    {scanError}
                  </p>
                ) : scanNotice ? (
                  <p className="rounded-lg bg-emerald-50 p-2 text-sm font-medium text-emerald-700">
                    {scanNotice}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                      F2
                    </kbd>{" "}
                    scan ·{" "}
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                      F4
                    </kbd>{" "}
                    pay ·{" "}
                    <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                      Esc
                    </kbd>{" "}
                    clear
                  </p>
                )}
              </div>
            </div>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />

              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                or
              </span>

              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Search products
              </label>

              <ProductSearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search by name, category or barcode..."
              />

              {searchQuery && (
                <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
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
                        className="flex w-full items-center justify-between gap-4 border-b border-slate-100 px-4 py-3 text-left transition last:border-b-0 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {product.name}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {product.category ||
                              "Uncategorized"}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold text-slate-800">
                            ₹
                            {product.sellingPrice.toFixed(
                              2
                            )}
                          </p>

                          <p className="text-xs text-slate-400">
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
                className="text-indigo-500"
              />
            </div>

            {cart.length === 0 ? (
              <EmptyState
                icon={ShoppingCart}
                title="Your cart is empty"
                message="Scan a product or search for one to begin."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {cart.map((item) => (
                  <div
                    key={
                      item.product.id
                    }
                    className="p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-800">
                          {
                            item.product
                              .name
                          }
                        </h3>

                        <p className="mt-1 text-xs text-slate-400">
                          ₹
                          {item.product.sellingPrice.toFixed(
                            2
                          )}{" "}
                          each
                        </p>

                        {item.product.taxRate > 0 && (
                          <span className="mt-1 inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                            Incl.{" "}
                            {formatTaxRate(
                              item.product.taxRate
                            )}
                            % GST
                          </span>
                        )}
                      </div>

                      <p className="font-bold text-slate-900">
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
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 hover:text-red-600 disabled:opacity-40"
                      >
                        <Trash2
                          size={14}
                        />
                        Remove
                      </button>
                    </div>

                    {item.quantity >
                      item.product.stock && (
                      <p className="mt-3 text-xs font-semibold text-amber-600">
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
                <label className="text-sm font-semibold text-slate-700">
                  Discount
                </label>

                {applicableDiscounts.length > 0 && (
                  <div className="flex rounded-lg border border-slate-200 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode("manual");
                        setSelectedDiscountId(null);
                      }}
                      className={`px-2.5 py-1 transition ${
                        discountMode === "manual"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-500 hover:bg-slate-50"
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
                          ? "bg-indigo-600 text-white"
                          : "text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      Scheduled
                    </button>
                  </div>
                )}
              </div>

              {discountMode === "scheduled" ? (
                applicableDiscounts.length === 0 ? (
                  <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-500">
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
                            ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Tag size={15} className="shrink-0" />

                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {d.name}
                          </span>

                          <span className="block text-xs text-slate-400">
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
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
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
              <p className="mb-2 text-sm font-semibold text-slate-700">
                Payment method
              </p>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    [
                      "CASH",
                      "Cash",
                    ],
                    ["UPI", "UPI"],
                    [
                      "CARD",
                      "Card",
                    ],
                  ] as const
                ).map(
                  ([
                    value,
                    label,
                  ]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() =>
                        setPaymentMethod(
                          value
                        )
                      }
                      disabled={submitting}
                      className={`rounded-xl border px-3 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                        paymentMethod ===
                        value
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {label}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Totals */}
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">
                  Subtotal
                </span>

                <span className="font-medium text-slate-800">
                  ₹
                  {subtotal.toFixed(
                    2
                  )}
                </span>
              </div>

              <div className="flex justify-between text-sm">
                <span className="text-slate-500">
                  Discount
                </span>

                <span className="font-medium text-emerald-600">
                  -₹
                  {discountAmount.toFixed(
                    2
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                <span className="text-sm font-semibold text-slate-600">
                  Total payable
                </span>

                <span className="text-3xl font-bold tracking-tight text-slate-900">
                  ₹
                  {total.toFixed(
                    2
                  )}
                </span>
              </div>

              <p className="text-xs text-slate-400">
                Prices include GST — the tax
                breakup is on the receipt.
              </p>
            </div>

            {checkoutError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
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
              className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700 disabled:bg-slate-300 disabled:shadow-none"
            >
              {submitting ? (
                "Processing…"
              ) : (
                <>
                  <span>
                    Complete sale · ₹
                    {total.toFixed(2)}
                  </span>

                  <kbd className="ml-2 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold">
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