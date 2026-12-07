import type { ReactNode } from "react";
import AppShell from "@/features/app-shell/AppShell";
import PrintButton from "@/features/reports/PrintButton";
import type { AppUser } from "@/lib/supabase/profile";
import type { WorkspaceModuleAccess } from "@/lib/workspace";

export default function ReportFrame({
  appUser,
  moduleAccess,
  title,
  runDate,
  controls,
  canPrint = true,
  children,
}: {
  appUser: AppUser;
  moduleAccess: WorkspaceModuleAccess;
  title: string;
  runDate: string;
  controls?: ReactNode;
  canPrint?: boolean;
  children: ReactNode;
}) {
  return (
    <AppShell
      appUser={appUser}
      moduleAccess={moduleAccess}
      currentPath="/reports"
    >
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          {controls}
          <article className="report-print rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-6">
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
                  Reports
                </p>
                <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
                  {title}
                </h1>
                <p className="mt-2 text-sm text-hope-ink/75">
                  Run date: {runDate}
                </p>
              </div>
              {canPrint ? (
                <div className="print-hide">
                  <PrintButton />
                </div>
              ) : null}
            </header>
            {children}
          </article>
        </section>
      </main>
    </AppShell>
  );
}
