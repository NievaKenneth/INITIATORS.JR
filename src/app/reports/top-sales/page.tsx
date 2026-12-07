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

type TopSaleRow = {
  transno: string;
  salesdate: string;
  custname: string;
  employee_name: string;
  sales_total: number | string;
};

export default function TopSalesPage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={<ReportLoading />}>
      <TopSalesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TopSalesContent({ searchParams }: PageProps) {
  const access = await getReportsAccess();
  const canView = hasReportAccess(access, "reports.topSales");

  if (!canView || access.rightsLoadFailed) {
    return (
      <ReportFrame
        appUser={access.appUser}
        moduleAccess={access.moduleAccess}
        title="Top Sales"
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
  let rows: TopSaleRow[] = [];

  if (filters.errors.length === 0) {
    const { data, error } = await createAdminClient().rpc(
      "fn_report_top_sales",
      {
        p_from_date: filters.fromDate,
        p_to_date: filters.toDate,
        p_top_n: filters.topN,
      },
    );

    if (error) {
      console.error("Unable to load Top Sales report.", {
        code: error.code,
      });
      throw new Error("Unable to load Top Sales report.");
    }

    rows = (data ?? []) as TopSaleRow[];
  }

  const controls = (
    <TopReportFilters action="/reports/top-sales" filters={filters} />
  );

  return (
    <ReportFrame
      appUser={access.appUser}
      moduleAccess={access.moduleAccess}
      title="Top Sales"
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
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
              <tr>
                <th className="px-4 py-3" scope="col">Rank</th>
                <th className="px-4 py-3" scope="col">Transaction no</th>
                <th className="px-4 py-3" scope="col">Date</th>
                <th className="px-4 py-3" scope="col">Customer</th>
                <th className="px-4 py-3" scope="col">Salesperson</th>
                <th className="px-4 py-3" scope="col">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hope-border">
              {rows.map((row, index) => (
                <tr className="hover:bg-hope-sage/30" key={row.transno}>
                  <td className="px-4 py-3">{index + 1}</td>
                  <td className="px-4 py-3 font-medium text-hope-forest">
                    {row.transno}
                  </td>
                  <td className="px-4 py-3">{row.salesdate}</td>
                  <td className="px-4 py-3">{row.custname}</td>
                  <td className="px-4 py-3">{row.employee_name}</td>
                  <td className="px-4 py-3">
                    {Number(row.sales_total).toFixed(2)}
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
