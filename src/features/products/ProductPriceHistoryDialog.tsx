"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ProductPriceFormDialog from "@/features/products/ProductPriceFormDialog";

type PriceStatus = "active" | "inactive" | "all";

type ProductPrice = {
  effdate: string;
  prodcode: string;
  unitprice: number;
  is_deleted: boolean;
  stamp: string | null;
};

type PriceCounts = {
  active: number;
  inactive: number;
  all: number;
};

type PriceResult = {
  prices?: ProductPrice[];
  currentDate?: string | null;
  counts?: PriceCounts | null;
  status?: PriceStatus;
  message?: string;
};

type ProductPriceHistoryDialogProps = {
  prodcode: string;
  description: string | null;
  unit: string | null;
  isProductActive: boolean;
  isAdmin: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

type FormMode = "add" | "edit";
type StatusAction = "delete" | "restore";

async function readResponse(response: Response): Promise<PriceResult> {
  try {
    return (await response.json()) as PriceResult;
  } catch {
    return { message: "The request could not be completed. Please try again." };
  }
}

export default function ProductPriceHistoryDialog({
  prodcode,
  description,
  unit,
  isProductActive,
  isAdmin,
  canAdd,
  canEdit,
  canDelete,
}: ProductPriceHistoryDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<PriceStatus>("active");
  const [prices, setPrices] = useState<ProductPrice[]>([]);
  const [counts, setCounts] = useState<PriceCounts | null>(null);
  const [currentDate, setCurrentDate] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [formMode, setFormMode] = useState<FormMode | null>(null);
  const [selectedPrice, setSelectedPrice] = useState<ProductPrice | null>(null);
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);

  const hasRowActions = isAdmin || canEdit || canDelete;

  async function loadPrices(filter: PriceStatus) {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await fetch(
        `/api/product/${encodeURIComponent(prodcode)}/prices?status=${filter}`,
        { cache: "no-store" },
      );
      const result = await readResponse(response);
      if (!response.ok) {
        setErrorMessage(
          result.message ?? "Unable to load price history. Please try again.",
        );
        return;
      }

      setPrices(result.prices ?? []);
      setCurrentDate(result.currentDate ?? null);
      setCounts(result.counts ?? null);
    } catch {
      setErrorMessage("Unable to load price history. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  function openHistory() {
    const initialStatus: PriceStatus = "active";
    setStatus(initialStatus);
    setNotice("");
    setErrorMessage("");
    setIsOpen(true);
    void loadPrices(initialStatus);
  }

  async function refreshAfterMutation(message: string) {
    setFormMode(null);
    setSelectedPrice(null);
    setStatusAction(null);
    setNotice(message);
    await loadPrices(status);
    router.refresh();
  }

  async function confirmStatusAction() {
    if (!selectedPrice || !statusAction) {
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    const path =
      `/api/product/${encodeURIComponent(prodcode)}/prices/` +
      encodeURIComponent(selectedPrice.effdate);

    try {
      const response = await fetch(
        statusAction === "delete" ? path : `${path}/restore`,
        { method: statusAction === "delete" ? "DELETE" : "POST" },
      );
      const result = await readResponse(response);
      if (!response.ok) {
        setErrorMessage(
          result.message ??
            `Unable to ${statusAction} price. Please try again.`,
        );
        return;
      }

      await refreshAfterMutation(
        result.message ??
          (statusAction === "delete" ? "Price marked inactive." : "Price restored."),
      );
    } catch {
      setErrorMessage(
        `Unable to ${statusAction} price. Please try again.`,
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <button
        className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
        type="button"
        aria-haspopup="dialog"
        aria-label={`Price history for product ${prodcode}`}
        onClick={openHistory}
      >
        Prices
      </button>

      {isOpen ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !isLoading &&
              !isSaving &&
              !formMode &&
              !statusAction
            ) {
              setIsOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Escape" &&
              !isLoading &&
              !isSaving &&
              !formMode &&
              !statusAction
            ) {
              setIsOpen(false);
            }
          }}
        >
          <section
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_12px_36px_rgb(20_45_39_/_18%)] sm:p-7"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`price-history-${prodcode}-title`}
          >
            <header className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2
                  className="text-xl font-semibold text-hope-forest"
                  id={`price-history-${prodcode}-title`}
                >
                  Price history
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  {prodcode} — {description?.trim() || "Product"} · {unit ?? ""}
                </p>
              </div>
              <button
                className="min-h-9 rounded-[6px] border border-hope-border px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                type="button"
                disabled={isLoading || isSaving || Boolean(formMode || statusAction)}
                aria-label="Close price history"
                onClick={() => setIsOpen(false)}
              >
                Close
              </button>
            </header>

            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <p className="text-sm text-hope-ink/80">
                Effective prices for this product.
              </p>
              {isProductActive && canAdd ? (
                <button
                  className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  type="button"
                  onClick={() => {
                    setSelectedPrice(null);
                    setFormMode("add");
                    setErrorMessage("");
                  }}
                >
                  Add price
                </button>
              ) : null}
            </div>

            {isAdmin && counts ? (
              <nav
                className="mb-4 flex flex-wrap gap-2"
                aria-label="Price status filter"
              >
                {(
                  [
                    ["active", counts.active],
                    ["inactive", counts.inactive],
                    ["all", counts.all],
                  ] as const
                ).map(([filter, count]) => (
                  <button
                    className={`inline-flex min-h-9 items-center rounded-[6px] border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 ${
                      status === filter
                        ? "border-hope-green-2 bg-hope-sage text-hope-forest"
                        : "border-hope-border bg-white text-hope-forest hover:bg-hope-ivory"
                    }`}
                    type="button"
                    key={filter}
                    aria-current={status === filter ? "page" : undefined}
                    onClick={() => {
                      setStatus(filter);
                      setNotice("");
                      void loadPrices(filter);
                    }}
                  >
                    {filter === "all"
                      ? `All (${count})`
                      : `${filter === "active" ? "Active" : "Inactive"} (${count})`}
                  </button>
                ))}
              </nav>
            ) : null}

            {notice ? (
              <p className="mb-3 text-sm text-hope-forest" role="status">
                {notice}
              </p>
            ) : null}
            {errorMessage ? (
              <p className="mb-3 text-sm text-red-800" role="alert">
                {errorMessage}
              </p>
            ) : null}

            <section
              className="overflow-hidden rounded-[10px] border border-hope-border"
              aria-label="Price history rows"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                    <tr>
                      <th className="px-4 py-3" scope="col">Effective date</th>
                      <th className="px-4 py-3" scope="col">Unit price</th>
                      {isAdmin ? (
                        <>
                          <th className="px-4 py-3" scope="col">Status</th>
                          <th className="px-4 py-3" scope="col">Stamp</th>
                        </>
                      ) : null}
                      {hasRowActions ? (
                        <th className="px-4 py-3" scope="col">Actions</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hope-border">
                    {isLoading ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-sm text-hope-ink/75"
                          colSpan={
                            (isAdmin ? 4 : 2) + (hasRowActions ? 1 : 0)
                          }
                        >
                          Loading prices...
                        </td>
                      </tr>
                    ) : prices.length === 0 ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-sm text-hope-ink/75"
                          colSpan={
                            (isAdmin ? 4 : 2) + (hasRowActions ? 1 : 0)
                          }
                        >
                          No prices found.
                        </td>
                      </tr>
                    ) : (
                      prices.map((price) => {
                        const inactive = price.is_deleted;
                        const canMutate =
                          isProductActive && !inactive;
                        return (
                          <tr
                            className={
                              inactive
                                ? "bg-hope-ivory text-hope-ink/75"
                                : "hover:bg-hope-sage/30"
                            }
                            key={price.effdate}
                          >
                            <td className="px-4 py-3 font-medium text-hope-forest">
                              {price.effdate}
                            </td>
                            <td className="px-4 py-3">
                              {price.unitprice.toFixed(2)}
                              {currentDate === price.effdate && !inactive ? (
                                <span className="ml-2 inline-flex rounded-full bg-hope-sage px-2 py-0.5 text-[10px] font-bold text-hope-forest">
                                  Current
                                </span>
                              ) : null}
                            </td>
                            {isAdmin ? (
                              <>
                                <td className="px-4 py-3">
                                  {inactive ? "Inactive" : "Active"}
                                </td>
                                <td className="px-4 py-3">{price.stamp ?? ""}</td>
                              </>
                            ) : null}
                            {hasRowActions ? (
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-2">
                                  {canMutate && canEdit ? (
                                    <button
                                      className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                                      type="button"
                                      onClick={() => {
                                        setSelectedPrice(price);
                                        setFormMode("edit");
                                        setErrorMessage("");
                                      }}
                                    >
                                      Edit
                                    </button>
                                  ) : null}
                                  {canMutate && canDelete ? (
                                    <button
                                      className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                                      type="button"
                                      onClick={() => {
                                        setSelectedPrice(price);
                                        setStatusAction("delete");
                                        setErrorMessage("");
                                      }}
                                    >
                                      Delete
                                    </button>
                                  ) : null}
                                  {isProductActive && inactive && isAdmin ? (
                                    <button
                                      className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                                      type="button"
                                      onClick={() => {
                                        setSelectedPrice(price);
                                        setStatusAction("restore");
                                        setErrorMessage("");
                                      }}
                                    >
                                      Restore
                                    </button>
                                  ) : null}
                                  {(!canMutate || (!canEdit && !canDelete)) &&
                                  !(isProductActive && inactive && isAdmin) ? (
                                    <span className="text-hope-ink/70">—</span>
                                  ) : null}
                                </div>
                              </td>
                            ) : null}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-hope-border px-4 py-3 text-xs text-hope-ink/70">
                Newest effective date first · Current means latest date not in the future.
              </p>
            </section>
          </section>
          {formMode === "add" ? (
            <ProductPriceFormDialog
              mode="add"
              prodcode={prodcode}
              description={description}
              unit={unit}
              onClose={() => {
                setFormMode(null);
                setSelectedPrice(null);
              }}
              onSaved={(message) => void refreshAfterMutation(message)}
            />
          ) : formMode === "edit" && selectedPrice ? (
            <ProductPriceFormDialog
              mode="edit"
              prodcode={prodcode}
              description={description}
              unit={unit}
              price={{
                effdate: selectedPrice.effdate,
                unitprice: selectedPrice.unitprice,
              }}
              onClose={() => {
                setFormMode(null);
                setSelectedPrice(null);
              }}
              onSaved={(message) => void refreshAfterMutation(message)}
            />
          ) : null}
          {statusAction && selectedPrice ? (
            <div
              className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isSaving) {
                  setStatusAction(null);
                  setSelectedPrice(null);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !isSaving) {
                  setStatusAction(null);
                  setSelectedPrice(null);
                }
              }}
            >
              <section
                className="w-full max-w-[420px] rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_12px_36px_rgb(20_45_39_/_18%)]"
                role="dialog"
                aria-modal="true"
                aria-labelledby={`price-${statusAction}-${prodcode}-${selectedPrice.effdate}-title`}
              >
                <h2
                  className="text-xl font-semibold text-hope-forest"
                  id={`price-${statusAction}-${prodcode}-${selectedPrice.effdate}-title`}
                >
                  {statusAction === "delete" ? "Delete price?" : "Restore price?"}
                </h2>
                <p className="mt-3 text-sm leading-6 text-hope-ink/80">
                  {statusAction === "delete"
                    ? `The price effective ${selectedPrice.effdate} will be marked inactive. An Admin can restore it later.`
                    : `Restore the price effective ${selectedPrice.effdate}? It will become active again.`}
                </p>
                {errorMessage ? (
                  <p className="mt-3 text-sm text-red-800" role="alert">
                    {errorMessage}
                  </p>
                ) : null}
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    className="min-h-10 rounded-[6px] border border-hope-border px-4 text-sm font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setStatusAction(null);
                      setSelectedPrice(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    className="min-h-10 rounded-[6px] bg-hope-forest px-4 text-sm font-semibold text-white transition-colors hover:bg-hope-green-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 disabled:cursor-not-allowed disabled:opacity-60"
                    type="button"
                    disabled={isSaving}
                    onClick={() => void confirmStatusAction()}
                  >
                    {isSaving
                      ? "Saving..."
                      : statusAction === "delete"
                        ? "Delete price"
                        : "Restore price"}
                  </button>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
