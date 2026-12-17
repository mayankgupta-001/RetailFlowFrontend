import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  totalPages: number;
  totalElements: number;
  /** Singular noun for the item count, e.g. "product". */
  itemLabel: string;
  loading?: boolean;
  onPageChange: (page: number) => void;
  className?: string;
}

export default function Pagination({
  page,
  totalPages,
  totalElements,
  itemLabel,
  loading = false,
  onPageChange,
  className,
}: PaginationProps) {
  if (totalElements === 0) return null;

  return (
    <div
      className={
        className ??
        "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
      }
    >
      <p className="text-xs text-slate-500">
        Page {page + 1} of {Math.max(totalPages, 1)} · {totalElements}{" "}
        {itemLabel}
        {totalElements === 1 ? "" : "s"}
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(0, page - 1))}
          disabled={page === 0 || loading}
          className="rf-button-secondary"
        >
          <ChevronLeft size={16} />
          Previous
        </button>

        <button
          type="button"
          onClick={() =>
            onPageChange(Math.min(Math.max(totalPages - 1, 0), page + 1))
          }
          disabled={page >= totalPages - 1 || loading}
          className="rf-button-secondary"
        >
          Next
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
