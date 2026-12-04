import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

export type CustomerMutationRight = "customer.add" | "customer.edit";

type CustomerMutationAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

export async function getCustomerMutationAccess(
  requiredRight: CustomerMutationRight,
): Promise<CustomerMutationAccess> {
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

  if (appUser.role_code !== "user") {
    return { actor: appUser, error: null };
  }

  const moduleAccess = await getWorkspaceModuleAccess(appUser);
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
    allowed = await hasRight(appUser.user_id, requiredRight);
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

  return { actor: appUser, error: null };
}
