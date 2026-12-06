import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

export type DepartmentMutationRight =
  | "humanResources.department.add"
  | "humanResources.department.edit"
  | "humanResources.department.delete";

type DepartmentMutationAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

async function getActiveDepartmentActor(): Promise<DepartmentMutationAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to manage departments." },
    };
  }

  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to manage departments.",
      },
    };
  }

  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You are not authorized to manage departments.",
      },
    };
  }

  return { actor: appUser, error: null };
}

export async function getDepartmentAdminAccess(): Promise<DepartmentMutationAccess> {
  const access = await getActiveDepartmentActor();
  if (!access.actor) {
    return access;
  }
  if (!["admin", "superadmin"].includes(access.actor.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Only Admin or Superadmin can restore departments.",
      },
    };
  }

  return access;
}

export async function getDepartmentMutationAccess(
  requiredRight: DepartmentMutationRight,
): Promise<DepartmentMutationAccess> {
  const access = await getActiveDepartmentActor();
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
    console.error("Unable to verify the user's department action right.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify department permissions. Please try again.",
      },
    };
  }

  if (!allowed) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You do not have permission to perform this department action.",
      },
    };
  }

  return access;
}
