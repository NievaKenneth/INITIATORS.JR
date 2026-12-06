import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { hasRight } from "@/lib/rights";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

type EmployeeProfilePageProps = {
  params: Promise<{ empno: string }>;
};

type EmployeeProfile = {
  empno: string;
  lastname: string | null;
  firstname: string | null;
  gender: string | null;
  birthdate: string | null;
  hiredate: string | null;
  sepdate: string | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type JobHistoryRow = {
  empno: string;
  jobcode: string;
  effdate: string;
  salary: number;
  deptcode: string | null;
  is_deleted?: boolean;
  stamp?: string | null;
  jobdesc: string | null;
  deptname: string | null;
};

function getStampActorId(stamp: string | null | undefined) {
  const match = stamp ? /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(stamp) : null;
  if (!match) {
    return null;
  }

  return match[2].replace(
    /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/i,
    "$1-$2-$3-$4-$5",
  );
}

function displayStamp(stamp: string | null, names: Map<string, string>) {
  if (!stamp) {
    return "";
  }
  const match = /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(stamp);
  if (!match) {
    return stamp;
  }
  const displayName = names.get(match[2].toLowerCase());
  return displayName
    ? `${match[1]}${displayName}${stamp.slice(match[0].length)}`
    : stamp;
}

function ProfileError({ message }: { message: string }) {
  return (
    <section
      className="rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]"
      role="alert"
    >
      <p className="text-sm text-red-800">{message}</p>
    </section>
  );
}

export default function EmployeeProfilePage({
  params,
}: EmployeeProfilePageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hope-ivory px-4 py-8 text-hope-ink sm:px-6">
          <section className="mx-auto w-full max-w-3xl rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <p className="text-sm text-hope-ink/80">
              Loading employee profile...
            </p>
          </section>
        </main>
      }
    >
      <EmployeeProfilePageContent params={params} />
    </Suspense>
  );
}

async function EmployeeProfilePageContent({
  params,
}: EmployeeProfilePageProps) {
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

  const { empno } = await params;
  if (!/^\d{5}$/.test(empno)) {
    notFound();
  }

  const isAdmin =
    appUser.role_code === "admin" || appUser.role_code === "superadmin";
  const admin = createAdminClient();
  let canViewJobHistory = isAdmin;
  let permissionError = false;
  if (!isAdmin) {
    try {
      canViewJobHistory = await hasRight(
        appUser.user_id,
        "humanResources.jobHistory.view",
      );
    } catch (error) {
      console.error("Unable to verify employee profile history access.", error);
      permissionError = true;
    }
  }

  const employeeQuery = isAdmin
    ? admin
        .from("employee")
        .select(
          "empno, lastname, firstname, gender, birthdate, hiredate, sepdate, is_deleted, stamp",
        )
        .eq("empno", empno)
        .maybeSingle()
    : admin
        .from("employee_active")
        .select("empno, lastname, firstname, gender, birthdate, hiredate, sepdate")
        .eq("empno", empno)
        .maybeSingle();
  const { data: employeeData, error: employeeError } = await employeeQuery;

  if (employeeError) {
    console.error("Unable to load employee profile.", {
      code: employeeError.code,
    });
  }
  if (!employeeData && !employeeError) {
    notFound();
  }

  const employee = employeeData as EmployeeProfile | null;
  let historyRows: JobHistoryRow[] = [];
  let historyError = "";
  let stampNames = new Map<string, string>();

  if (employee && canViewJobHistory && !permissionError) {
    const historyQuery = admin
      .from(isAdmin ? "jobhistory" : "jobhistory_active")
      .select("empno, jobcode, effdate, salary, deptcode, is_deleted, stamp")
      .eq("empno", empno)
      .order("effdate", { ascending: false })
      .order("jobcode", { ascending: true });
    const { data: historyData, error: jobHistoryError } = await historyQuery;

    if (jobHistoryError) {
      console.error("Unable to load employee profile job history.", {
        code: jobHistoryError.code,
      });
      historyError = "Unable to load job history. Please try again.";
    } else {
      const rows = historyData ?? [];
      const jobcodes = Array.from(new Set(rows.map((row) => row.jobcode)));
      const deptcodes = Array.from(
        new Set(rows.map((row) => row.deptcode).filter(Boolean)),
      );
      const [jobsResult, departmentsResult] = await Promise.all([
        jobcodes.length > 0
          ? admin.from("job").select("jobcode, jobdesc").in("jobcode", jobcodes)
          : Promise.resolve({ data: [], error: null }),
        deptcodes.length > 0
          ? admin
              .from("department")
              .select("deptcode, deptname")
              .in("deptcode", deptcodes)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (jobsResult.error || departmentsResult.error) {
        console.error("Unable to load employee profile job descriptions.", {
          code: jobsResult.error?.code ?? departmentsResult.error?.code,
        });
        historyError = "Unable to load job history. Please try again.";
      } else {
        const jobNames = new Map(
          (jobsResult.data ?? []).map((job) => [job.jobcode, job.jobdesc]),
        );
        const departmentNames = new Map(
          (departmentsResult.data ?? []).map((department) => [
            department.deptcode,
            department.deptname,
          ]),
        );
        historyRows = rows.map((row) => ({
          empno: row.empno,
          jobcode: row.jobcode,
          effdate: row.effdate,
          salary: Number(row.salary),
          deptcode: row.deptcode,
          jobdesc: jobNames.get(row.jobcode) ?? null,
          deptname: row.deptcode
            ? departmentNames.get(row.deptcode) ?? null
            : null,
          ...(isAdmin
            ? { is_deleted: row.is_deleted, stamp: row.stamp }
            : {}),
        }));

        if (isAdmin) {
          const actorIds = Array.from(
            new Set(
              rows
                .map((row) => getStampActorId(row.stamp))
                .filter((userId): userId is string => userId !== null),
            ),
          );
          if (actorIds.length > 0) {
            const { data: users, error: usersError } = await admin
              .from("app_user")
              .select("user_id, first_name, last_name")
              .in("user_id", actorIds);
            if (usersError) {
              console.error("Unable to load employee profile stamp names.", {
                code: usersError.code,
              });
              historyError = "Unable to load job history. Please try again.";
              historyRows = [];
            } else {
              stampNames = new Map(
                (users ?? []).map((user) => [
                  user.user_id.replace(/-/g, "").toLowerCase(),
                  `${user.first_name} ${user.last_name}`.trim(),
                ]),
              );
            }
          }
        }
      }
    }
  }

  const { data: employeeStampActor, error: employeeStampError } =
    employee && isAdmin
      ? await (async () => {
          const actorId = getStampActorId(employee.stamp);
          if (!actorId) {
            return { data: null, error: null };
          }
          const result = await admin
            .from("app_user")
            .select("user_id, first_name, last_name")
            .eq("user_id", actorId)
            .maybeSingle();
          return result;
        })()
      : { data: null, error: null };

  if (employeeStampError) {
    console.error("Unable to load employee profile stamp name.", {
      code: employeeStampError.code,
    });
  }

  if (!employee && employeeError) {
    return (
      <AppShell appUser={appUser} moduleAccess={moduleAccess} currentPath="/hr">
        <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 lg:px-8">
          <section className="mx-auto w-full max-w-4xl">
            <Link
              className="mb-5 inline-flex text-sm font-semibold text-hope-green-2 underline underline-offset-2"
              href="/hr?tab=employees"
            >
              Back to Employees
            </Link>
            <ProfileError message="Unable to load employee profile. Please try again." />
          </section>
        </main>
      </AppShell>
    );
  }

  if (!employee) {
    notFound();
  }

  const currentJob = historyRows[0] ?? null;
  const employeeStampNames = new Map(stampNames);
  if (employeeStampActor) {
    employeeStampNames.set(
      employeeStampActor.user_id.replace(/-/g, "").toLowerCase(),
      `${employeeStampActor.first_name} ${employeeStampActor.last_name}`.trim(),
    );
  }
  const employeeStamp = displayStamp(
    employee.stamp ?? null,
    employeeStampNames,
  );

  return (
    <AppShell appUser={appUser} moduleAccess={moduleAccess} currentPath="/hr">
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-4xl">
          <Link
            className="mb-5 inline-flex text-sm font-semibold text-hope-green-2 underline underline-offset-2 hover:text-hope-forest"
            href="/hr?tab=employees"
          >
            Back to Employees
          </Link>

          <header className="mb-6">
            <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
              Human Resources / Employees
            </p>
            <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
              {employee.firstname} {employee.lastname}
            </h1>
            <p className="mt-2 text-sm text-hope-ink/75">
              Employee No. {employee.empno}
            </p>
          </header>

          <section className="mb-6 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-6">
            <h2 className="mb-4 text-lg font-semibold text-hope-forest">
              Employee details
            </h2>
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">Name</dt>
                <dd className="mt-1 text-sm">
                  {employee.firstname} {employee.lastname}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">Gender</dt>
                <dd className="mt-1 text-sm">
                  {employee.gender === "M"
                    ? "Male"
                    : employee.gender === "F"
                      ? "Female"
                      : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">
                  Birth date
                </dt>
                <dd className="mt-1 text-sm">{employee.birthdate ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">
                  Hire date
                </dt>
                <dd className="mt-1 text-sm">{employee.hiredate ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">
                  Separation date
                </dt>
                <dd className="mt-1 text-sm">{employee.sepdate ?? "—"}</dd>
              </div>
              {isAdmin ? (
                <>
                  <div>
                    <dt className="text-xs font-semibold text-hope-ink/70">
                      Status
                    </dt>
                    <dd className="mt-1 text-sm">
                      <span
                        className={
                          employee.is_deleted
                            ? "inline-flex rounded-full bg-hope-ivory px-2.5 py-1 text-xs font-semibold text-hope-ink/75"
                            : "inline-flex rounded-full bg-hope-sage px-2.5 py-1 text-xs font-semibold text-hope-forest"
                        }
                      >
                        {employee.is_deleted ? "Inactive" : "Active"}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-hope-ink/70">
                      Stamp
                    </dt>
                    <dd className="mt-1 text-sm">{employeeStamp}</dd>
                  </div>
                </>
              ) : null}
            </dl>
          </section>

          <section className="mb-6 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-6">
            <h2 className="mb-4 text-lg font-semibold text-hope-forest">
              Current job
            </h2>
            {permissionError ? (
              <ProfileError message="Unable to verify job history access. Please try again." />
            ) : !canViewJobHistory ? (
              <p className="text-sm text-hope-ink/75">
                Job history is not available with your current access.
              </p>
            ) : historyError ? (
              <ProfileError message={historyError} />
            ) : currentJob ? (
              <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold text-hope-ink/70">Job</dt>
                  <dd className="mt-1 text-sm">
                    {currentJob.jobcode}
                    {currentJob.jobdesc ? ` — ${currentJob.jobdesc}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-hope-ink/70">
                    Department
                  </dt>
                  <dd className="mt-1 text-sm">
                    {currentJob.deptcode ?? "—"}
                    {currentJob.deptname ? ` — ${currentJob.deptname}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-hope-ink/70">
                    Salary
                  </dt>
                  <dd className="mt-1 text-sm">
                    {currentJob.salary.toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-hope-ink/70">
                    Effective date
                  </dt>
                  <dd className="mt-1 text-sm">{currentJob.effdate}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-hope-ink/75">No job history yet</p>
            )}
          </section>

          <section className="rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-6">
            <h2 className="mb-4 text-lg font-semibold text-hope-forest">
              Job timeline
            </h2>
            {permissionError ? (
              <ProfileError message="Unable to verify job history access. Please try again." />
            ) : !canViewJobHistory ? (
              <p className="text-sm text-hope-ink/75">
                Job history is not available with your current access.
              </p>
            ) : historyError ? (
              <ProfileError message={historyError} />
            ) : historyRows.length === 0 ? (
              <p className="text-sm text-hope-ink/75">No job history yet</p>
            ) : (
              <ol className="space-y-4">
                {historyRows.map((row, index) => (
                  <li
                    className="border-l-2 border-hope-sage pl-4"
                    key={`${row.empno}-${row.jobcode}-${row.effdate}`}
                  >
                    <p className="text-xs font-semibold text-hope-green-2">
                      {row.effdate}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-hope-forest">
                      {row.jobcode}
                      {row.jobdesc ? ` — ${row.jobdesc}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-hope-ink/80">
                      {row.deptcode ?? "—"}
                      {row.deptname ? ` — ${row.deptname}` : ""}
                      {" · Salary "}
                      {row.salary.toFixed(2)}
                    </p>
                    {isAdmin ? (
                      <p className="mt-1 text-xs text-hope-ink/65">
                        {row.is_deleted ? "Inactive" : "Active"}
                        {row.stamp ? ` · ${displayStamp(row.stamp, stampNames)}` : ""}
                      </p>
                    ) : null}
                    {index < historyRows.length - 1 ? (
                      <span className="sr-only">Previous history row follows.</span>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </section>
      </main>
    </AppShell>
  );
}
