import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import DepartmentFormDialog from "@/features/departments/DepartmentFormDialog";
import DepartmentStatusAction from "@/features/departments/DepartmentStatusAction";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { hasRight } from "@/lib/rights";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

type StatusFilter = "all" | "active" | "inactive";
type SearchParam = string | string[] | undefined;

type DepartmentSearchParams = {
  q?: SearchParam;
  status?: SearchParam;
};

type DepartmentPageProps = {
  searchParams: Promise<DepartmentSearchParams>;
};

type DepartmentRow = {
  deptcode: string;
  deptname: string | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type DepartmentCounts = {
  active: number;
  inactive: number;
  all: number;
};

function firstValue(value: SearchParam) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function getStatusFilter(value: string): StatusFilter {
  return value === "active" || value === "inactive" ? value : "all";
}

function buildSearchFilter(search: string) {
  const escaped = search
    .replace(/[\r\n]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
  const pattern = `"%${escaped}%"`;

  return ["deptcode", "deptname"]
    .map((column) => `${column}.ilike.${pattern}`)
    .join(",");
}

function buildStatusHref(status: StatusFilter, search: string) {
  const params = new URLSearchParams();
  if (search) {
    params.set("q", search);
  }
  params.set("status", status);
  return `/hr?${params.toString()}`;
}

async function getDepartmentCount(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  isDeleted?: boolean,
) {
  let query = admin
    .from("department")
    .select("deptcode", { count: "exact", head: true });

  if (isDeleted !== undefined) {
    query = query.eq("is_deleted", isDeleted);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { count, error } = await query;
  if (error) {
    console.error("Unable to count departments.", { code: error.code });
    throw new Error("Unable to count departments.");
  }
  if (count === null) {
    throw new Error("Department count was not returned.");
  }

  return count;
}

async function getAdminDepartments(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  status: StatusFilter,
): Promise<DepartmentRow[]> {
  let query = admin
    .from("department")
    .select("deptcode, deptname, is_deleted, stamp")
    .order("deptcode");

  if (status === "active") {
    query = query.eq("is_deleted", false);
  } else if (status === "inactive") {
    query = query.eq("is_deleted", true);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load departments.", { code: error.code });
    throw new Error("Unable to load departments.");
  }
  if (!data) {
    throw new Error("Department query returned no result.");
  }

  const stampActorIds = Array.from(
    new Set(
      data.flatMap(({ stamp }) => {
        const match = stamp
          ? /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(stamp)
          : null;
        if (!match) {
          return [];
        }

        return [
          match[2].replace(
            /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/i,
            "$1-$2-$3-$4-$5",
          ),
        ];
      }),
    ),
  );

  const stampNames = new Map<string, string>();
  if (stampActorIds.length > 0) {
    const { data: users, error: usersError } = await admin
      .from("app_user")
      .select("user_id, first_name, last_name")
      .in("user_id", stampActorIds);

    if (usersError) {
      console.error("Unable to load department stamp names.", {
        code: usersError.code,
      });
      throw new Error("Unable to load department stamp names.");
    }

    for (const user of users ?? []) {
      stampNames.set(
        user.user_id.replace(/-/g, "").toLowerCase(),
        `${user.first_name} ${user.last_name}`.trim(),
      );
    }
  }

  return data.map((row) => {
    if (!row.stamp) {
      return row;
    }

    const match = /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(row.stamp);
    if (!match) {
      return row;
    }

    const displayName = stampNames.get(match[2].toLowerCase());
    if (!displayName) {
      return row;
    }

    return {
      ...row,
      stamp: `${match[1]}${displayName}${row.stamp.slice(match[0].length)}`,
    };
  });
}

async function getActiveDepartments(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
): Promise<DepartmentRow[]> {
  let query = admin
    .from("department_active")
    .select("deptcode, deptname")
    .order("deptcode");

  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load active departments.", { code: error.code });
    throw new Error("Unable to load active departments.");
  }
  if (!data) {
    throw new Error("Active department query returned no result.");
  }

  return data;
}

export default function DepartmentPage({ searchParams }: DepartmentPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hope-ivory px-4 py-8 text-hope-ink sm:px-6">
          <section className="mx-auto w-full max-w-3xl rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <p className="text-sm text-hope-ink/80">Loading departments...</p>
          </section>
        </main>
      }
    >
      <DepartmentPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DepartmentPageContent({
  searchParams,
}: DepartmentPageProps) {
  await connection();
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser || !isApproved || appUser.is_blocked) {
    redirect("/login");
  }
  if (mustChangePassword) {
    redirect("/set-password");
  }
  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    redirect("/login");
  }

  const moduleAccess: WorkspaceModuleAccess =
    await getWorkspaceModuleAccess(appUser);
  if (
    appUser.role_code === "user" &&
    (moduleAccess.moduleLookupFailed ||
      !moduleAccess.modules.some(
        ({ moduleCode }) =>
          moduleCode === "hr" &&
          moduleAccess.enabledModuleCodes.includes(moduleCode),
      ))
  ) {
    redirect("/user-dashboard");
  }

  const isAdmin =
    appUser.role_code === "admin" || appUser.role_code === "superadmin";
  let canAdd = isAdmin;
  let canEdit = isAdmin;
  let canDelete = isAdmin;
  if (!isAdmin) {
    [canAdd, canEdit, canDelete] = await Promise.all([
      hasRight(appUser.user_id, "humanResources.department.add"),
      hasRight(appUser.user_id, "humanResources.department.edit"),
      hasRight(appUser.user_id, "humanResources.department.delete"),
    ]);
  }

  const params = await searchParams;
  const search = firstValue(params.q).trim();
  const status = isAdmin ? getStatusFilter(firstValue(params.status)) : "active";
  const searchFilter = search ? buildSearchFilter(search) : null;
  const admin = createAdminClient();

  let counts: DepartmentCounts | null = null;
  if (isAdmin) {
    const [active, inactive, all] = await Promise.all([
      getDepartmentCount(admin, searchFilter, false),
      getDepartmentCount(admin, searchFilter, true),
      getDepartmentCount(admin, searchFilter),
    ]);
    counts = { active, inactive, all };
  }

  const rows = isAdmin
    ? await getAdminDepartments(admin, searchFilter, status)
    : await getActiveDepartments(admin, searchFilter);
  const hasActions = canEdit || canDelete || isAdmin;

  return (
    <AppShell appUser={appUser} moduleAccess={moduleAccess} currentPath="/hr">
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
                Human Resources
              </p>
              <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
                Departments
              </h1>
              <p className="mt-2 text-sm leading-6 text-hope-ink/80">
                Search and manage department records.
              </p>
            </div>
            {canAdd ? <DepartmentFormDialog mode="add" /> : null}
          </header>

          <section className="mb-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <form
              action="/hr"
              className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3"
              method="get"
            >
              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Search
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="q"
                  placeholder="Department code or name"
                  type="search"
                  defaultValue={search}
                />
              </label>
              {isAdmin ? (
                <input name="status" type="hidden" value={status} />
              ) : null}
              <button
                className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                type="submit"
              >
                Apply filters
              </button>
            </form>
          </section>

          {isAdmin && counts ? (
            <nav
              className="mb-4 flex flex-wrap gap-2"
              aria-label="Department status filter"
            >
              {(
                [
                  ["active", counts.active],
                  ["inactive", counts.inactive],
                  ["all", counts.all],
                ] as const
              ).map(([filter, count]) => (
                <Link
                  className={`inline-flex min-h-9 items-center rounded-[6px] border px-3 text-sm font-semibold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 ${
                    status === filter
                      ? "border-hope-green-2 bg-hope-sage text-hope-forest"
                      : "border-hope-border bg-white text-hope-forest hover:bg-hope-ivory"
                  }`}
                  href={buildStatusHref(filter, search)}
                  key={filter}
                  aria-current={status === filter ? "page" : undefined}
                >
                  {filter === "all"
                    ? `All (${count})`
                    : `${filter === "active" ? "Active" : "Inactive"} (${count})`}
                </Link>
              ))}
            </nav>
          ) : null}

          <section className="overflow-hidden rounded-[10px] border border-hope-border bg-white shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                  <tr>
                    <th className="px-4 py-3" scope="col">Dept Code</th>
                    <th className="px-4 py-3" scope="col">Department Name</th>
                    {isAdmin ? (
                      <>
                        <th className="px-4 py-3" scope="col">Status</th>
                        <th className="px-4 py-3" scope="col">Stamp</th>
                      </>
                    ) : null}
                    {hasActions ? (
                      <th className="px-4 py-3" scope="col">Actions</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hope-border">
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        className="px-4 py-8 text-center text-sm text-hope-ink/75"
                        colSpan={
                          2 + (isAdmin ? 2 : 0) + (hasActions ? 1 : 0)
                        }
                      >
                        No departments found.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const inactive = isAdmin && row.is_deleted === true;
                      return (
                        <tr
                          className={
                            inactive
                              ? "bg-hope-ivory text-hope-ink/75"
                              : "hover:bg-hope-sage/30"
                          }
                          key={row.deptcode}
                        >
                          <td className="px-4 py-3 font-medium text-hope-forest">
                            {row.deptcode}
                          </td>
                          <td className="px-4 py-3">{row.deptname ?? ""}</td>
                          {isAdmin ? (
                            <>
                              <td className="px-4 py-3">
                                {inactive ? "Inactive" : "Active"}
                              </td>
                              <td className="px-4 py-3">{row.stamp ?? ""}</td>
                            </>
                          ) : null}
                          {hasActions ? (
                            <td className="px-4 py-3">
                              {!inactive ? (
                                <div className="flex flex-wrap gap-2">
                                  {canEdit ? (
                                    <DepartmentFormDialog
                                      mode="edit"
                                      department={{
                                        deptcode: row.deptcode,
                                        deptname: row.deptname,
                                      }}
                                    />
                                  ) : null}
                                  {canDelete ? (
                                    <DepartmentStatusAction
                                      action="delete"
                                      deptcode={row.deptcode}
                                      deptname={row.deptname}
                                    />
                                  ) : null}
                                </div>
                              ) : isAdmin ? (
                                <DepartmentStatusAction
                                  action="restore"
                                  deptcode={row.deptcode}
                                  deptname={row.deptname}
                                />
                              ) : null}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </main>
    </AppShell>
  );
}
