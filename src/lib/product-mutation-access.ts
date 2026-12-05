import "server-only";

import { getWorkspaceModuleAccess } from "@/lib/workspace";
import { hasRight } from "@/lib/rights";
import { getCurrentAppUser, type AppUser } from "@/lib/supabase/profile";

export type ProductMutationRight =
  | "product.add"
  | "product.edit"
  | "product.delete"
  | "product.price.add"
  | "product.price.edit"
  | "product.price.delete";

type ProductMutationAccess =
  | { actor: AppUser; error: null }
  | { actor: null; error: { status: number; message: string } };

async function getActiveProductActor(): Promise<ProductMutationAccess> {
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser) {
    return {
      actor: null,
      error: { status: 401, message: "Sign in to manage products." },
    };
  }

  if (!isApproved || appUser.is_blocked || mustChangePassword) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "An active account is required to manage products.",
      },
    };
  }

  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    return {
      actor: null,
      error: { status: 403, message: "You are not authorized to manage products." },
    };
  }

  return { actor: appUser, error: null };
}

export async function getProductAdminAccess(): Promise<ProductMutationAccess> {
  const access = await getActiveProductActor();
  if (!access.actor) {
    return access;
  }
  if (!["admin", "superadmin"].includes(access.actor.role_code)) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Only Admin or Superadmin can restore products.",
      },
    };
  }

  return access;
}

export async function getProductModuleAccess(): Promise<ProductMutationAccess> {
  const access = await getActiveProductActor();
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
        message: "Unable to verify Product access. Please try again.",
      },
    };
  }

  if (
    !moduleAccess.modules.some(
      ({ moduleCode }) =>
        moduleCode === "products" &&
        moduleAccess.enabledModuleCodes.includes(moduleCode),
    )
  ) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "Product module access is required.",
      },
    };
  }

  return access;
}

export async function getProductMutationAccess(
  requiredRight: ProductMutationRight,
): Promise<ProductMutationAccess> {
  const access = await getProductModuleAccess();
  if (!access.actor) {
    return access;
  }
  const { actor } = access;

  if (actor.role_code !== "user") {
    return access;
  }

  let allowed: boolean;
  try {
    allowed = await hasRight(actor.user_id, requiredRight);
  } catch (error) {
    console.error("Unable to verify the user's product action right.", error);
    return {
      actor: null,
      error: {
        status: 500,
        message: "Unable to verify product permissions. Please try again.",
      },
    };
  }

  if (!allowed) {
    return {
      actor: null,
      error: {
        status: 403,
        message: "You do not have permission to perform this product action.",
      },
    };
  }

  return access;
}
