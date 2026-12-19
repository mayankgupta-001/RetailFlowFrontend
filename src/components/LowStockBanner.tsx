import { TriangleAlert } from "lucide-react";

import type { Product } from "../types";

interface LowStockBannerProps {
  products: Product[];
}

export default function LowStockBanner({ products }: LowStockBannerProps) {
  const lowStock = products.filter((p) => p.stock <= p.minStock);

  if (lowStock.length === 0) return null;

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-400/10 p-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ochre text-ink">
          <TriangleAlert size={17} />
        </div>

        <div className="min-w-0">
          <p className="font-label text-[9px] font-medium uppercase tracking-[0.16em] text-amber-900/60">
            Stock watch
          </p>

          <p className="mt-0.5 text-sm font-semibold text-ink">
            {lowStock.length} product{lowStock.length > 1 ? "s" : ""} running
            low on stock
          </p>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {lowStock.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-ink/10 bg-paper-light px-2.5 py-1 text-xs font-medium text-ink/80"
              >
                {p.name}

                <span className="font-label text-[10px] tabular-nums text-amber-800">
                  {p.stock} left
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
