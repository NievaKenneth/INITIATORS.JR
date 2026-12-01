import Link from "next/link";
import type { AppUser } from "@/lib/supabase/profile";
import {
  getWorkspaceModuleHref,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

export default function WorkspaceDashboard({
  appUser,
  moduleAccess,
}: {
  appUser: Pick<AppUser, "first_name" | "role_code">;
  moduleAccess: WorkspaceModuleAccess;
}) {
  const isUser = appUser.role_code === "user";
  const modules = isUser
    ? moduleAccess.modules.filter((module) =>
        moduleAccess.enabledModuleCodes.includes(module.moduleCode),
      )
    : moduleAccess.modules;

  return (
    <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
      <section className="mx-auto w-full max-w-6xl">
        <header className="mb-6">
          <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
            Workspace
          </p>
          <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
            Welcome back, {appUser.first_name}
          </h1>
          <p className="mt-2 text-sm leading-6 text-hope-ink/80">
            Choose a module to continue your work.
          </p>
        </header>
        {isUser && moduleAccess.moduleLookupFailed ? (
          <p
            className="rounded-[10px] border border-hope-border bg-white p-5 text-sm leading-6 text-hope-ink/80 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]"
            role="status"
          >
            Your modules could not be loaded right now. Please try again later
            or contact an administrator.
          </p>
        ) : isUser && modules.length === 0 ? (
          <p
            className="rounded-[10px] border border-hope-border bg-hope-sage p-5 text-sm leading-6 text-hope-forest"
            role="status"
          >
            No modules assigned yet. Contact an administrator.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {modules.map((module) => (
              <Link
                className="group flex min-h-[174px] flex-col items-start rounded-[10px] border border-hope-border bg-white p-5 text-left text-hope-ink no-underline shadow-[0_2px_10px_rgb(20_45_39_/_5%)] transition-[border-color,transform] hover:-translate-y-0.5 hover:border-hope-green-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                href={getWorkspaceModuleHref(module.moduleCode)}
                key={module.moduleCode}
              >
                <span
                  className="mb-4 grid size-10 place-items-center rounded-[6px] bg-hope-sage text-xs font-bold text-hope-forest"
                  aria-hidden="true"
                >
                  {module.glyph}
                </span>
                <strong className="text-[15px] font-semibold text-hope-forest">
                  {module.moduleName}
                </strong>
                <span className="mt-1.5 text-xs leading-[1.45] text-hope-ink/75">
                  {module.summary}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
