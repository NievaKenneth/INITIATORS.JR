import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import AuditLogDetails from "@/features/audit-log/AuditLogDetails";
import {
  auditLogActions,
  auditLogPageSize,
  auditLogTables,
  parseAuditLogInput,
  type AuditLogSearchParams,
  type ParsedAuditLogInput,
} from "@/lib/audit-log-input";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { getWorkspaceModuleAccess } from "@/lib/workspace";

type AuditLogPageProps = {
  searchParams: Promise<AuditLogSearchParams>;
};

type AuditLogRpcRow = {
  total_count: number | string;
  audit_id: number | string | null;
  table_name: string | null;
  action: string | null;
  record_key: string | null;
  old_values: unknown;
  new_values: unknown;
  action_by: string | null;
  action_at: string | null;
};

type AuditLogEntry = {
  audit_id: string;
  table_name: string;
  action: string;
  record_key: string;
  old_values: unknown;
  new_values: unknown;
  action_by: string;
  action_at: string;
};

function buildPageHref(filters: ParsedAuditLogInput, page: number) {
  const params = new URLSearchParams();
  if (filters.tableName) {
    params.set("table", filters.tableName);
  }
  if (filters.action) {
    params.set("action", filters.action);
  }
  if (filters.actionBy) {
    params.set("user", filters.actionBy);
  }
  if (filters.recordKey) {
    params.set("recordKey", filters.recordKey);
  }
  if (filters.fromDate) {
    params.set("from", filters.fromDate);
  }
  if (filters.toDate) {
    params.set("to", filters.toDate);
  }
  params.set("page", String(page));
  return `/audit-log?${params.toString()}`;
}

function formatAuditTimestamp(value: string) {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

async function loadAuditPage(
  filters: ParsedAuditLogInput,
  page: number,
): Promise<{ rows: AuditLogEntry[]; totalCount: number }> {
  const { data, error } = await createAdminClient().rpc("fn_audit_log_page", {
    p_table_name: filters.tableName,
    p_action: filters.action,
    p_action_by: filters.actionBy,
    p_record_key: filters.recordKey,
    p_from_date: filters.fromDate,
    p_to_date: filters.toDate,
    p_page_size: auditLogPageSize,
    p_page_offset: (page - 1) * auditLogPageSize,
  });

  if (error) {
    console.error("Unable to load the audit log.", { code: error.code });
    throw new Error("Unable to load the audit log.");
  }

  const resultRows = (data ?? []) as AuditLogRpcRow[];
  const totalCount = Number(resultRows[0]?.total_count ?? 0);
  const rows = resultRows.flatMap((row): AuditLogEntry[] =>
    row.audit_id === null
      ? []
      : [{
          audit_id: String(row.audit_id),
          table_name: row.table_name ?? "",
          action: row.action ?? "",
          record_key: row.record_key ?? "",
          old_values: row.old_values,
          new_values: row.new_values,
          action_by: row.action_by ?? "",
          action_at: row.action_at ?? "",
        }],
  );

  return { rows, totalCount };
}

export default function AuditLogPage({ searchParams }: AuditLogPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hope-ivory px-4 py-8 text-hope-ink sm:px-6">
          <section className="mx-auto w-full max-w-3xl rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <p className="text-sm text-hope-ink/80">Loading audit log...</p>
          </section>
        </main>
      }
    >
      <AuditLogPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditLogPageContent({ searchParams }: AuditLogPageProps) {
  await connection();
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser || !isApproved || appUser.is_blocked) {
    redirect("/login");
  }
  if (mustChangePassword) {
    redirect("/set-password");
  }
  if (appUser.role_code !== "superadmin") {
    redirect(
      appUser.role_code === "user" ? "/user-dashboard" : "/dashboard",
    );
  }

  const moduleAccess = await getWorkspaceModuleAccess(appUser);
  const filters = parseAuditLogInput(await searchParams);
  let page = filters.page;
  let rows: AuditLogEntry[] = [];
  let totalCount = 0;

  if (filters.errors.length === 0) {
    ({ rows, totalCount } = await loadAuditPage(filters, page));
    const lastPage = Math.max(1, Math.ceil(totalCount / auditLogPageSize));
    if (page > lastPage) {
      page = lastPage;
      if (totalCount > 0) {
        ({ rows, totalCount } = await loadAuditPage(filters, page));
      }
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / auditLogPageSize));

  return (
    <AppShell
      appUser={appUser}
      moduleAccess={moduleAccess}
      currentPath="/audit-log"
    >
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          <header className="mb-6">
            <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
              Administration
            </p>
            <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
              Audit Log
            </h1>
            <p className="mt-2 text-sm leading-6 text-hope-ink/80">
              Review recorded changes. Times are shown in Asia/Manila.
            </p>
          </header>

          <section className="mb-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <form
              action="/audit-log"
              className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
              method="get"
            >
              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Table
                <select
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="table"
                  defaultValue={filters.tableName ?? ""}
                >
                  <option value="">All tables</option>
                  {auditLogTables.map((table) => (
                    <option key={table} value={table}>{table}</option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Action
                <select
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="action"
                  defaultValue={filters.action ?? ""}
                >
                  <option value="">All actions</option>
                  {auditLogActions.map((action) => (
                    <option key={action} value={action}>{action}</option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                User (action_by)
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="user"
                  type="search"
                  defaultValue={filters.inputUser}
                  maxLength={50}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Record key
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="recordKey"
                  type="search"
                  defaultValue={filters.inputRecordKey}
                  maxLength={60}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                From
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="from"
                  type="date"
                  defaultValue={filters.inputFrom}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                To
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="to"
                  type="date"
                  defaultValue={filters.inputTo}
                />
              </label>

              <button
                className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                type="submit"
              >
                Apply filters
              </button>
            </form>
          </section>

          {filters.errors.length > 0 ? (
            <ul
              className="mb-4 list-disc rounded-[10px] border border-red-200 bg-red-50 p-4 pl-9 text-sm text-red-800"
              role="alert"
            >
              {filters.errors.map((error) => <li key={error}>{error}</li>)}
            </ul>
          ) : null}

          <section className="overflow-hidden rounded-[10px] border border-hope-border bg-white shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <div className="border-b border-hope-border px-4 py-3 text-sm text-hope-ink/75">
              {totalCount.toLocaleString()} audit{" "}
              {totalCount === 1 ? "entry" : "entries"}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] border-collapse text-left text-sm">
                <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                  <tr>
                    <th className="px-4 py-3" scope="col">Date / time</th>
                    <th className="px-4 py-3" scope="col">User</th>
                    <th className="px-4 py-3" scope="col">Table</th>
                    <th className="px-4 py-3" scope="col">Action</th>
                    <th className="px-4 py-3" scope="col">Record key</th>
                    <th className="px-4 py-3" scope="col">Changes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hope-border">
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        className="px-4 py-8 text-center text-sm text-hope-ink/75"
                        colSpan={6}
                      >
                        {filters.errors.length === 0
                          ? "No audit entries match these filters"
                          : "Correct the filters to view audit entries."}
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr className="align-top hover:bg-hope-sage/30" key={row.audit_id}>
                        <td className="whitespace-nowrap px-4 py-3">
                          {formatAuditTimestamp(row.action_at)}
                        </td>
                        <td className="max-w-[200px] break-all px-4 py-3">
                          {row.action_by}
                        </td>
                        <td className="px-4 py-3">{row.table_name}</td>
                        <td className="px-4 py-3 font-semibold">{row.action}</td>
                        <td className="max-w-[180px] break-all px-4 py-3">
                          {row.record_key}
                        </td>
                        <td className="px-4 py-3">
                          <AuditLogDetails
                            oldValues={row.old_values}
                            newValues={row.new_values}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {filters.errors.length === 0 ? (
              <nav
                className="flex flex-wrap items-center justify-between gap-3 border-t border-hope-border px-4 py-3"
                aria-label="Audit log pagination"
              >
                <p className="text-sm text-hope-ink/75">
                  Page {page} of {totalPages}
                </p>
                <div className="flex gap-2">
                  {page > 1 ? (
                    <Link
                      className="inline-flex min-h-9 items-center rounded-[6px] border border-hope-border bg-white px-3 text-sm font-semibold text-hope-forest no-underline hover:bg-hope-ivory"
                      href={buildPageHref(filters, page - 1)}
                      rel="prev"
                    >
                      Previous
                    </Link>
                  ) : (
                    <span
                      className="inline-flex min-h-9 items-center rounded-[6px] border border-hope-border px-3 text-sm font-semibold text-hope-ink/40"
                      aria-disabled="true"
                    >
                      Previous
                    </span>
                  )}
                  {page < totalPages ? (
                    <Link
                      className="inline-flex min-h-9 items-center rounded-[6px] border border-hope-border bg-white px-3 text-sm font-semibold text-hope-forest no-underline hover:bg-hope-ivory"
                      href={buildPageHref(filters, page + 1)}
                      rel="next"
                    >
                      Next
                    </Link>
                  ) : (
                    <span
                      className="inline-flex min-h-9 items-center rounded-[6px] border border-hope-border px-3 text-sm font-semibold text-hope-ink/40"
                      aria-disabled="true"
                    >
                      Next
                    </span>
                  )}
                </div>
              </nav>
            ) : null}
          </section>
        </section>
      </main>
    </AppShell>
  );
}
