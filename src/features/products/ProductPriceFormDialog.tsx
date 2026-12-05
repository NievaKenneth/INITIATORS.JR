"use client";

import { useId, useState, type FormEvent } from "react";
import type {
  ProductPriceInputErrors,
  ProductPriceInputField,
} from "@/lib/product-price-input";

type ProductPrice = {
  effdate: string;
  unitprice: number;
};

type ProductPriceFormSharedProps = {
  prodcode: string;
  description: string | null;
  unit: string | null;
  onClose: () => void;
  onSaved: (message: string) => void;
};

type ProductPriceFormDialogProps = ProductPriceFormSharedProps &
  (
    | { mode: "add"; price?: never }
    | { mode: "edit"; price: ProductPrice }
  );

type ApiResult = {
  errors?: ProductPriceInputErrors;
  message?: string;
};

const fieldClass =
  "min-h-[42px] w-full rounded-[6px] border border-hope-border bg-white px-3 py-2 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2";
const labelClass = "text-xs font-semibold text-hope-ink";

async function readResponse(response: Response): Promise<ApiResult> {
  try {
    return (await response.json()) as ApiResult;
  } catch {
    return {
      message: "The request could not be completed. Please try again.",
    };
  }
}

export default function ProductPriceFormDialog({
  mode,
  prodcode,
  description,
  unit,
  price,
  onClose,
  onSaved,
}: ProductPriceFormDialogProps) {
  const id = useId();
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ProductPriceInputErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const editPrice = mode === "edit" ? price : null;
  const isEditing = editPrice !== null;
  const titleId = `${id}-title`;

  function clearFieldError(field: ProductPriceInputField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormMessage("");
  }

  async function savePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const body = {
      ...(isEditing
        ? {}
        : { effectiveDate: String(formData.get("effectiveDate") ?? "") }),
      unitPrice: String(formData.get("unitPrice") ?? ""),
    };

    try {
      const path = editPrice
        ? `/api/product/${encodeURIComponent(prodcode)}/prices/${encodeURIComponent(editPrice.effdate)}`
        : `/api/product/${encodeURIComponent(prodcode)}/prices`;
      const response = await fetch(path, {
        method: editPrice ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await readResponse(response);
      if (!response.ok) {
        setFieldErrors(result.errors ?? {});
        setFormMessage(
          result.message ?? "Check the price details and try again.",
        );
        return;
      }

      onSaved(result.message ?? (isEditing ? "Price updated." : "Price added."));
    } catch {
      setFormMessage(
        `Unable to ${isEditing ? "update" : "add"} price. Please try again.`,
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onClose();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isSaving) {
          onClose();
        }
      }}
    >
      <section
        className="max-h-[90vh] w-full max-w-[460px] overflow-y-auto rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_12px_36px_rgb(20_45_39_/_18%)] sm:p-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="mb-6">
          <h2
            className="text-xl font-semibold text-hope-forest"
            id={titleId}
          >
            {isEditing ? "Edit price" : "Add price"}
          </h2>
          <p className="mt-1 text-sm text-hope-ink/75">
            {isEditing
              ? "Update the unit price."
              : "Set an effective date and unit price."}
          </p>
        </header>

        <form className="grid gap-4" onSubmit={savePrice} noValidate>
          <div className="grid gap-1.5">
            <label className={labelClass} htmlFor={`${id}-product`}>
              Product
            </label>
            <input
              className={`${fieldClass} bg-hope-ivory text-hope-ink/75`}
              id={`${id}-product`}
              type="text"
              value={`${prodcode} — ${description?.trim() || "Product"} (${unit ?? ""})`}
              readOnly
              aria-readonly="true"
              aria-describedby={`${id}-product-hint`}
            />
            <p
              className="text-xs text-hope-ink/70"
              id={`${id}-product-hint`}
            >
              Product is locked.
            </p>
          </div>

          <div className="grid gap-1.5">
            <label className={labelClass} htmlFor={`${id}-effective-date`}>
              Effective date
            </label>
            <input
              className={`${fieldClass} ${isEditing ? "bg-hope-ivory text-hope-ink/75" : ""}`}
              id={`${id}-effective-date`}
              name="effectiveDate"
              type="date"
              defaultValue={
                editPrice?.effdate ?? new Date().toISOString().slice(0, 10)
              }
              readOnly={Boolean(editPrice)}
              disabled={Boolean(editPrice)}
              required={!editPrice}
              autoFocus={!editPrice}
              aria-invalid={Boolean(fieldErrors.effectiveDate)}
              aria-describedby={`${id}-effective-date-error ${id}-effective-date-hint`}
              onChange={() => clearFieldError("effectiveDate")}
            />
            <p
              className="min-h-4 text-xs text-red-800"
              id={`${id}-effective-date-error`}
              role="alert"
            >
              {fieldErrors.effectiveDate}
            </p>
            <p
              className="text-xs text-hope-ink/70"
              id={`${id}-effective-date-hint`}
            >
              {isEditing
                ? "Effective date is locked."
                : "Choose the date this price takes effect."}
            </p>
          </div>

          <div className="grid gap-1.5">
            <label className={labelClass} htmlFor={`${id}-unit-price`}>
              Unit price (greater than 0, max 2 decimal places)
            </label>
            <input
              className={fieldClass}
              id={`${id}-unit-price`}
              name="unitPrice"
              type="number"
              min="0.01"
              max="99999999.99"
              step="0.01"
              defaultValue={editPrice?.unitprice ?? ""}
              required
              autoFocus={isEditing}
              aria-invalid={Boolean(fieldErrors.unitPrice)}
              aria-describedby={`${id}-unit-price-error`}
              onChange={() => clearFieldError("unitPrice")}
            />
            <p
              className="min-h-4 text-xs text-red-800"
              id={`${id}-unit-price-error`}
              role="alert"
            >
              {fieldErrors.unitPrice}
            </p>
          </div>

          {formMessage ? (
            <p className="text-sm text-red-800" role="alert">
              {formMessage}
            </p>
          ) : null}

          <div className="mt-2 flex justify-end gap-3 border-t border-hope-border pt-4">
            <button
              className="min-h-10 rounded-[6px] border border-hope-border bg-white px-4 text-sm font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
              type="button"
              disabled={isSaving}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 disabled:cursor-wait disabled:opacity-60"
              type="submit"
              disabled={isSaving}
            >
              {isSaving ? "Saving..." : "Save price"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
