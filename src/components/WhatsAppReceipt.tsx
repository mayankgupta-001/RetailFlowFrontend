import { useEffect, useRef, useState } from "react";

import { Send } from "lucide-react";

import type {
  SaleResponse,
  StoreSettings,
} from "../types";

import {
  WHATSAPP_LAST_NUMBER_KEY,
  normalizeWhatsAppNumber,
  openWhatsAppReceipt,
} from "../utils/whatsapp";

interface WhatsAppReceiptProps {
  sale: SaleResponse;
  store: StoreSettings | null;
  /** Called once the chat tab is open, e.g. to close a modal or toast. */
  onSent?: () => void;
  /** Called on Escape; only needed when the form sits in a modal. */
  onClose?: () => void;
  /** Focus the number field on mount (useful inside a modal). */
  autoFocus?: boolean;
}

function readRememberedNumber(): string {
  try {
    return sessionStorage.getItem(WHATSAPP_LAST_NUMBER_KEY) ?? "";
  } catch {
    // Private mode or storage disabled: start blank.
    return "";
  }
}

/**
 * Phone field plus "Send" for a WhatsApp receipt.
 *
 * The number is only used to build the wa.me link. It is remembered for
 * the rest of the browser session so the cashier does not retype it for
 * the next sale, and it never leaves the browser.
 */
export default function WhatsAppReceipt({
  sale,
  store,
  onSent,
  onClose,
  autoFocus = false,
}: WhatsAppReceiptProps) {
  const [phone, setPhone] = useState(readRememberedNumber);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (!onClose) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (!normalizeWhatsAppNumber(phone)) {
      setError(
        "Enter a 10-digit Indian mobile (starting 6-9), or include the country code with +."
      );
      return;
    }

    if (!openWhatsAppReceipt(sale, phone, store)) {
      setError(
        "Couldn't open WhatsApp. Allow pop-ups for this site and try again."
      );
      return;
    }

    try {
      sessionStorage.setItem(WHATSAPP_LAST_NUMBER_KEY, phone.trim());
    } catch {
      // Remembering the number is a convenience, not a requirement.
    }

    setError(null);
    onSent?.();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value);
            setError(null);
          }}
          placeholder="+91 98765 43210"
          aria-label="Customer WhatsApp number"
          aria-invalid={error !== null}
          inputMode="tel"
          type="tel"
          autoComplete="off"
          maxLength={20}
          className="rf-input"
        />

        <button
          type="submit"
          className="rf-button-primary shrink-0"
        >
          <Send size={16} />
          Send
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-600/10 p-2 text-xs text-red-600"
        >
          {error}
        </p>
      ) : (
        <p className="rf-hint">
          Opens WhatsApp with the invoice ready to send. The number stays
          in this browser tab only.
        </p>
      )}
    </form>
  );
}
