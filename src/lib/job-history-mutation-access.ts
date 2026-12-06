import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

export type JobHistoryMutationRight =
  | "humanResources.jobHistory.view"
  | "humanResources.jobHistory.add"
  | "humanResources.jobHistory.edit"
  | "humanResources.jobHistory.delete";

type JobHistoryAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

async function getActiveJobHistoryActor(): Promise<JobHistoryAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to manage job history." },
    };
  }

  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to manage job history.",
      },
    };
  }

  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You are not authorized to manage job history.",
      },
    };
  }

  return { actor: appUser, error: null };
}

export async function getJobHistoryAdminAccess(): Promise<JobHistoryAccess> {
  const access = await getActiveJobHistoryActor();
  if (!access.actor) {
    return access;
  }
  if (!["admin", "superadmin"].includes(access.actor.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Only Admin or Superadmin can restore job history.",
      },
    };
  }

  return access;
}

export async function getJobHistoryMutationAccess(
  requiredRight: JobHistoryMutationRight,
): Promise<JobHistoryAccess> {
  const access = await getActiveJobHistoryActor();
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

  let canView: boolean;
  let allowed: boolean;
  try {
    canView =
      requiredRight === "humanResources.jobHistory.view" ||
      (await hasRight(
        actor.user_id,
        "humanResources.jobHistory.view",
      ));
    if (!canView) {
      return {
        actor: null,
        error: {
          status: 403,
          message: "View Job History access is required.",
        },
      };
    }

    allowed = await hasRight(actor.user_id, requiredRight);
  } catch (error) {
    console.error("Unable to verify the user's job history action right.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify job history permissions. Please try again.",
      },
    };
  }

  if (!allowed) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You do not have permission to perform this job history action.",
      },
    };
  }

  return access;
}
