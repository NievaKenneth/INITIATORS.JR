import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

export type JobMutationRight =
  | "humanResources.job.add"
  | "humanResources.job.edit"
  | "humanResources.job.delete";

type JobMutationAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

async function getActiveJobActor(): Promise<JobMutationAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to manage jobs." },
    };
  }

  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to manage jobs.",
      },
    };
  }

  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: { status: 403, message: "You are not authorized to manage jobs." },
    };
  }

  return { actor: appUser, error: null };
}

export async function getJobAdminAccess(): Promise<JobMutationAccess> {
  const access = await getActiveJobActor();
  if (!access.actor) {
    return access;
  }
  if (!["admin", "superadmin"].includes(access.actor.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Only Admin or Superadmin can restore jobs.",
      },
    };
  }

  return access;
}

export async function getJobMutationAccess(
  requiredRight: JobMutationRight,
): Promise<JobMutationAccess> {
  const access = await getActiveJobActor();
  if (!access.actor) {
    return access;
  }
  const { actor } = access;

  if (actor.role_code !== "user") {
    return access;
  }

  const moduleAccess = await getWorkspaceModuleAccess(actor);
  if (moduleAccess.moduleLookupFailed) {
    return {
      actor: null,
      error: {
        status: 503,
        message: "Unable to verify Human Resources access. Please try again.",
      },
    };
  }

  if (
    !moduleAccess.modules.some(
      ({ moduleCode }) =>
        moduleCode === "hr" &&
        moduleAccess.enabledModuleCodes.includes(moduleCode),
    )
  ) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Human Resources module access is required.",
      },
    };
  }

  let allowed: boolean;
  try {
    allowed = await hasRight(actor.user_id, requiredRight);
  } catch (error) {
    console.error("Unable to verify the user's job action right.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify job permissions. Please try again.",
      },
    };
  }

  if (!allowed) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You do not have permission to perform this job action.",
      },
    };
  }

  return access;
}
