import { Suspense } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import ReportFrame from "@/features/reports/ReportFrame";
import ReportLoading from "@/features/reports/ReportLoading";
import {
  formatReportRunDate,
  getReportsAccess,
  hasReportAccess,
} from "@/lib/reports";

type SearchParam = string | string[] | undefined;
type EmployeeJobHistoryPageProps = {
  searchParams: Promise<{ empno?: SearchParam }>;
};
type EmployeeRow = {
  empno: string;
  firstname: string | null;
  lastname: string | null;
  sepdate: string | null;
};
type HistoryRow = {
  empno: string;
  jobcode: string;
  effdate: string;
  deptcode: string | null;
  salary?: number | string | null;
  jobdesc?: string | null;
  deptname?: string | null;
};

function firstValue(value: SearchParam) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default function EmployeeJobHistoryPage({
  searchParams,
}: EmployeeJobHistoryPageProps) {
  return (
    <Suspense fallback={<ReportLoading />}>
      <EmployeeJobHistoryContent searchParams={searchParams} />
    </Suspense>
  );
}

async function EmployeeJobHistoryContent({
  searchParams,
}: EmployeeJobHistoryPageProps) {
  const access = await getReportsAccess();
  const canView = hasReportAccess(access, "reports.employeeJobHistory");

  if (!canView || access.rightsLoadFailed) {
    return (
      <ReportFrame
        appUser={access.appUser}
        moduleAccess={access.moduleAccess}
        title="Employee Job History"
        runDate={formatReportRunDate()}
        canPrint={false}
      >
        <p className="text-sm text-hope-ink/75" role="status">
          {access.rightsLoadFailed
            ? "Unable to verify report access. Please try again."
            : "You do not have access to this report."}
        </p>
      </ReportFrame>
    );
  }

  const canViewSalary = hasReportAccess(
    access,
    "humanResources.jobHistory.view",
  );
  const params = await searchParams;
  const requestedEmpno = firstValue(params.empno);
  const admin = createAdminClient();
  const { data: employeeData, error: employeesError } = await admin
    .from("employee_active")
    .select("empno, firstname, lastname, sepdate")
    .is("sepdate", null)
    .order("empno");

  if (employeesError) {
    console.error("Unable to load Employee Job History employees.", {
      code: employeesError.code,
    });
    throw new Error("Unable to load Employee Job History employees.");
  }

  const employees = (employeeData ?? []) as EmployeeRow[];
  const selectedEmployee = employees.find(
    (employee) => employee.empno === requestedEmpno,
  );
  let historyRows: HistoryRow[] = [];

  if (selectedEmployee) {
    const historyResult = canViewSalary
      ? await admin
          .from("jobhistory_active")
          .select("empno, jobcode, effdate, deptcode, salary")
          .eq("empno", selectedEmployee.empno)
          .order("effdate", { ascending: false })
          .order("jobcode")
      : await admin
          .from("jobhistory_active")
          .select("empno, jobcode, effdate, deptcode")
          .eq("empno", selectedEmployee.empno)
          .order("effdate", { ascending: false })
          .order("jobcode");
    const { data, error } = historyResult;

    if (error) {
      console.error("Unable to load Employee Job History rows.", {
        code: error.code,
      });
      throw new Error("Unable to load Employee Job History.");
    }

    const sourceRows: HistoryRow[] = (data ?? []).map((row) => ({
      empno: row.empno,
      jobcode: row.jobcode,
      effdate: row.effdate,
      deptcode: row.deptcode,
      ...(canViewSalary && "salary" in row
        ? {
            salary:
              typeof row.salary === "number" || typeof row.salary === "string"
                ? row.salary
                : null,
          }
        : {}),
    }));
    const jobcodes = Array.from(new Set(sourceRows.map(({ jobcode }) => jobcode)));
    const deptcodes = Array.from(
      new Set(
        sourceRows
          .map(({ deptcode }) => deptcode)
          .filter((deptcode): deptcode is string => Boolean(deptcode)),
      ),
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
      console.error("Unable to load Employee Job History descriptions.", {
        code: jobsResult.error?.code ?? departmentsResult.error?.code,
      });
      throw new Error("Unable to load Employee Job History descriptions.");
    }

    const jobNames = new Map(
      (jobsResult.data ?? []).map((job) => [job.jobcode, job.jobdesc]),
    );
    const departmentNames = new Map(
      (departmentsResult.data ?? []).map((department) => [
        department.deptcode,
        department.deptname,
      ]),
    );
    historyRows = sourceRows.map((row) => ({
      ...row,
      jobdesc: jobNames.get(row.jobcode) ?? null,
      deptname: row.deptcode
        ? departmentNames.get(row.deptcode) ?? null
        : null,
      ...(canViewSalary ? { salary: Number(row.salary) } : {}),
    }));
  }

  const employeeName = selectedEmployee
    ? `${selectedEmployee.firstname ?? ""} ${selectedEmployee.lastname ?? ""}`.trim()
    : "";
  const controls = (
    <form
      action="/reports/employee-job-history"
      className="print-hide mb-5 flex flex-wrap items-end gap-4 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]"
      method="get"
    >
      <label className="grid min-w-[240px] flex-1 gap-1.5 text-sm font-medium text-hope-forest">
        Employee
        <select
          className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
          name="empno"
          defaultValue={selectedEmployee?.empno ?? ""}
        >
          <option value="">Select an employee</option>
          {employees.map((employee) => (
            <option key={employee.empno} value={employee.empno}>
              {employee.empno} — {[employee.firstname, employee.lastname]
                .filter(Boolean)
                .join(" ")}
            </option>
          ))}
        </select>
      </label>
      <button
        className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
        type="submit"
      >
        View history
      </button>
    </form>
  );

  return (
    <ReportFrame
      appUser={access.appUser}
      moduleAccess={access.moduleAccess}
      title="Employee Job History"
      runDate={formatReportRunDate()}
      controls={controls}
    >
      {selectedEmployee ? (
        <p className="mb-4 text-sm text-hope-ink/75">
          Employee: {employeeName} ({selectedEmployee.empno})
        </p>
      ) : (
        <p className="text-sm text-hope-ink/75">
          Select an employee to view job history.
        </p>
      )}
      {selectedEmployee ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
              <tr>
                <th className="px-4 py-3" scope="col">Effective date</th>
                <th className="px-4 py-3" scope="col">Job</th>
                <th className="px-4 py-3" scope="col">Department</th>
                {canViewSalary ? (
                  <th className="px-4 py-3" scope="col">Salary</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-hope-border">
              {historyRows.length === 0 ? (
                <tr>
                  <td
                    className="px-4 py-8 text-center"
                    colSpan={canViewSalary ? 4 : 3}
                  >
                    No active job history found.
                  </td>
                </tr>
              ) : (
                historyRows.map((row) => (
                  <tr
                    className="hover:bg-hope-sage/30"
                    key={`${row.empno}-${row.jobcode}-${row.effdate}`}
                  >
                    <td className="px-4 py-3">{row.effdate}</td>
                    <td className="px-4 py-3">
                      {row.jobcode}
                      {row.jobdesc ? ` — ${row.jobdesc}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      {row.deptcode ?? "—"}
                      {row.deptname ? ` — ${row.deptname}` : ""}
                    </td>
                    {canViewSalary ? (
                      <td className="px-4 py-3">
                        {Number(row.salary).toFixed(2)}
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : null}
    </ReportFrame>
  );
}
