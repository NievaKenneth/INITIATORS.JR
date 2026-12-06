"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  EmployeeInputErrors,
  EmployeeInputField,
} from "@/lib/employee-input";

type EmployeeRecord = {
  empno: string;
  lastname: string;
  firstname: string;
  gender: "M" | "F";
  birthdate: string;
  hiredate: string;
};

type EmployeeFormDialogProps =
  | { mode: "add" }
  | { mode: "edit"; empno: string };

type ApiResult = {
  errors?: EmployeeInputErrors;
  message?: string;
  empno?: string;
  employee?: EmployeeRecord;
};

const employeeInputFields: EmployeeInputField[] = [
  "lastname",
  "firstname",
  "gender",
  "birthdate",
  "hiredate",
];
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

export default function EmployeeFormDialog(props: EmployeeFormDialogProps) {
  const router = useRouter();
  const id = useId();
  const fieldRefs = useRef<
    Record<EmployeeInputField, HTMLInputElement | HTMLSelectElement | null>
  >({
    lastname: null,
    firstname: null,
    gender: null,
    birthdate: null,
    hiredate: null,
  });
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [employee, setEmployee] = useState<EmployeeRecord | null>(null);
  const [fieldErrors, setFieldErrors] = useState<EmployeeInputErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [notice, setNotice] = useState("");
  const isEditing = props.mode === "edit";
  const titleId = `${id}-title`;

  async function loadFormData() {
    setIsLoading(true);
    try {
      const path = isEditing
        ? `/api/hr/employees/${encodeURIComponent(props.empno)}`
        : "/api/hr/employees";
      const response = await fetch(path, { cache: "no-store" });
      const result = await readResponse(response);
      if (!response.ok) {
        setFormMessage(
          result.message ?? "Unable to load employee details. Please try again.",
        );
        return;
      }

      if (isEditing) {
        if (!result.employee) {
          setFormMessage("Unable to load employee details. Please try again.");
          return;
        }
        setEmployee(result.employee);
        setEmployeeNumber(result.employee.empno);
      } else {
        if (!result.empno) {
          setFormMessage("Unable to generate an employee number. Please try again.");
          return;
        }
        setEmployeeNumber(result.empno);
      }
    } catch {
      setFormMessage(
        isEditing
          ? "Unable to load employee details. Please try again."
          : "Unable to generate an employee number. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  function openDialog() {
    setFieldErrors({});
    setFormMessage("");
    setNotice("");
    setEmployeeNumber(isEditing ? props.empno : "");
    setEmployee(null);
    setIsOpen(true);
    void loadFormData();
  }

  function clearFieldError(field: EmployeeInputField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormMessage("");
  }

  async function saveEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const body = {
      lastname: String(formData.get("lastname") ?? ""),
      firstname: String(formData.get("firstname") ?? ""),
      gender: String(formData.get("gender") ?? ""),
      birthdate: String(formData.get("birthdate") ?? ""),
      hiredate: String(formData.get("hiredate") ?? ""),
    };
    const path = isEditing
      ? `/api/hr/employees/${encodeURIComponent(props.empno)}`
      : "/api/hr/employees";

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
        const firstErrorField = employeeInputFields.find(
          (field) => result.errors?.[field],
        );
        if (firstErrorField) {
          fieldRefs.current[firstErrorField]?.focus();
        }
        return;
      }

      setIsOpen(false);
      setNotice(
        result.message ??
          (isEditing ? "Employee updated." : "Employee added."),
      );
      router.refresh();
    } catch {
      setFormMessage("Unable to save employee. Please try again.");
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
          aria-label={isEditing ? `Edit employee ${props.empno}` : undefined}
          onClick={openDialog}
        >
          {isEditing ? "Edit" : "+ Add Employee"}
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
                  {isEditing ? "Edit Employee" : "Add Employee"}
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  {isEditing
                    ? "Update the employee details."
                    : "Enter the new employee details."}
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

            <form className="grid gap-4" onSubmit={saveEmployee} noValidate>
              <div className="grid gap-1.5">
                <label className={labelClass} htmlFor={`${id}-empno`}>
                  Employee No
                </label>
                <input
                  className={`${fieldClass} bg-hope-ivory text-hope-ink/75`}
                  id={`${id}-empno`}
                  type="text"
                  value={employeeNumber}
                  placeholder={isLoading ? "Loading..." : ""}
                  readOnly
                  aria-readonly="true"
                  aria-describedby={`${id}-empno-hint`}
                />
                <p
                  className="text-xs text-hope-ink/70"
                  id={`${id}-empno-hint`}
                >
                  {isEditing
                    ? "Employee number is locked."
                    : "Preview only; assigned when you save."}
                </p>
              </div>

              {isLoading ? (
                <p className="text-sm text-hope-ink/75" role="status">
                  Loading employee details...
                </p>
              ) : !isEditing || employee ? (
                <>
                  <div className="grid gap-1.5">
                    <label className={labelClass} htmlFor={`${id}-lastname`}>
                      Last Name
                    </label>
                    <input
                      ref={(element) => {
                        fieldRefs.current.lastname = element;
                      }}
                      className={fieldClass}
                      id={`${id}-lastname`}
                      name="lastname"
                      type="text"
                      maxLength={15}
                      defaultValue={employee?.lastname ?? ""}
                      required
                      autoFocus
                      aria-invalid={Boolean(fieldErrors.lastname)}
                      aria-describedby={`${id}-lastname-error`}
                      disabled={isSaving}
                      onChange={() => clearFieldError("lastname")}
                    />
                    <p
                      className="min-h-4 text-xs text-hope-ink"
                      id={`${id}-lastname-error`}
                      role="alert"
                    >
                      {fieldErrors.lastname}
                    </p>
                  </div>

                  <div className="grid gap-1.5">
                    <label className={labelClass} htmlFor={`${id}-firstname`}>
                      First Name
                    </label>
                    <input
                      ref={(element) => {
                        fieldRefs.current.firstname = element;
                      }}
                      className={fieldClass}
                      id={`${id}-firstname`}
                      name="firstname"
                      type="text"
                      maxLength={15}
                      defaultValue={employee?.firstname ?? ""}
                      required
                      aria-invalid={Boolean(fieldErrors.firstname)}
                      aria-describedby={`${id}-firstname-error`}
                      disabled={isSaving}
                      onChange={() => clearFieldError("firstname")}
                    />
                    <p
                      className="min-h-4 text-xs text-hope-ink"
                      id={`${id}-firstname-error`}
                      role="alert"
                    >
                      {fieldErrors.firstname}
                    </p>
                  </div>

                  <div className="grid gap-1.5">
                    <label className={labelClass} htmlFor={`${id}-gender`}>
                      Gender
                    </label>
                    <select
                      ref={(element) => {
                        fieldRefs.current.gender = element;
                      }}
                      className={fieldClass}
                      id={`${id}-gender`}
                      name="gender"
                      defaultValue={employee?.gender ?? ""}
                      required
                      aria-invalid={Boolean(fieldErrors.gender)}
                      aria-describedby={`${id}-gender-error`}
                      disabled={isSaving}
                      onChange={() => clearFieldError("gender")}
                    >
                      <option value="" disabled>Select gender</option>
                      <option value="M">Male (M)</option>
                      <option value="F">Female (F)</option>
                    </select>
                    <p
                      className="min-h-4 text-xs text-hope-ink"
                      id={`${id}-gender-error`}
                      role="alert"
                    >
                      {fieldErrors.gender}
                    </p>
                  </div>

                  <div className="grid gap-1.5">
                    <label className={labelClass} htmlFor={`${id}-birthdate`}>
                      Birth Date
                    </label>
                    <input
                      ref={(element) => {
                        fieldRefs.current.birthdate = element;
                      }}
                      className={fieldClass}
                      id={`${id}-birthdate`}
                      name="birthdate"
                      type="date"
                      defaultValue={employee?.birthdate ?? ""}
                      required
                      aria-invalid={Boolean(fieldErrors.birthdate)}
                      aria-describedby={`${id}-birthdate-error`}
                      disabled={isSaving}
                      onChange={() => clearFieldError("birthdate")}
                    />
                    <p
                      className="min-h-4 text-xs text-hope-ink"
                      id={`${id}-birthdate-error`}
                      role="alert"
                    >
                      {fieldErrors.birthdate}
                    </p>
                  </div>

                  <div className="grid gap-1.5">
                    <label className={labelClass} htmlFor={`${id}-hiredate`}>
                      Hire Date
                    </label>
                    <input
                      ref={(element) => {
                        fieldRefs.current.hiredate = element;
                      }}
                      className={fieldClass}
                      id={`${id}-hiredate`}
                      name="hiredate"
                      type="date"
                      defaultValue={employee?.hiredate ?? ""}
                      required
                      aria-invalid={Boolean(fieldErrors.hiredate)}
                      aria-describedby={`${id}-hiredate-error`}
                      disabled={isSaving}
                      onChange={() => clearFieldError("hiredate")}
                    />
                    <p
                      className="min-h-4 text-xs text-hope-ink"
                      id={`${id}-hiredate-error`}
                      role="alert"
                    >
                      {fieldErrors.hiredate}
                    </p>
                  </div>
                </>
              ) : null}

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
                    isLoading ||
                    (isEditing && !employee) ||
                    (!isEditing && !employeeNumber)
                  }
                >
                  {isSaving ? "Saving..." : "Save Employee"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
