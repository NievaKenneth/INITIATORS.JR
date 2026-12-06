"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { JobInputErrors, JobInputField } from "@/lib/job-input";

type JobRecord = {
  jobcode: string;
  jobdesc: string | null;
};

type JobFormDialogProps =
  | { mode: "add" }
  | { mode: "edit"; job: JobRecord };

type ApiResult = {
  errors?: JobInputErrors;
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

export default function JobFormDialog(props: JobFormDialogProps) {
  const router = useRouter();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<JobInputErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [notice, setNotice] = useState("");
  const isEditing = props.mode === "edit";
  const job = isEditing ? props.job : null;
  const titleId = `${id}-title`;

  function openDialog() {
    setFieldErrors({});
    setFormMessage("");
    setNotice("");
    setIsOpen(true);
  }

  function clearFieldError(field: JobInputField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormMessage("");
  }

  async function saveJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const body = isEditing
      ? { jobdesc: String(formData.get("jobdesc") ?? "") }
      : {
          jobcode: String(formData.get("jobcode") ?? ""),
          jobdesc: String(formData.get("jobdesc") ?? ""),
        };
    const path = isEditing
      ? `/api/hr/jobs/${encodeURIComponent(props.job.jobcode)}`
      : "/api/hr/jobs";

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
        result.message ?? (isEditing ? "Job updated." : "Job added."),
      );
      router.refresh();
    } catch {
      setFormMessage("Unable to save job. Please try again.");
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
          aria-label={isEditing ? `Edit job ${props.job.jobcode}` : undefined}
          onClick={openDialog}
        >
          {isEditing ? "Edit" : "+ Add Job"}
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
                  {isEditing ? "Edit Job" : "Add Job"}
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  {isEditing
                    ? "Update the job description."
                    : "Enter the new job details."}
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

            <form className="grid gap-4" onSubmit={saveJob} noValidate>
              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-jobcode`}>
                  Job Code
                </label>
                <input
                  className={
                    isEditing
                      ? `${fieldClass} bg-hope-ivory text-hope-ink/75`
                      : fieldClass
                  }
                  id={`${id}-jobcode`}
                  name="jobcode"
                  type="text"
                  minLength={2}
                  maxLength={4}
                  pattern="[A-Z0-9]{2,4}"
                  value={isEditing ? (job?.jobcode ?? "") : undefined}
                  readOnly={isEditing}
                  required={!isEditing}
                  autoCapitalize="characters"
                  autoFocus={!isEditing}
                  aria-readonly={isEditing || undefined}
                  aria-invalid={Boolean(fieldErrors.jobcode)}
                  aria-describedby={`${id}-jobcode-error`}
                  onChange={() => clearFieldError("jobcode")}
                />
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-jobcode-error`}
                  role="alert"
                >
                  {fieldErrors.jobcode ??
                    (isEditing ? "Job code is locked." : "")}
                </p>
              </div>

              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-jobdesc`}>
                  Job Description
                </label>
                <input
                  className={fieldClass}
                  id={`${id}-jobdesc`}
                  name="jobdesc"
                  type="text"
                  maxLength={20}
                  defaultValue={job?.jobdesc ?? ""}
                  required
                  autoFocus={isEditing}
                  aria-invalid={Boolean(fieldErrors.jobdesc)}
                  aria-describedby={`${id}-jobdesc-error`}
                  onChange={() => clearFieldError("jobdesc")}
                />
                <p
                  className="min-h-4 text-xs text-hope-ink"
                  id={`${id}-jobdesc-error`}
                  role="alert"
                >
                  {fieldErrors.jobdesc}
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
                  disabled={isSaving}
                >
                  {isSaving ? "Saving..." : "Save Job"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
