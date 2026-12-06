"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EmployeeSeparationInputErrors } from "@/lib/employee-input";

type EmployeeSeparationDialogProps = {
  empno: string;
  hiredate: string | null;
  sepdate: string | null;
};

type ApiResult = {
  errors?: EmployeeSeparationInputErrors;
  message?: string;
};

const fieldClass =
  "min-h-[42px] w-full rounded-[6px] border border-hope-border bg-white px-3 py-2 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2";

async function readResponse(response: Response): Promise<ApiResult> {
  try {
    return (await response.json()) as ApiResult;
  } catch {
    return { message: "The request could not be completed. Please try again." };
  }
}

export default function EmployeeSeparationDialog({
  empno,
  hiredate,
  sepdate,
}: EmployeeSeparationDialogProps) {
  const router = useRouter();
  const id = useId();
  const dateRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [date, setDate] = useState(sepdate ?? "");
  const [fieldError, setFieldError] = useState("");
  const [formMessage, setFormMessage] = useState("");
  const titleId = `${id}-title`;
  const dateId = `${id}-date`;
  const errorId = `${id}-date-error`;

  function openDialog() {
    setDate(sepdate ?? "");
    setFieldError("");
    setFormMessage("");
    setIsOpen(true);
  }

  async function saveSeparation(value: string | null) {
    setFieldError("");
    setFormMessage("");
    setIsSaving(true);

    try {
      const response = await fetch(
        `/api/hr/employees/${encodeURIComponent(empno)}/separation`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sepdate: value }),
        },
      );
      const result = await readResponse(response);
      if (!response.ok) {
        setFieldError(result.errors?.sepdate ?? "");
        setFormMessage(result.message ?? "");
        if (result.errors?.sepdate) {
          dateRef.current?.focus();
        }
        return;
      }

      setIsOpen(false);
      router.refresh();
    } catch {
      setFormMessage("Unable to update separation date. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  function submitDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void saveSeparation(date);
  }

  return (
    <>
      <button
        className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
        type="button"
        aria-haspopup="dialog"
        aria-label={`Set separation date for employee ${empno}`}
        onClick={openDialog}
      >
        Separation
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
            className="w-full max-w-[420px] rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_12px_36px_rgb(20_45_39_/_18%)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <h2 className="text-xl font-semibold text-hope-forest" id={titleId}>
              Separation date
            </h2>
            <form className="mt-5 space-y-4" noValidate onSubmit={submitDate}>
              <div>
                <label
                  className="mb-1.5 block text-xs font-semibold text-hope-ink"
                  htmlFor={dateId}
                >
                  Separation Date
                </label>
                <input
                  ref={dateRef}
                  className={fieldClass}
                  id={dateId}
                  type="date"
                  value={date}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? errorId : undefined}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setFieldError("");
                    setFormMessage("");
                  }}
                />
                {fieldError ? (
                  <p
                    className="mt-1.5 text-xs text-red-800"
                    id={errorId}
                    role="alert"
                  >
                    {fieldError}
                  </p>
                ) : null}
                {hiredate ? (
                  <p className="mt-1.5 text-xs text-hope-ink/70">
                    Hire date: {hiredate}
                  </p>
                ) : null}
              </div>
              {formMessage ? (
                <p className="text-sm text-red-800" role="alert">
                  {formMessage}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-3">
                <button
                  className="min-h-10 rounded-[6px] border border-hope-border px-4 text-sm font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 disabled:opacity-60"
                  type="button"
                  disabled={isSaving || !sepdate}
                  onClick={() => void saveSeparation(null)}
                >
                  Clear separation date
                </button>
                <button
                  className="min-h-10 rounded-[6px] border border-hope-border px-4 text-sm font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsOpen(false)}
                >
                  Cancel
                </button>
                <button
                  className="min-h-10 rounded-[6px] bg-hope-forest px-4 text-sm font-semibold text-white transition-colors hover:bg-hope-green-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 disabled:cursor-not-allowed disabled:opacity-60"
                  type="submit"
                  disabled={isSaving}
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
