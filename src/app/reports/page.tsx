import { Suspense } from "react";
import Link from "next/link";
import AppShell from "@/features/app-shell/AppShell";
import ReportLoading from "@/features/reports/ReportLoading";
import {
  getReportsAccess,
  hasReportAccess,
  reportDefinitions,
} from "@/lib/reports";

export default function ReportsPage() {
  return (
    <Suspense fallback={<ReportLoading />}>
      <ReportsPageContent />
    </Suspense>
  );
}

async function ReportsPageContent() {
  const access = await getReportsAccess();
  const reports = reportDefinitions.filter(({ rightCode }) =>
    hasReportAccess(access, rightCode),
  );

  return (
    <AppShell
      appUser={access.appUser}
      moduleAccess={access.moduleAccess}
      currentPath="/reports"
    >
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          <header className="mb-6">
            <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
              Workspace
            </p>
            <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
              Reports
            </h1>
            <p className="mt-2 text-sm leading-6 text-hope-ink/80">
              Choose a report to view.
            </p>
          </header>
          {access.rightsLoadFailed ? (
            <p
              className="rounded-[10px] border border-hope-border bg-white p-5 text-sm text-hope-ink/80"
              role="alert"
            >
              Unable to verify report access. Please try again.
            </p>
          ) : reports.length === 0 ? (
            <p className="rounded-[10px] border border-hope-border bg-white p-5 text-sm text-hope-ink/80">
              You do not have access to any reports.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {reports.map((report) => (
                <Link
                  className="group flex min-h-[150px] flex-col items-start rounded-[10px] border border-hope-border bg-white p-5 text-left text-hope-ink no-underline shadow-[0_2px_10px_rgb(20_45_39_/_5%)] transition-[border-color,transform] hover:-translate-y-0.5 hover:border-hope-green-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  href={`/reports/${report.slug}`}
                  key={report.slug}
                >
                  <strong className="text-[15px] font-semibold text-hope-forest">
                    {report.title}
                  </strong>
                  <span className="mt-2 text-sm leading-6 text-hope-ink/75">
                    {report.description}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
}
