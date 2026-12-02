import { TriangleAlert } from "lucide-react";

import type { Product } from "../types";

interface LowStockBannerProps {
  products: Product[];
}

export default function LowStockBanner({ products }: LowStockBannerProps) {
  const lowStock = products.filter((p) => p.stock <= p.minStock);

  if (lowStock.length === 0) return null;

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
          <TriangleAlert size={17} />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-900">
            {lowStock.length} product{lowStock.length > 1 ? "s" : ""} running
            low on stock
          </p>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {lowStock.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2.5 py-1 text-xs font-medium text-amber-800"
              >
                {p.name}

                <span className="tabular-nums text-amber-500">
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
