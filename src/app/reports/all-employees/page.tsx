import { Suspense } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import ReportFrame from "@/features/reports/ReportFrame";
import ReportLoading from "@/features/reports/ReportLoading";
import {
  formatReportRunDate,
  getReportsAccess,
  hasReportAccess,
} from "@/lib/reports";

type EmployeeRow = {
  empno: string;
  firstname: string | null;
  lastname: string | null;
  gender: string | null;
  hiredate: string | null;
  sepdate: string | null;
};

export default function AllEmployeesPage() {
  return (
    <Suspense fallback={<ReportLoading />}>
      <AllEmployeesContent />
    </Suspense>
  );
}

async function AllEmployeesContent() {
  const access = await getReportsAccess();
  const canView = hasReportAccess(access, "reports.allEmployees");

  if (!canView || access.rightsLoadFailed) {
    return (
      <ReportFrame
        appUser={access.appUser}
        moduleAccess={access.moduleAccess}
        title="All Employees"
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

  const { data, error } = await createAdminClient()
    .from("employee_active")
    .select("empno, firstname, lastname, gender, hiredate, sepdate")
    .order("empno");

  if (error) {
    console.error("Unable to load All Employees.", { code: error.code });
    throw new Error("Unable to load All Employees.");
  }

  const employees = (data ?? []) as EmployeeRow[];

  return (
    <ReportFrame
      appUser={access.appUser}
      moduleAccess={access.moduleAccess}
      title="All Employees"
      runDate={formatReportRunDate()}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
            <tr>
              <th className="px-4 py-3" scope="col">Employee no.</th>
              <th className="px-4 py-3" scope="col">Name</th>
              <th className="px-4 py-3" scope="col">Gender</th>
              <th className="px-4 py-3" scope="col">Hire date</th>
              <th className="px-4 py-3" scope="col">Separation date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hope-border">
            {employees.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center" colSpan={5}>
                  No employees found.
                </td>
              </tr>
            ) : (
              employees.map((employee) => (
                <tr className="hover:bg-hope-sage/30" key={employee.empno}>
                  <td className="px-4 py-3 font-medium text-hope-forest">
                    {employee.empno}
                  </td>
                  <td className="px-4 py-3">
                    {[employee.firstname, employee.lastname]
                      .filter(Boolean)
                      .join(" ") || "—"}
                  </td>
                  <td className="px-4 py-3">
                    {employee.gender === "M"
                      ? "Male"
                      : employee.gender === "F"
                        ? "Female"
                        : "—"}
                  </td>
                  <td className="px-4 py-3">{employee.hiredate ?? "—"}</td>
                  <td className="px-4 py-3">{employee.sepdate ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </ReportFrame>
  );
}
