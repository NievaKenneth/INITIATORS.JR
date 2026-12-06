import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import DepartmentFormDialog from "@/features/departments/DepartmentFormDialog";
import DepartmentStatusAction from "@/features/departments/DepartmentStatusAction";
import JobFormDialog from "@/features/jobs/JobFormDialog";
import JobStatusAction from "@/features/jobs/JobStatusAction";
import EmployeeFormDialog from "@/features/employees/EmployeeFormDialog";
import EmployeeSeparationDialog from "@/features/employees/EmployeeSeparationDialog";
import EmployeeStatusAction from "@/features/employees/EmployeeStatusAction";
import EmployeeJobHistoryDialog from "@/features/employees/EmployeeJobHistoryDialog";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { hasRight } from "@/lib/rights";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

type StatusFilter = "all" | "active" | "inactive";
type HrTab = "departments" | "jobs" | "employees";
type EmploymentFilter = "all" | "current" | "separated";
type GenderFilter = "all" | "M" | "F";
type SearchParam = string | string[] | undefined;

type DepartmentSearchParams = {
  q?: SearchParam;
  status?: SearchParam;
  tab?: SearchParam;
  employment?: SearchParam;
  gender?: SearchParam;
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

type JobRow = {
  jobcode: string;
  jobdesc: string | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type JobCounts = {
  active: number;
  inactive: number;
  all: number;
};

type EmployeeRow = {
  empno: string;
  lastname: string | null;
  firstname: string | null;
  gender: string | null;
  hiredate: string | null;
  sepdate: string | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type EmployeeCounts = {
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

function getEmploymentFilter(value: string): EmploymentFilter {
  return value === "current" || value === "separated" ? value : "all";
}

function getGenderFilter(value: string): GenderFilter {
  return value === "M" || value === "F" ? value : "all";
}

function buildSearchFilter(search: string, columns: string[]) {
  const escaped = search
    .replace(/[\r\n]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
  const pattern = `"%${escaped}%"`;

  return columns
    .map((column) => `${column}.ilike.${pattern}`)
    .join(",");
}

function buildStatusHref(
  tab: HrTab,
  status: StatusFilter,
  search: string,
  employment: EmploymentFilter,
  gender: GenderFilter,
) {
  const params = new URLSearchParams();
  params.set("tab", tab);
  if (search) {
    params.set("q", search);
  }
  params.set("status", status);
  if (tab === "employees") {
    if (employment !== "all") {
      params.set("employment", employment);
    }
    if (gender !== "all") {
      params.set("gender", gender);
    }
  }
  return `/hr?${params.toString()}`;
}

function buildTabHref(
  tab: HrTab,
  search: string,
  status: StatusFilter,
  isAdmin: boolean,
  employment: EmploymentFilter,
  gender: GenderFilter,
) {
  const params = new URLSearchParams();
  params.set("tab", tab);
  if (search) {
    params.set("q", search);
  }
  if (isAdmin) {
    params.set("status", status);
  }
  if (tab === "employees") {
    if (employment !== "all") {
      params.set("employment", employment);
    }
    if (gender !== "all") {
      params.set("gender", gender);
    }
  }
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

async function getJobCount(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  isDeleted?: boolean,
) {
  let query = admin
    .from("job")
    .select("jobcode", { count: "exact", head: true });

  if (isDeleted !== undefined) {
    query = query.eq("is_deleted", isDeleted);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { count, error } = await query;
  if (error) {
    console.error("Unable to count jobs.", { code: error.code });
    throw new Error("Unable to count jobs.");
  }
  if (count === null) {
    throw new Error("Job count was not returned.");
  }

  return count;
}

async function getEmployeeCount(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  employment: EmploymentFilter,
  gender: GenderFilter,
  isDeleted?: boolean,
) {
  let query = admin
    .from("employee")
    .select("empno", { count: "exact", head: true });

  if (isDeleted !== undefined) {
    query = query.eq("is_deleted", isDeleted);
  }
  if (employment === "current") {
    query = query.is("sepdate", null);
  } else if (employment === "separated") {
    query = query.not("sepdate", "is", null);
  }
  if (gender !== "all") {
    query = query.eq("gender", gender);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { count, error } = await query;
  if (error) {
    console.error("Unable to count employees.", { code: error.code });
    throw new Error("Unable to count employees.");
  }
  if (count === null) {
    throw new Error("Employee count was not returned.");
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

async function getAdminJobs(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  status: StatusFilter,
): Promise<JobRow[]> {
  let query = admin
    .from("job")
    .select("jobcode, jobdesc, is_deleted, stamp")
    .order("jobcode");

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
    console.error("Unable to load jobs.", { code: error.code });
    throw new Error("Unable to load jobs.");
  }
  if (!data) {
    throw new Error("Job query returned no result.");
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
      console.error("Unable to load job stamp names.", {
        code: usersError.code,
      });
      throw new Error("Unable to load job stamp names.");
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

async function getActiveJobs(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
): Promise<JobRow[]> {
  let query = admin
    .from("job_active")
    .select("jobcode, jobdesc")
    .order("jobcode");

  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load active jobs.", { code: error.code });
    throw new Error("Unable to load active jobs.");
  }
  if (!data) {
    throw new Error("Active job query returned no result.");
  }

  return data;
}

async function getAdminEmployees(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  status: StatusFilter,
  employment: EmploymentFilter,
  gender: GenderFilter,
): Promise<EmployeeRow[]> {
  let query = admin
    .from("employee")
    .select(
      "empno, lastname, firstname, gender, hiredate, sepdate, is_deleted, stamp",
    )
    .order("lastname")
    .order("firstname")
    .order("empno");

  if (status === "active") {
    query = query.eq("is_deleted", false);
  } else if (status === "inactive") {
    query = query.eq("is_deleted", true);
  }
  if (employment === "current") {
    query = query.is("sepdate", null);
  } else if (employment === "separated") {
    query = query.not("sepdate", "is", null);
  }
  if (gender !== "all") {
    query = query.eq("gender", gender);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load employees.", { code: error.code });
    throw new Error("Unable to load employees.");
  }
  if (!data) {
    throw new Error("Employee query returned no result.");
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
      console.error("Unable to load employee stamp names.", {
        code: usersError.code,
      });
      throw new Error("Unable to load employee stamp names.");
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

async function getActiveEmployees(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  employment: EmploymentFilter,
  gender: GenderFilter,
): Promise<EmployeeRow[]> {
  let query = admin
    .from("employee_active")
    .select("empno, lastname, firstname, gender, hiredate, sepdate")
    .order("lastname")
    .order("firstname")
    .order("empno");

  if (employment === "current") {
    query = query.is("sepdate", null);
  } else if (employment === "separated") {
    query = query.not("sepdate", "is", null);
  }
  if (gender !== "all") {
    query = query.eq("gender", gender);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load active employees.", { code: error.code });
    throw new Error("Unable to load active employees.");
  }
  if (!data) {
    throw new Error("Active employee query returned no result.");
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

  const params = await searchParams;
  const requestedTab = firstValue(params.tab);
  const tab: HrTab =
    requestedTab === "jobs" || requestedTab === "employees"
      ? requestedTab
      : "departments";
  const isAdmin =
    appUser.role_code === "admin" || appUser.role_code === "superadmin";
  const employment = getEmploymentFilter(firstValue(params.employment));
  const gender = getGenderFilter(firstValue(params.gender));
  let canAdd = isAdmin;
  let canEdit = isAdmin;
  let canDelete = isAdmin;
  let canViewJobHistory = isAdmin;
  let canAddJobHistory = isAdmin;
  let canEditJobHistory = isAdmin;
  let canDeleteJobHistory = isAdmin;
  if (!isAdmin && tab === "employees") {
    [
      canAdd,
      canEdit,
      canDelete,
      canViewJobHistory,
      canAddJobHistory,
      canEditJobHistory,
      canDeleteJobHistory,
    ] = await Promise.all([
      hasRight(appUser.user_id, "humanResources.employee.add"),
      hasRight(appUser.user_id, "humanResources.employee.edit"),
      hasRight(appUser.user_id, "humanResources.employee.delete"),
      hasRight(appUser.user_id, "humanResources.jobHistory.view"),
      hasRight(appUser.user_id, "humanResources.jobHistory.add"),
      hasRight(appUser.user_id, "humanResources.jobHistory.edit"),
      hasRight(appUser.user_id, "humanResources.jobHistory.delete"),
    ]);
  } else if (!isAdmin && tab === "jobs") {
    [canAdd, canEdit, canDelete] = await Promise.all([
      hasRight(appUser.user_id, "humanResources.job.add"),
      hasRight(appUser.user_id, "humanResources.job.edit"),
      hasRight(appUser.user_id, "humanResources.job.delete"),
    ]);
  } else if (!isAdmin && tab === "departments") {
    [canAdd, canEdit, canDelete] = await Promise.all([
      hasRight(appUser.user_id, "humanResources.department.add"),
      hasRight(appUser.user_id, "humanResources.department.edit"),
      hasRight(appUser.user_id, "humanResources.department.delete"),
    ]);
  }

  const search = firstValue(params.q).trim();
  const status = isAdmin ? getStatusFilter(firstValue(params.status)) : "active";
  const searchColumns =
    tab === "jobs"
      ? ["jobcode", "jobdesc"]
      : tab === "employees"
        ? ["empno", "firstname", "lastname"]
        : ["deptcode", "deptname"];
  const searchFilter = search
    ? buildSearchFilter(search, searchColumns)
    : null;
  const admin = createAdminClient();

  let counts: DepartmentCounts | JobCounts | EmployeeCounts | null = null;
  if (isAdmin) {
    if (tab === "jobs") {
      const [active, inactive, all] = await Promise.all([
        getJobCount(admin, searchFilter, false),
        getJobCount(admin, searchFilter, true),
        getJobCount(admin, searchFilter),
      ]);
      counts = { active, inactive, all };
    } else if (tab === "employees") {
      const [active, inactive, all] = await Promise.all([
        getEmployeeCount(admin, searchFilter, employment, gender, false),
        getEmployeeCount(admin, searchFilter, employment, gender, true),
        getEmployeeCount(admin, searchFilter, employment, gender),
      ]);
      counts = { active, inactive, all };
    } else {
      const [active, inactive, all] = await Promise.all([
        getDepartmentCount(admin, searchFilter, false),
        getDepartmentCount(admin, searchFilter, true),
        getDepartmentCount(admin, searchFilter),
      ]);
      counts = { active, inactive, all };
    }
  }

  const departments: DepartmentRow[] =
    tab === "departments"
      ? isAdmin
        ? await getAdminDepartments(admin, searchFilter, status)
        : await getActiveDepartments(admin, searchFilter)
      : [];
  const jobs: JobRow[] =
    tab === "jobs"
      ? isAdmin
        ? await getAdminJobs(admin, searchFilter, status)
        : await getActiveJobs(admin, searchFilter)
      : [];
  const employees: EmployeeRow[] =
    tab === "employees"
      ? isAdmin
        ? await getAdminEmployees(
            admin,
            searchFilter,
            status,
            employment,
            gender,
          )
        : await getActiveEmployees(admin, searchFilter, employment, gender)
      : [];
  const hasActions =
    tab !== "employees" && (canEdit || canDelete || isAdmin);
  const hasEmployeeActions =
    tab === "employees" &&
    (canEdit || canDelete || canViewJobHistory || isAdmin);
  const hasEmployeeFilters =
    Boolean(search) ||
    employment !== "all" ||
    gender !== "all" ||
    (isAdmin && status !== "all");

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
                {tab === "jobs"
                  ? "Jobs"
                  : tab === "employees"
                    ? "Employees"
                    : "Departments"}
              </h1>
              <p className="mt-2 text-sm leading-6 text-hope-ink/80">
                {tab === "jobs"
                  ? "Search and manage job records."
                  : tab === "employees"
                    ? "Search and filter employee records."
                    : "Search and manage department records."}
              </p>
            </div>
            {tab === "employees" ? (
              canAdd ? <EmployeeFormDialog mode="add" /> : null
            ) : canAdd ? (
              tab === "jobs" ? (
                <JobFormDialog mode="add" />
              ) : (
                <DepartmentFormDialog mode="add" />
              )
            ) : null}
          </header>

          <nav
            className="mb-5 flex flex-wrap gap-2"
            aria-label="Human Resources sections"
          >
            {(
              [
                ["departments", "Departments"],
                ["jobs", "Jobs"],
                ["employees", "Employees"],
              ] as const
            ).map(([section, label]) => (
              <Link
                className={`inline-flex min-h-9 items-center rounded-[6px] border px-3 text-sm font-semibold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 ${
                  tab === section
                    ? "border-hope-green-2 bg-hope-sage text-hope-forest"
                    : "border-hope-border bg-white text-hope-forest hover:bg-hope-ivory"
                }`}
                href={buildTabHref(
                  section,
                  search,
                  status,
                  isAdmin,
                  employment,
                  gender,
                )}
                key={section}
                aria-current={tab === section ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>

          <section className="mb-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <form
              action="/hr"
              className={`grid items-end gap-4 sm:grid-cols-2 ${
                tab === "employees" ? "lg:grid-cols-4" : "lg:grid-cols-3"
              }`}
              method="get"
            >
              <input name="tab" type="hidden" value={tab} />
              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Search
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="q"
                  placeholder={
                    tab === "jobs"
                      ? "Job code or description"
                      : tab === "employees"
                        ? "Employee number or name"
                        : "Department code or name"
                  }
                  type="search"
                  defaultValue={search}
                />
              </label>
              {tab === "employees" ? (
                <>
                  <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                    Employment
                    <select
                      className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                      name="employment"
                      defaultValue={employment}
                    >
                      <option value="all">All</option>
                      <option value="current">Current</option>
                      <option value="separated">Separated</option>
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                    Gender
                    <select
                      className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                      name="gender"
                      defaultValue={gender}
                    >
                      <option value="all">All</option>
                      <option value="M">M</option>
                      <option value="F">F</option>
                    </select>
                  </label>
                </>
              ) : null}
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
              aria-label={`${
                tab === "jobs"
                  ? "Job"
                  : tab === "employees"
                    ? "Employee"
                    : "Department"
              } status filter`}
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
                  href={buildStatusHref(
                    tab,
                    filter,
                    search,
                    employment,
                    gender,
                  )}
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

          {tab === "departments" ? (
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
                    {departments.length === 0 ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-sm text-hope-ink/75"
                          colSpan={2 + (isAdmin ? 2 : 0) + (hasActions ? 1 : 0)}
                        >
                          No departments found.
                        </td>
                      </tr>
                    ) : (
                      departments.map((row) => {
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
          ) : tab === "jobs" ? (
            <section className="overflow-hidden rounded-[10px] border border-hope-border bg-white shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                  <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                    <tr>
                      <th className="px-4 py-3" scope="col">Job Code</th>
                      <th className="px-4 py-3" scope="col">Job Description</th>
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
                    {jobs.length === 0 ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-sm text-hope-ink/75"
                          colSpan={2 + (isAdmin ? 2 : 0) + (hasActions ? 1 : 0)}
                        >
                          No jobs found.
                        </td>
                      </tr>
                    ) : (
                      jobs.map((row) => {
                        const inactive = isAdmin && row.is_deleted === true;
                        return (
                          <tr
                            className={
                              inactive
                                ? "bg-hope-ivory text-hope-ink/75"
                                : "hover:bg-hope-sage/30"
                            }
                            key={row.jobcode}
                          >
                            <td className="px-4 py-3 font-medium text-hope-forest">
                              {row.jobcode}
                            </td>
                            <td className="px-4 py-3">{row.jobdesc ?? ""}</td>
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
                                      <JobFormDialog
                                        mode="edit"
                                        job={{
                                          jobcode: row.jobcode,
                                          jobdesc: row.jobdesc,
                                        }}
                                      />
                                    ) : null}
                                    {canDelete ? (
                                      <JobStatusAction
                                        action="delete"
                                        jobcode={row.jobcode}
                                        jobdesc={row.jobdesc}
                                      />
                                    ) : null}
                                  </div>
                                ) : isAdmin ? (
                                  <JobStatusAction
                                    action="restore"
                                    jobcode={row.jobcode}
                                    jobdesc={row.jobdesc}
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
          ) : (
            <section className="overflow-hidden rounded-[10px] border border-hope-border bg-white shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                  <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                    <tr>
                      <th className="px-4 py-3" scope="col">Emp No</th>
                      <th className="px-4 py-3" scope="col">Last Name</th>
                      <th className="px-4 py-3" scope="col">First Name</th>
                      <th className="px-4 py-3" scope="col">Gender</th>
                      <th className="px-4 py-3" scope="col">Hire Date</th>
                      <th className="px-4 py-3" scope="col">Separation Date</th>
                      {isAdmin ? (
                        <>
                          <th className="px-4 py-3" scope="col">Status</th>
                          <th className="px-4 py-3" scope="col">Stamp</th>
                        </>
                      ) : null}
                      {hasEmployeeActions ? (
                        <th className="px-4 py-3" scope="col">Actions</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hope-border">
                    {employees.length === 0 ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-sm text-hope-ink/75"
                          colSpan={
                            6 + (isAdmin ? 2 : 0) + (hasEmployeeActions ? 1 : 0)
                          }
                        >
                          <div className="flex flex-col items-center gap-2">
                            <span>No employees found.</span>
                            {hasEmployeeFilters ? (
                              <Link
                                className="font-semibold text-hope-green-2 underline underline-offset-2 hover:text-hope-forest"
                                href="/hr?tab=employees"
                              >
                                Clear search
                              </Link>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      employees.map((row) => {
                        const inactive = isAdmin && row.is_deleted === true;
                        return (
                          <tr
                            className={
                              inactive
                                ? "bg-hope-ivory text-hope-ink/75"
                                : "hover:bg-hope-sage/30"
                            }
                            key={row.empno}
                          >
                            <td className="px-4 py-3 font-medium text-hope-forest">
                              {row.empno}
                            </td>
                            <td className="px-4 py-3">
                              <Link
                                className="font-medium text-hope-green-2 underline underline-offset-2 hover:text-hope-forest"
                                href={`/hr/employees/${encodeURIComponent(row.empno)}`}
                              >
                                {row.lastname ?? ""}
                              </Link>
                            </td>
                            <td className="px-4 py-3">{row.firstname ?? ""}</td>
                            <td className="px-4 py-3">{row.gender ?? "—"}</td>
                            <td className="px-4 py-3">{row.hiredate ?? "—"}</td>
                            <td className="px-4 py-3">
                              {row.sepdate ? (
                                <span className="inline-flex flex-wrap items-center gap-2">
                                  <span>{row.sepdate}</span>
                                  {!inactive ? (
                                    <span className="rounded-full bg-hope-gold/20 px-2 py-0.5 text-[10px] font-semibold text-hope-forest">
                                      Separated
                                    </span>
                                  ) : null}
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            {isAdmin ? (
                              <>
                                <td className="px-4 py-3">
                                  {inactive ? "Inactive" : "Active"}
                                </td>
                                <td className="px-4 py-3">{row.stamp ?? ""}</td>
                              </>
                            ) : null}
                            {hasEmployeeActions ? (
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-2">
                                  {!inactive && canEdit ? (
                                    <>
                                      <EmployeeFormDialog
                                        mode="edit"
                                        empno={row.empno}
                                      />
                                      <EmployeeSeparationDialog
                                        empno={row.empno}
                                        hiredate={row.hiredate}
                                        sepdate={row.sepdate}
                                      />
                                    </>
                                  ) : null}
                                  {!inactive && canDelete ? (
                                    <EmployeeStatusAction
                                      action="delete"
                                      empno={row.empno}
                                      firstname={row.firstname}
                                      lastname={row.lastname}
                                    />
                                  ) : null}
                                  {inactive && isAdmin ? (
                                    <EmployeeStatusAction
                                      action="restore"
                                      empno={row.empno}
                                      firstname={row.firstname}
                                      lastname={row.lastname}
                                    />
                                  ) : null}
                                  {canViewJobHistory ? (
                                    <EmployeeJobHistoryDialog
                                      empno={row.empno}
                                      isEmployeeActive={!inactive}
                                      isAdmin={isAdmin}
                                      canAdd={canAddJobHistory}
                                      canEdit={canEditJobHistory}
                                      canDelete={canDeleteJobHistory}
                                    />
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
            </section>
          )}
        </section>
      </main>
    </AppShell>
  );
}
