"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import type {
  JobHistoryInputErrors,
  JobHistoryInputField,
} from "@/lib/job-history-input";

type JobHistoryRecord = {
  jobcode: string;
  jobdesc: string | null;
  effdate: string;
  salary: number | null;
  deptcode: string | null;
  deptname: string | null;
};

type JobOption = { jobcode: string; jobdesc: string | null };
type DepartmentOption = { deptcode: string; deptname: string | null };

type JobHistoryFormDialogProps = {
  mode: "add" | "edit";
  empno: string;
  history?: JobHistoryRecord;
  jobs: JobOption[];
  departments: DepartmentOption[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

type ApiResult = {
  errors?: JobHistoryInputErrors;
  message?: string;
};

const fieldClass =
  "min-h-[42px] w-full rounded-[6px] border border-hope-border bg-white px-3 py-2 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2";
const labelClass = "text-xs font-semibold text-hope-ink";
const inputFields: JobHistoryInputField[] = [
  "jobcode",
  "effdate",
  "salary",
  "deptcode",
];

async function readResponse(response: Response): Promise<ApiResult> {
  try {
    return (await response.json()) as ApiResult;
  } catch {
    return { message: "The request could not be completed. Please try again." };
  }
}

export default function JobHistoryFormDialog({
  mode,
  empno,
  history,
  jobs,
  departments,
  onClose,
  onSaved,
}: JobHistoryFormDialogProps) {
  const id = useId();
  const fieldRefs = useRef<
    Record<JobHistoryInputField, HTMLInputElement | HTMLSelectElement | null>
  >({
    jobcode: null,
    effdate: null,
    salary: null,
    deptcode: null,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<JobHistoryInputErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const isEditing = mode === "edit";
  const titleId = `${id}-title`;

  function clearFieldError(field: JobHistoryInputField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormMessage("");
  }

  async function saveHistory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const body = isEditing
      ? {
          salary: String(formData.get("salary") ?? ""),
          deptcode: String(formData.get("deptcode") ?? ""),
        }
      : {
          jobcode: String(formData.get("jobcode") ?? ""),
          effdate: String(formData.get("effdate") ?? ""),
          salary: String(formData.get("salary") ?? ""),
          deptcode: String(formData.get("deptcode") ?? ""),
        };
    const query = isEditing && history
      ? `?jobcode=${encodeURIComponent(history.jobcode)}&effdate=${encodeURIComponent(history.effdate)}`
      : "";

    try {
      const response = await fetch(
        `/api/hr/employees/${encodeURIComponent(empno)}/job-history${query}`,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await readResponse(response);
      if (!response.ok) {
        setFieldErrors(result.errors ?? {});
        setFormMessage(
          result.message ?? "Check the job history details and try again.",
        );
        const firstErrorField = inputFields.find(
          (field) => result.errors?.[field],
        );
        if (firstErrorField) {
          fieldRefs.current[firstErrorField]?.focus();
        }
        return;
      }

      onSaved(
        result.message ??
          (isEditing ? "Job history updated." : "Job history added."),
      );
    } catch {
      setFormMessage(
        `Unable to ${isEditing ? "update" : "add"} job history. Please try again.`,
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
        className="max-h-[90vh] w-full max-w-[500px] overflow-y-auto rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_12px_36px_rgb(20_45_39_/_18%)] sm:p-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="mb-6">
          <h2 className="text-xl font-semibold text-hope-forest" id={titleId}>
            {isEditing ? "Edit job history" : "Add job history"}
          </h2>
          <p className="mt-1 text-sm text-hope-ink/75">
            Employee {empno}
          </p>
        </header>

        <form className="grid gap-4" noValidate onSubmit={saveHistory}>
          <div className="grid gap-1.5">
            <label className={labelClass} htmlFor={`${id}-job`}>
              Job
            </label>
            {isEditing && history ? (
              <input
                ref={(element) => {
                  fieldRefs.current.jobcode = element;
                }}
                className={`${fieldClass} bg-hope-ivory text-hope-ink/75`}
                id={`${id}-job`}
                value={`${history.jobcode} — ${history.jobdesc ?? "Job"}`}
                readOnly
                aria-readonly="true"
              />
            ) : (
              <select
                ref={(element) => {
                  fieldRefs.current.jobcode = element;
                }}
                className={fieldClass}
                id={`${id}-job`}
                name="jobcode"
                defaultValue=""
                required
                autoFocus
                aria-invalid={Boolean(fieldErrors.jobcode)}
                aria-describedby={`${id}-job-error`}
                onChange={() => clearFieldError("jobcode")}
              >
                <option value="" disabled>
                  Select a job
                </option>
                {jobs.map((job) => (
                  <option key={job.jobcode} value={job.jobcode}>
                    {job.jobcode} — {job.jobdesc ?? ""}
                  </option>
                ))}
              </select>
            )}
            <p
              className="min-h-4 text-xs text-red-800"
              id={`${id}-job-error`}
              role="alert"
            >
              {fieldErrors.jobcode}
            </p>
            {isEditing ? (
              <p className="text-xs text-hope-ink/70">Job is locked.</p>
            ) : null}
          </div>

          <div className="grid gap-1.5">
            <label className={labelClass} htmlFor={`${id}-effdate`}>
              Effective date
            </label>
            <input
              ref={(element) => {
                fieldRefs.current.effdate = element;
              }}
              className={`${fieldClass} ${isEditing ? "bg-hope-ivory text-hope-ink/75" : ""}`}
              id={`${id}-effdate`}
              name="effdate"
              type="date"
              defaultValue={history?.effdate ?? ""}
              readOnly={isEditing}
              disabled={isEditing}
              required={!isEditing}
              aria-invalid={Boolean(fieldErrors.effdate)}
              aria-describedby={`${id}-effdate-error`}
              onChange={() => clearFieldError("effdate")}
            />
            <p
              className="min-h-4 text-xs text-red-800"
              id={`${id}-effdate-error`}
              role="alert"
            >
              {fieldErrors.effdate}
            </p>
            {isEditing ? (
              <p className="text-xs text-hope-ink/70">
                Effective date is locked.
              </p>
            ) : null}
          </div>

          <div className="grid gap-1.5">
            <label className={labelClass} htmlFor={`${id}-salary`}>
              Salary
            </label>
            <input
              ref={(element) => {
                fieldRefs.current.salary = element;
              }}
              className={fieldClass}
              id={`${id}-salary`}
              name="salary"
              type="number"
              min="0"
              max="99999999.99"
              step="0.01"
              defaultValue={history?.salary ?? ""}
              required
              autoFocus={isEditing}
              aria-invalid={Boolean(fieldErrors.salary)}
              aria-describedby={`${id}-salary-error`}
              onChange={() => clearFieldError("salary")}
            />
            <p
              className="min-h-4 text-xs text-red-800"
              id={`${id}-salary-error`}
              role="alert"
            >
              {fieldErrors.salary}
            </p>
          </div>

          <div className="grid gap-1.5">
            <label className={labelClass} htmlFor={`${id}-department`}>
              Department
            </label>
            <select
              ref={(element) => {
                fieldRefs.current.deptcode = element;
              }}
              className={fieldClass}
              id={`${id}-department`}
              name="deptcode"
              defaultValue={history?.deptcode ?? ""}
              required
              aria-invalid={Boolean(fieldErrors.deptcode)}
              aria-describedby={`${id}-department-error`}
              onChange={() => clearFieldError("deptcode")}
            >
              <option value="" disabled>
                Select a department
              </option>
              {departments.map((department) => (
                <option key={department.deptcode} value={department.deptcode}>
                  {department.deptcode} — {department.deptname ?? ""}
                </option>
              ))}
            </select>
            <p
              className="min-h-4 text-xs text-red-800"
              id={`${id}-department-error`}
              role="alert"
            >
              {fieldErrors.deptcode}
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
              {isSaving ? "Saving..." : isEditing ? "Save changes" : "Add history"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
