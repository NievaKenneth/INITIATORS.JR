"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

type EmployeeStatusActionProps = {
  action: "delete" | "restore";
  empno: string;
  firstname: string | null;
  lastname: string | null;
};

type ApiResult = { message?: string };

async function readResponse(response: Response): Promise<ApiResult> {
  try {
    return (await response.json()) as ApiResult;
  } catch {
    return { message: "The request could not be completed. Please try again." };
  }
}

export default function EmployeeStatusAction({
  action,
  empno,
  firstname,
  lastname,
}: EmployeeStatusActionProps) {
  const router = useRouter();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const isDelete = action === "delete";
  const fullName = [firstname, lastname].filter(Boolean).join(" ").trim();
  const titleId = `${id}-title`;

  async function confirmAction() {
    setIsSaving(true);
    setErrorMessage("");

    try {
      const response = await fetch(
        isDelete
          ? `/api/hr/employees/${encodeURIComponent(empno)}`
          : `/api/hr/employees/${encodeURIComponent(empno)}/restore`,
        { method: isDelete ? "DELETE" : "POST" },
      );
      const result = await readResponse(response);
      if (!response.ok) {
        setErrorMessage(
          result.message ??
            `Unable to ${isDelete ? "delete" : "restore"} employee. Please try again.`,
        );
        return;
      }

      setIsOpen(false);
      router.refresh();
    } catch {
      setErrorMessage(
        `Unable to ${isDelete ? "delete" : "restore"} employee. Please try again.`,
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
        aria-label={`${isDelete ? "Delete" : "Restore"} employee ${empno}`}
        onClick={() => {
          setErrorMessage("");
          setIsOpen(true);
        }}
      >
        {isDelete ? "Delete" : "Restore"}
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
              {isDelete ? "Delete employee?" : "Restore employee?"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-hope-ink/80">
              {isDelete
                ? `${empno} ${fullName} will be marked inactive. An Admin can restore it later.`
                : `Restore ${empno} ${fullName}? It will become active again.`}
            </p>
            {errorMessage ? (
              <p
                className="mt-3 text-sm text-red-800"
                role="alert"
                aria-live="assertive"
              >
                {errorMessage}
              </p>
            ) : null}
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="min-h-10 rounded-[6px] border border-hope-border px-4 text-sm font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                type="button"
                disabled={isSaving}
                autoFocus
                onClick={() => setIsOpen(false)}
              >
                Cancel
              </button>
              <button
                className="min-h-10 rounded-[6px] bg-hope-forest px-4 text-sm font-semibold text-white transition-colors hover:bg-hope-green-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 disabled:cursor-not-allowed disabled:opacity-60"
                type="button"
                disabled={isSaving}
                onClick={() => void confirmAction()}
              >
                {isSaving
                  ? "Saving..."
                  : isDelete
                    ? "Delete employee"
                    : "Restore employee"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
