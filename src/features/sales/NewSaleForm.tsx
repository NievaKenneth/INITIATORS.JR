"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { SalesInputErrors } from "@/lib/sales-input";

type CustomerOption = {
  custno: string;
  custname: string | null;
};

type EmployeeOption = {
  empno: string;
  firstname: string | null;
  lastname: string | null;
};

type NewSaleFormProps = {
  customers: CustomerOption[];
  employees: EmployeeOption[];
  today: string;
};

type ApiResult = {
  errors?: SalesInputErrors;
  message?: string;
  transNo?: string;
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

export default function NewSaleForm({
  customers,
  employees,
  today,
}: NewSaleFormProps) {
  const router = useRouter();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SalesInputErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const titleId = `${id}-title`;

  function openForm() {
    setFieldErrors({});
    setFormMessage("");
    setIsOpen(true);
  }

  function clearFieldError(field: keyof SalesInputErrors) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormMessage("");
  }

  async function saveSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const body = {
      salesDate: String(formData.get("salesDate") ?? ""),
      custNo: String(formData.get("custNo") ?? ""),
      empNo: String(formData.get("empNo") ?? ""),
    };

    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await readResponse(response);
      if (!response.ok || !result.transNo) {
        setFieldErrors(result.errors ?? {});
        setFormMessage(
          result.message ?? "Please correct the highlighted fields.",
        );
        return;
      }

      router.push(`/sales/${encodeURIComponent(result.transNo)}`);
      router.refresh();
    } catch {
      setFormMessage("Unable to save sale. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <button
        className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
        type="button"
        aria-haspopup="dialog"
        onClick={openForm}
      >
        + New Sale
      </button>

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
                  New Sale
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  Enter the sale header details.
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

            <form className="grid gap-4" onSubmit={saveSale} noValidate>
              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-transno`}>
                  Transaction No
                </label>
                <input
                  className={`${fieldClass} bg-hope-ivory text-hope-ink/75`}
                  id={`${id}-transno`}
                  value="Assigned when saved"
                  readOnly
                  aria-readonly="true"
                />
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-salesdate`}>
                  Sales Date
                </label>
                <input
                  className={fieldClass}
                  id={`${id}-salesdate`}
                  name="salesDate"
                  type="date"
                  defaultValue={today}
                  required
                  aria-invalid={Boolean(fieldErrors.salesDate)}
                  aria-describedby={`${id}-salesdate-error`}
                  onChange={() => clearFieldError("salesDate")}
                />
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-salesdate-error`}
                  role="alert"
                >
                  {fieldErrors.salesDate}
                </p>
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-custno`}>
                  Customer
                </label>
                <select
                  className={fieldClass}
                  id={`${id}-custno`}
                  name="custNo"
                  defaultValue=""
                  required
                  aria-invalid={Boolean(fieldErrors.custNo)}
                  aria-describedby={`${id}-custno-error`}
                  onChange={() => clearFieldError("custNo")}
                >
                  <option value="">Select a customer</option>
                  {customers.map((customer) => (
                    <option key={customer.custno} value={customer.custno}>
                      {customer.custno} - {customer.custname ?? ""}
                    </option>
                  ))}
                </select>
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-custno-error`}
                  role="alert"
                >
                  {fieldErrors.custNo}
                </p>
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-empno`}>
                  Salesperson
                </label>
                <select
                  className={fieldClass}
                  id={`${id}-empno`}
                  name="empNo"
                  defaultValue=""
                  required
                  aria-invalid={Boolean(fieldErrors.empNo)}
                  aria-describedby={`${id}-empno-error`}
                  onChange={() => clearFieldError("empNo")}
                >
                  <option value="">Select a salesperson</option>
                  {employees.map((employee) => (
                    <option key={employee.empno} value={employee.empno}>
                      {employee.empno} -{" "}
                      {[employee.firstname, employee.lastname]
                        .filter(Boolean)
                        .join(" ")}
                    </option>
                  ))}
                </select>
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-empno-error`}
                  role="alert"
                >
                  {fieldErrors.empNo}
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
                    isSaving || customers.length === 0 || employees.length === 0
                  }
                >
                  {isSaving ? "Saving..." : "Save Sale"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
