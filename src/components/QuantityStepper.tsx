import { useState } from "react";
import { Minus, Plus } from "lucide-react";

interface QuantityStepperProps {
  value: number;
  onChange: (quantity: number) => void;
  /** Product name, used to label the controls for screen readers. */
  label: string;
  disabled?: boolean;
}

/**
 * Cart quantity control.
 *
 * The buttons are one tap each; the middle is a real input so a
 * cashier can type 12 instead of tapping eleven times. A local draft
 * lets the field be cleared mid-edit without pushing 0 into the cart
 * and removing the row before the next digit arrives.
 */
export default function QuantityStepper({
  value,
  onChange,
  label,
  disabled = false,
}: QuantityStepperProps) {
  const [draft, setDraft] = useState<string | null>(null);

  function handleChange(text: string) {
    setDraft(text);

    if (text === "") return;

    const parsed = Number(text);

    if (Number.isFinite(parsed) && parsed >= 1) {
      onChange(Math.floor(parsed));
    }
  }

  // The buttons act on the cart value, so drop any text the cashier was
  // mid-way through typing. Otherwise a stale draft would keep showing
  // in the field after the stepper moved the quantity.
  function step(quantity: number) {
    setDraft(null);
    onChange(quantity);
  }

  return (
    <div className="flex items-center rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => step(value - 1)}
        disabled={disabled}
        aria-label={`Decrease ${label} quantity`}
        className="p-2.5 text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
      >
        <Minus size={15} />
      </button>

      <input
        value={draft ?? String(value)}
        onChange={(event) => handleChange(event.target.value.replace(/\D/g, ""))}
        onFocus={(event) => {
          setDraft(String(value));
          event.currentTarget.select();
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }

          if (event.key === "Escape") {
            setDraft(null);
            event.currentTarget.blur();
          }
        }}
        inputMode="numeric"
        aria-label={`${label} quantity`}
        disabled={disabled}
        className="w-12 border-0 bg-transparent p-0 text-center text-sm font-semibold tabular-nums text-slate-700 focus:border-0 focus:shadow-none"
      />

      <button
        type="button"
        onClick={() => step(value + 1)}
        disabled={disabled}
        aria-label={`Increase ${label} quantity`}
        className="p-2.5 text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
      >
        <Plus size={15} />
      </button>
    </div>
  );
}
