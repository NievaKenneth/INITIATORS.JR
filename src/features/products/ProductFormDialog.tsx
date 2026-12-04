"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  ProductInputErrors,
  ProductInputField,
  ProductUnit,
} from "@/lib/product-input";

type ProductRecord = {
  prodcode: string;
  description: string | null;
  unit: ProductUnit | null;
};

type ProductFormDialogProps =
  | { mode: "add" }
  | { mode: "edit"; product: ProductRecord };

type ApiResult = {
  errors?: ProductInputErrors;
  message?: string;
  prodcode?: string;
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

export default function ProductFormDialog(props: ProductFormDialogProps) {
  const router = useRouter();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingCode, setIsLoadingCode] = useState(false);
  const [productCode, setProductCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ProductInputErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [notice, setNotice] = useState("");
  const isEditing = props.mode === "edit";
  const product = isEditing ? props.product : null;
  const titleId = `${id}-title`;

  async function loadNextProductCode() {
    setIsLoadingCode(true);
    try {
      const response = await fetch("/api/product", { cache: "no-store" });
      const result = await readResponse(response);
      if (!response.ok || !result.prodcode) {
        setFormMessage(
          result.message ?? "Unable to generate a product code. Please try again.",
        );
        return;
      }
      setProductCode(result.prodcode);
    } catch {
      setFormMessage("Unable to generate a product code. Please try again.");
    } finally {
      setIsLoadingCode(false);
    }
  }

  function openDialog() {
    setFieldErrors({});
    setFormMessage("");
    setNotice("");
    setProductCode("");
    setIsOpen(true);
    if (!isEditing) {
      void loadNextProductCode();
    }
  }

  function clearFieldError(field: ProductInputField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormMessage("");
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const body = {
      description: String(formData.get("description") ?? ""),
      unit: String(formData.get("unit") ?? ""),
    };
    const path = isEditing
      ? `/api/product/${encodeURIComponent(props.product.prodcode)}`
      : "/api/product";

    try {
      const response = await fetch(path, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await readResponse(response);
      if (!response.ok) {
        setFieldErrors(result.errors ?? {});
        setFormMessage(
          result.message ?? "Please correct the highlighted fields.",
        );
        return;
      }

      setIsOpen(false);
      setNotice(
        result.message ??
          (isEditing ? "Product updated." : "Product added."),
      );
      router.refresh();
    } catch {
      setFormMessage("Unable to save product. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <div>
        <button
          className={
            isEditing
              ? "min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
              : "min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
          }
          type="button"
          aria-haspopup="dialog"
          aria-label={
            isEditing ? `Edit product ${props.product.prodcode}` : undefined
          }
          onClick={openDialog}
        >
          {isEditing ? "Edit" : "+ Add Product"}
        </button>
        {notice ? (
          <p className="mt-2 text-xs text-hope-forest" role="status">
            {notice}
          </p>
        ) : null}
      </div>

      {isOpen ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) {
              setIsOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !isSaving) {
              setIsOpen(false);
            }
          }}
        >
          <section
            className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_12px_36px_rgb(20_45_39_/_18%)] sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <header className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2
                  className="text-xl font-semibold text-hope-forest"
                  id={titleId}
                >
                  {isEditing ? "Edit Product" : "Add Product"}
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  {isEditing
                    ? "Update the product details."
                    : "Enter the product details."}
                </p>
              </div>
              <button
                className="rounded-[6px] border border-hope-border px-3 py-2 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                type="button"
                disabled={isSaving}
                onClick={() => setIsOpen(false)}
              >
                Close
              </button>
            </header>

            <form className="grid gap-4" onSubmit={saveProduct} noValidate>
              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-prodcode`}>
                  Product code
                </label>
                <input
                  className={`${fieldClass} bg-hope-ivory text-hope-ink/75`}
                  id={`${id}-prodcode`}
                  type="text"
                  maxLength={6}
                  value={isEditing ? (product?.prodcode ?? "") : productCode}
                  placeholder={isLoadingCode ? "Generating..." : ""}
                  readOnly
                  aria-readonly="true"
                  aria-describedby={`${id}-prodcode-hint`}
                />
                <p
                  className="text-xs text-hope-ink/70"
                  id={`${id}-prodcode-hint`}
                >
                  {isEditing
                    ? "Product code is locked."
                    : "The server assigns the final NB code; this is a preview."}
                </p>
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-description`}>
                  Description (required, max 30 characters)
                </label>
                <input
                  className={fieldClass}
                  id={`${id}-description`}
                  name="description"
                  type="text"
                  maxLength={30}
                  defaultValue={product?.description ?? ""}
                  required
                  autoFocus
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={`${id}-description-error`}
                  onChange={() => clearFieldError("description")}
                />
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-description-error`}
                  role="alert"
                >
                  {fieldErrors.description}
                </p>
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-unit`}>
                  Unit
                </label>
                <select
                  className={fieldClass}
                  id={`${id}-unit`}
                  name="unit"
                  defaultValue={product?.unit ?? "pc"}
                  required
                  aria-invalid={Boolean(fieldErrors.unit)}
                  aria-describedby={`${id}-unit-error`}
                  onChange={() => clearFieldError("unit")}
                >
                  <option value="pc">pc</option>
                  <option value="ea">ea</option>
                  <option value="mtr">mtr</option>
                  <option value="pkg">pkg</option>
                  <option value="ltr">ltr</option>
                </select>
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-unit-error`}
                  role="alert"
                >
                  {fieldErrors.unit}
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
                  onClick={() => setIsOpen(false)}
                >
                  Cancel
                </button>
                <button
                  className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 disabled:cursor-wait disabled:opacity-60"
                  type="submit"
                  disabled={
                    isSaving || isLoadingCode || (!isEditing && !productCode)
                  }
                >
                  {isSaving ? "Saving..." : "Save product"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
