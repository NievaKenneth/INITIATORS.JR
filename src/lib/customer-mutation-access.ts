import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

export type CustomerMutationRight =
  | "customer.add"
  | "customer.edit"
  | "customer.delete";

type CustomerMutationAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

async function getActiveCustomerActor(): Promise<CustomerMutationAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to manage customers." },
    };
  }

  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to manage customers.",
      },
    };
  }

  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: { status: 403, message: "You are not authorized to manage customers." },
    };
  }

  return { actor: appUser, error: null };
}

export async function getCustomerAdminAccess(): Promise<CustomerMutationAccess> {
  const access = await getActiveCustomerActor();
  if (!access.actor) {
    return access;
  }
  if (!["admin", "superadmin"].includes(access.actor.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Only Admin or Superadmin can restore customers.",
      },
    };
  }

  return access;
}

export async function getCustomerMutationAccess(
  requiredRight: CustomerMutationRight,
): Promise<CustomerMutationAccess> {
  const access = await getActiveCustomerActor();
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
        message: "Unable to verify Customer access. Please try again.",
      },
    };
  }

  const hasCustomerModule = moduleAccess.modules.some(
    ({ moduleCode }) =>
      (moduleCode === "customer" || moduleCode === "customers") &&
      moduleAccess.enabledModuleCodes.includes(moduleCode),
  );
  if (!hasCustomerModule) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Customer module access is required.",
      },
    };
  }

  let allowed: boolean;
  try {
    allowed = await hasRight(actor.user_id, requiredRight);
  } catch (error) {
    console.error("Unable to verify the user's customer action right.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify customer permissions. Please try again.",
      },
    };
  }

  if (!allowed) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You do not have permission to perform this customer action.",
      },
    };
  }

  return access;
}
