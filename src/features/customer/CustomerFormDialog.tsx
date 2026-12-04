"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  CustomerInputErrors,
  CustomerInputField,
  CustomerPayTerm,
} from "@/lib/customer-input";

type CustomerRecord = {
  custno: string;
  custname: string | null;
  address: string | null;
  payterm: CustomerPayTerm | null;
};

type CustomerFormDialogProps =
  | { mode: "add" }
  | { mode: "edit"; customer: CustomerRecord };

type ApiResult = {
  errors?: CustomerInputErrors;
  message?: string;
  custno?: string;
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

export default function CustomerFormDialog(props: CustomerFormDialogProps) {
  const router = useRouter();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<CustomerInputErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [customerNumber, setCustomerNumber] = useState("");
  const [isLoadingNumber, setIsLoadingNumber] = useState(false);
  const isEditing = props.mode === "edit";
  const customer = isEditing ? props.customer : null;
  const titleId = `${id}-title`;

  async function loadNextCustomerNumber() {
    setIsLoadingNumber(true);
    try {
      const response = await fetch("/api/customer", { cache: "no-store" });
      const result = await readResponse(response);
      if (!response.ok || !result.custno) {
        setFormMessage(
          result.message ?? "Unable to generate a customer number. Please try again.",
        );
        return;
      }
      setCustomerNumber(result.custno);
    } catch {
      setFormMessage("Unable to generate a customer number. Please try again.");
    } finally {
      setIsLoadingNumber(false);
    }
  }

  function openDialog() {
    setFieldErrors({});
    setFormMessage("");
    setNotice("");
    setCustomerNumber("");
    setIsOpen(true);
    if (!isEditing) {
      void loadNextCustomerNumber();
    }
  }

  function clearFieldError(field: CustomerInputField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormMessage("");
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const custname = String(formData.get("custname") ?? "");
    const address = String(formData.get("address") ?? "");
    const payterm = String(formData.get("payterm") ?? "");
    const body = {
      custname,
      address,
      payterm,
    };
    const path = isEditing
      ? `/api/customer/${encodeURIComponent(props.customer.custno)}`
      : "/api/customer";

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
        if (!isEditing && response.status === 409) {
          await loadNextCustomerNumber();
        }
        return;
      }

      setIsOpen(false);
      setNotice(result.message ?? (isEditing ? "Customer updated." : "Customer added."));
      router.refresh();
    } catch {
      setFormMessage("Unable to save customer. Please try again.");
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
            isEditing
              ? `Edit customer ${props.customer.custno}`
              : undefined
          }
          onClick={openDialog}
        >
          {isEditing ? "Edit" : "+ Add Customer"}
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
                  {isEditing ? "Edit Customer" : "Add Customer"}
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  {isEditing
                    ? "Update the customer's details."
                    : "Enter the new customer's details."}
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

            <form className="grid gap-4" onSubmit={saveCustomer} noValidate>
              {!isEditing ? (
                <div className="grid gap-1.5">
                  <label className={labelClass} htmlFor={`${id}-custno`}>
                    Customer No
                  </label>
                  <input
                    className={fieldClass}
                    id={`${id}-custno`}
                    type="text"
                    maxLength={5}
                    value={customerNumber}
                    placeholder={isLoadingNumber ? "Generating..." : "C0001"}
                    readOnly
                    autoFocus
                    aria-invalid={Boolean(fieldErrors.custno)}
                    aria-describedby={`${id}-custno-error`}
                    aria-readonly="true"
                  />
                  <p
                    className="min-h-4 text-xs text-hope-ink"
                    id={`${id}-custno-error`}
                    role="alert"
                  >
                    {fieldErrors.custno}
                  </p>
                </div>
              ) : (
                <div className="grid gap-1.5">
                  <label className={labelClass} htmlFor={`${id}-custno`}>
                    Customer No
                  </label>
                  <input
                    className={`${fieldClass} bg-hope-ivory text-hope-ink/75`}
                    id={`${id}-custno`}
                    name="custno"
                    type="text"
                    maxLength={5}
                    value={customer?.custno ?? ""}
                    readOnly
                    aria-readonly="true"
                  />
                  <p className="text-xs text-hope-ink/70">
                    Customer number is locked.
                  </p>
                </div>
              )}

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-custname`}>
                  Customer Name
                </label>
                <input
                  className={fieldClass}
                  id={`${id}-custname`}
                  name="custname"
                  type="text"
                  maxLength={20}
                  defaultValue={customer?.custname ?? ""}
                  required
                  autoFocus={isEditing}
                  aria-invalid={Boolean(fieldErrors.custname)}
                  aria-describedby={`${id}-custname-error`}
                  onChange={() => clearFieldError("custname")}
                />
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-custname-error`}
                  role="alert"
                >
                  {fieldErrors.custname}
                </p>
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-address`}>
                  Address
                </label>
                <input
                  className={fieldClass}
                  id={`${id}-address`}
                  name="address"
                  type="text"
                  maxLength={50}
                  defaultValue={customer?.address ?? ""}
                  required
                  aria-invalid={Boolean(fieldErrors.address)}
                  aria-describedby={`${id}-address-error`}
                  onChange={() => clearFieldError("address")}
                />
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-address-error`}
                  role="alert"
                >
                  {fieldErrors.address}
                </p>
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-payterm`}>
                  Pay Terms
                </label>
                <select
                  className={fieldClass}
                  id={`${id}-payterm`}
                  name="payterm"
                  defaultValue={customer?.payterm ?? ""}
                  required
                  aria-invalid={Boolean(fieldErrors.payterm)}
                  aria-describedby={`${id}-payterm-error`}
                  onChange={() => clearFieldError("payterm")}
                >
                  <option value="">Select pay terms</option>
                  <option value="COD">COD</option>
                  <option value="30D">30D</option>
                  <option value="45D">45D</option>
                </select>
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-payterm-error`}
                  role="alert"
                >
                  {fieldErrors.payterm}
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
                    isSaving ||
                    isLoadingNumber ||
                    (!isEditing && !customerNumber)
                  }
                >
                  {isSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
