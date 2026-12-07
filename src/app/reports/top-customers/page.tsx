import { Suspense } from "react";
import ReportFrame from "@/features/reports/ReportFrame";
import ReportLoading from "@/features/reports/ReportLoading";
import TopReportFilters from "@/features/reports/TopReportFilters";
import {
  formatReportRunDate,
  getReportsAccess,
  hasReportAccess,
} from "@/lib/reports";
import {
  parseTopReportInput,
  type TopReportSearchParams,
} from "@/lib/reports/top-report-input";
import { createAdminClient } from "@/lib/supabase/admin";

type PageProps = {
  searchParams: Promise<TopReportSearchParams>;
};

type TopCustomerRow = {
  custno: string;
  custname: string;
  total_sales: number | string;
};

export default function TopCustomersPage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={<ReportLoading />}>
      <TopCustomersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TopCustomersContent({ searchParams }: PageProps) {
  const access = await getReportsAccess();
  const canView = hasReportAccess(access, "reports.topCustomers");

  if (!canView || access.rightsLoadFailed) {
    return (
      <ReportFrame
        appUser={access.appUser}
        moduleAccess={access.moduleAccess}
        title="Top Customers"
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

  const filters = parseTopReportInput(await searchParams);
  let rows: TopCustomerRow[] = [];

  if (filters.errors.length === 0) {
    const { data, error } = await createAdminClient().rpc(
      "fn_report_top_customers",
      {
        p_from_date: filters.fromDate,
        p_to_date: filters.toDate,
        p_top_n: filters.topN,
      },
    );

    if (error) {
      console.error("Unable to load Top Customers report.", {
        code: error.code,
      });
      throw new Error("Unable to load Top Customers report.");
    }

    rows = (data ?? []) as TopCustomerRow[];
  }

  const controls = (
    <TopReportFilters action="/reports/top-customers" filters={filters} />
  );

  return (
    <ReportFrame
      appUser={access.appUser}
      moduleAccess={access.moduleAccess}
      title="Top Customers"
      runDate={formatReportRunDate()}
      controls={controls}
    >
      {filters.errors.length > 0 ? (
        <ul className="mb-4 list-disc pl-5 text-sm text-red-700" role="alert">
          {filters.errors.map((error) => <li key={error}>{error}</li>)}
        </ul>
      ) : rows.length === 0 ? (
        <p className="text-sm text-hope-ink/75" role="status">
          No sales for this period.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
              <tr>
                <th className="px-4 py-3" scope="col">Rank</th>
                <th className="px-4 py-3" scope="col">Customer no</th>
                <th className="px-4 py-3" scope="col">Customer name</th>
                <th className="px-4 py-3" scope="col">Total sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hope-border">
              {rows.map((row, index) => (
                <tr className="hover:bg-hope-sage/30" key={row.custno}>
                  <td className="px-4 py-3">{index + 1}</td>
                  <td className="px-4 py-3 font-medium text-hope-forest">
                    {row.custno}
                  </td>
                  <td className="px-4 py-3">{row.custname}</td>
                  <td className="px-4 py-3">
                    {Number(row.total_sales).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ReportFrame>
  );
}
