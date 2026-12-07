import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { getUserRights } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

type SalesPaymentAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

export async function getSalesPaymentMutationAccess(): Promise<SalesPaymentAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to record a payment." },
    };
  }
  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to record a payment.",
      },
    };
  }
  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: { status: 403, message: "You are not authorized to record a payment." },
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

  try {
    const rights = await getUserRights(appUser.user_id);
    if (!rights.includes("sales.saleDetail.view")) {
      return {
        actor: null,
        error: {
          status: 403,
          message: "View Sale Details access is required to record payments.",
        },
      };
    }
    if (!rights.includes("sales.sale.edit")) {
      return {
        actor: null,
        error: {
          status: 403,
          message: "Edit Sale access is required to record payments.",
        },
      };
    }
  } catch (error) {
    console.error("Unable to verify payment permissions.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify payment permissions. Please try again.",
      },
    };
  }

  return { actor: appUser, error: null };
}
