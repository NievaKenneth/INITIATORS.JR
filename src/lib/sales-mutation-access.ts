import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

type SalesMutationAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

export async function getSalesAddAccess(): Promise<SalesMutationAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to add a sale." },
    };
  }

  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to add a sale.",
      },
    };
  }

  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: { status: 403, message: "You are not authorized to add a sale." },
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
        message: "Unable to verify Sales access. Please try again.",
      },
    };
  }

  if (
    !moduleAccess.modules.some(
      ({ moduleCode }) =>
        moduleCode === "sales" &&
        moduleAccess.enabledModuleCodes.includes(moduleCode),
    )
  ) {
    return {
      actor: null,
      error: { status: 403, message: "Sales module access is required." },
    };
  }

  let allowed: boolean;
  try {
    allowed = await hasRight(appUser.user_id, "sales.sale.add");
  } catch (error) {
    console.error("Unable to verify the user's Sales add right.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify Sales permissions. Please try again.",
      },
    };
  }

  if (!allowed) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You do not have permission to add a sale.",
      },
    };
  }

  return { actor: appUser, error: null };
}
