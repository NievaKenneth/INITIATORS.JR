import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

export type SalesDetailMutationRight =
  | "sales.saleDetail.add"
  | "sales.saleDetail.edit"
  | "sales.saleDetail.delete";

type SalesDetailAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

export async function getSalesDetailMutationAccess(
  requiredRight: SalesDetailMutationRight,
): Promise<SalesDetailAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to manage sale details." },
    };
  }

  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to manage sale details.",
      },
    };
  }

  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You are not authorized to manage sale details.",
      },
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
    const canView = await hasRight(
      appUser.user_id,
      "sales.saleDetail.view",
    );
    if (!canView) {
      return {
        actor: null,
        error: {
          status: 403,
          message: "View Sale Details access is required.",
        },
      };
    }

    if (!(await hasRight(appUser.user_id, requiredRight))) {
      return {
        actor: null,
        error: {
          status: 403,
          message: "You do not have permission to perform this sale detail action.",
        },
      };
    }
  } catch (error) {
    console.error("Unable to verify the user's sale detail action right.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify sale detail permissions. Please try again.",
      },
    };
  }

  return { actor: appUser, error: null };
}
