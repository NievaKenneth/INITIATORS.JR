"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import JobHistoryFormDialog from "@/features/employees/JobHistoryFormDialog";

type HistoryStatus = "active" | "inactive" | "all";
type FormMode = "add" | "edit";
type StatusAction = "delete" | "restore";

type JobHistoryRow = {
  empno: string;
  jobcode: string;
  jobdesc: string | null;
  effdate: string;
  salary: number | null;
  deptcode: string | null;
  deptname: string | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type JobOption = { jobcode: string; jobdesc: string | null };
type DepartmentOption = { deptcode: string; deptname: string | null };
type HistoryCounts = { active: number; inactive: number; all: number };

type HistoryResult = {
  history?: JobHistoryRow[];
  counts?: HistoryCounts | null;
  status?: HistoryStatus;
  isEmployeeActive?: boolean;
  jobs?: JobOption[];
  departments?: DepartmentOption[];
  message?: string;
};

type EmployeeJobHistoryDialogProps = {
  empno: string;
  isEmployeeActive: boolean;
  isAdmin: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

async function readResponse(response: Response): Promise<HistoryResult> {
  try {
    return (await response.json()) as HistoryResult;
  } catch {
    return { message: "The request could not be completed. Please try again." };
  }
}

function historyPath(empno: string, row: JobHistoryRow) {
  const search = new URLSearchParams({
    jobcode: row.jobcode,
    effdate: row.effdate,
  });
  return `/api/hr/employees/${encodeURIComponent(empno)}/job-history?${search}`;
}

export default function EmployeeJobHistoryDialog({
  empno,
  isEmployeeActive,
  isAdmin,
  canAdd,
  canEdit,
  canDelete,
}: EmployeeJobHistoryDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<HistoryStatus>("active");
  const [history, setHistory] = useState<JobHistoryRow[]>([]);
  const [counts, setCounts] = useState<HistoryCounts | null>(null);
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [isParentActive, setIsParentActive] = useState(isEmployeeActive);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [formMode, setFormMode] = useState<FormMode | null>(null);
  const [selectedHistory, setSelectedHistory] =
    useState<JobHistoryRow | null>(null);
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);

  async function loadHistory(filter: HistoryStatus) {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await fetch(
        `/api/hr/employees/${encodeURIComponent(empno)}/job-history?status=${filter}`,
        { cache: "no-store" },
      );
      const result = await readResponse(response);
      if (!response.ok) {
        setErrorMessage(
          result.message ?? "Unable to load job history. Please try again.",
        );
        return;
      }

      setHistory(result.history ?? []);
      setCounts(result.counts ?? null);
      setJobs(result.jobs ?? []);
      setDepartments(result.departments ?? []);
      setIsParentActive(result.isEmployeeActive ?? isEmployeeActive);
    } catch {
      setErrorMessage("Unable to load job history. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  function openHistory() {
    const initialStatus: HistoryStatus = "active";
    setStatus(initialStatus);
    setNotice("");
    setErrorMessage("");
    setIsParentActive(isEmployeeActive);
    setIsOpen(true);
    void loadHistory(initialStatus);
  }

  async function refreshAfterMutation(message: string) {
    setFormMode(null);
    setSelectedHistory(null);
    setStatusAction(null);
    setNotice(message);
    await loadHistory(status);
    router.refresh();
  }

  async function confirmStatusAction() {
    if (!selectedHistory || !statusAction) {
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    const rowPath = historyPath(empno, selectedHistory);
    const path =
      statusAction === "delete"
        ? rowPath
        : rowPath.replace("/job-history?", "/job-history/restore?");

    try {
      const response = await fetch(path, {
        method: statusAction === "delete" ? "DELETE" : "POST",
      });
      const result = await readResponse(response);
      if (!response.ok) {
        setErrorMessage(
          result.message ??
            `Unable to ${statusAction} job history. Please try again.`,
        );
        return;
      }

      await refreshAfterMutation(
        result.message ??
          (statusAction === "delete"
            ? "Job history marked inactive."
            : "Job history restored."),
      );
    } catch {
      setErrorMessage(
        `Unable to ${statusAction} job history. Please try again.`,
      );
    } finally {
      setIsSaving(false);
    }
  }

  const hasRowActions =
    isParentActive && (isAdmin || canEdit || canDelete);

  return (
    <>
      <button
        className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
        type="button"
        aria-haspopup="dialog"
        aria-label={`Job history for employee ${empno}`}
        onClick={openHistory}
      >
        History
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
            aria-labelledby={`job-history-${empno}-title`}
          >
            <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2
                  className="text-xl font-semibold text-hope-forest"
                  id={`job-history-${empno}-title`}
                >
                  Job history
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  Employee {empno}
                </p>
              </div>
              <button
                className="min-h-9 rounded-[6px] border border-hope-border px-3 text-sm font-semibold text-hope-forest hover:bg-hope-ivory"
                type="button"
                disabled={isLoading || isSaving || Boolean(formMode) || Boolean(statusAction)}
                onClick={() => setIsOpen(false)}
              >
                Close
              </button>
            </header>

            {notice ? (
              <p className="mb-4 text-sm text-hope-forest" role="status">
                {notice}
              </p>
            ) : null}
            {errorMessage ? (
              <p className="mb-4 text-sm text-red-800" role="alert">
                {errorMessage}
              </p>
            ) : null}

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              {isAdmin ? (
                <div
                  className="flex flex-wrap gap-2"
                  aria-label="Job history status"
                >
                  {(["active", "inactive", "all"] as const).map((filter) => (
                    <button
                      className={`min-h-9 rounded-full border px-4 text-sm font-semibold capitalize ${
                        status === filter
                          ? "border-hope-forest bg-hope-forest text-white"
                          : "border-hope-border bg-white text-hope-forest hover:bg-hope-ivory"
                      }`}
                      key={filter}
                      type="button"
                      aria-pressed={status === filter}
                      disabled={isLoading || isSaving}
                      onClick={() => {
                        setStatus(filter);
                        void loadHistory(filter);
                      }}
                    >
                      {filter}
                      {counts ? ` (${counts[filter]})` : ""}
                    </button>
                  ))}
                </div>
              ) : null}
              {canAdd && isParentActive ? (
                <button
                  className="min-h-9 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest"
                  type="button"
                  disabled={isLoading || isSaving}
                  onClick={() => {
                    setSelectedHistory(null);
                    setFormMode("add");
                    setErrorMessage("");
                  }}
                >
                  + Add history
                </button>
              ) : null}
            </div>

            {isLoading ? (
              <p className="py-8 text-center text-sm text-hope-ink/75">
                Loading job history...
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[10px] border border-hope-border">
                <table className="w-full min-w-[850px] border-collapse text-left text-sm">
                  <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                    <tr>
                      <th className="px-4 py-3" scope="col">Job</th>
                      <th className="px-4 py-3" scope="col">Department</th>
                      <th className="px-4 py-3" scope="col">Salary</th>
                      <th className="px-4 py-3" scope="col">Effective Date</th>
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
                    {history.length === 0 ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-sm text-hope-ink/75"
                          colSpan={
                            4 + (isAdmin ? 2 : 0) + (hasRowActions ? 1 : 0)
                          }
                        >
                          No job history found.
                        </td>
                      </tr>
                    ) : (
                      history.map((row) => {
                        const inactive =
                          isAdmin && row.is_deleted === true;
                        return (
                          <tr
                            className={
                              inactive
                                ? "bg-hope-ivory text-hope-ink/75"
                                : "hover:bg-hope-sage/30"
                            }
                            key={`${row.empno}-${row.jobcode}-${row.effdate}`}
                          >
                            <td className="px-4 py-3">
                              <span className="font-medium text-hope-forest">
                                {row.jobcode}
                              </span>
                              {row.jobdesc ? ` — ${row.jobdesc}` : ""}
                            </td>
                            <td className="px-4 py-3">
                              {row.deptcode ?? "—"}
                              {row.deptname ? ` — ${row.deptname}` : ""}
                            </td>
                            <td className="px-4 py-3">
                              {row.salary === null
                                ? "—"
                                : row.salary.toFixed(2)}
                            </td>
                            <td className="px-4 py-3">{row.effdate}</td>
                            {isAdmin ? (
                              <>
                                <td className="px-4 py-3">
                                  {inactive ? "Inactive" : "Active"}
                                </td>
                                <td className="px-4 py-3">{row.stamp ?? ""}</td>
                              </>
                            ) : null}
                            {hasRowActions ? (
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-2">
                                  {!inactive && canEdit ? (
                                    <button
                                      className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory"
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() => {
                                        setSelectedHistory(row);
                                        setFormMode("edit");
                                        setErrorMessage("");
                                      }}
                                    >
                                      Edit
                                    </button>
                                  ) : null}
                                  {!inactive && canDelete ? (
                                    <button
                                      className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory"
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() => {
                                        setSelectedHistory(row);
                                        setStatusAction("delete");
                                        setErrorMessage("");
                                      }}
                                    >
                                      Delete
                                    </button>
                                  ) : null}
                                  {inactive && isAdmin ? (
                                    <button
                                      className="min-h-8 rounded-[6px] border border-hope-border bg-white px-3 text-xs font-semibold text-hope-forest hover:bg-hope-ivory"
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() => {
                                        setSelectedHistory(row);
                                        setStatusAction("restore");
                                        setErrorMessage("");
                                      }}
                                    >
                                      Restore
                                    </button>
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
            )}
          </section>

          {formMode ? (
            <JobHistoryFormDialog
              mode={formMode}
              empno={empno}
              history={formMode === "edit" ? selectedHistory ?? undefined : undefined}
              jobs={jobs}
              departments={departments}
              onClose={() => {
                setFormMode(null);
                setSelectedHistory(null);
              }}
              onSaved={(message) => void refreshAfterMutation(message)}
            />
          ) : null}

          {statusAction && selectedHistory ? (
            <div
              className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isSaving) {
                  setStatusAction(null);
                  setSelectedHistory(null);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !isSaving) {
                  setStatusAction(null);
                  setSelectedHistory(null);
                }
              }}
            >
              <section
                className="w-full max-w-[420px] rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_12px_36px_rgb(20_45_39_/_18%)]"
                role="dialog"
                aria-modal="true"
                aria-labelledby={`job-history-confirm-${empno}`}
              >
                <h2
                  className="text-xl font-semibold text-hope-forest"
                  id={`job-history-confirm-${empno}`}
                >
                  {statusAction === "delete"
                    ? "Delete job history?"
                    : "Restore job history?"}
                </h2>
                <p className="mt-3 text-sm leading-6 text-hope-ink/80">
                  {statusAction === "delete"
                    ? `${selectedHistory.jobcode} effective ${selectedHistory.effdate} will be marked inactive.`
                    : `Restore ${selectedHistory.jobcode} effective ${selectedHistory.effdate}? It will become active again.`}
                </p>
                {errorMessage ? (
                  <p className="mt-3 text-sm text-red-800" role="alert">
                    {errorMessage}
                  </p>
                ) : null}
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    className="min-h-10 rounded-[6px] border border-hope-border px-4 text-sm font-semibold text-hope-forest hover:bg-hope-ivory"
                    type="button"
                    disabled={isSaving}
                    autoFocus
                    onClick={() => {
                      setStatusAction(null);
                      setSelectedHistory(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    className="min-h-10 rounded-[6px] bg-hope-forest px-4 text-sm font-semibold text-white hover:bg-hope-green-2 disabled:opacity-60"
                    type="button"
                    disabled={isSaving}
                    onClick={() => void confirmStatusAction()}
                  >
                    {isSaving
                      ? "Saving..."
                      : statusAction === "delete"
                        ? "Delete history"
                        : "Restore history"}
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
