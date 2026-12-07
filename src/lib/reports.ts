import "server-only";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { getUserRights } from "@/lib/rights";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";
import type { AppUser } from "@/lib/supabase/profile";

export const reportDefinitions = [
  {
    slug: "top-customers",
    title: "Top Customers",
    description: "Customers ranked by sales within a date range.",
    rightCode: "reports.topCustomers",
  },
  {
    slug: "product-master-list",
    title: "Product Master List",
    description: "Active products and their current prices.",
    rightCode: "reports.productMasterList",
  },
  {
    slug: "top-products",
    title: "Top Products",
    description: "Products ranked by sales amount and quantity.",
    rightCode: "reports.topProducts",
  },
  {
    slug: "active-employees",
    title: "Active Employees",
    description: "Employees who have not separated.",
    rightCode: "reports.activeEmployees",
  },
  {
    slug: "all-employees",
    title: "All Employees",
    description: "All active employee records, including separated employees.",
    rightCode: "reports.allEmployees",
  },
  {
    slug: "employee-job-history",
    title: "Employee Job History",
    description: "Active job history for a selected employee.",
    rightCode: "reports.employeeJobHistory",
  },
  {
    slug: "top-sales",
    title: "Top Sales",
    description: "Sales transactions ranked by total amount.",
    rightCode: "reports.topSales",
  },
] as const;

export type ReportsAccess = {
  appUser: AppUser;
  moduleAccess: WorkspaceModuleAccess;
  isAdmin: boolean;
  rights: string[];
  rightsLoadFailed: boolean;
};

export async function getReportsAccess(): Promise<ReportsAccess> {
  await connection();
  const { appUser, isApproved, mustChangePassword } =
    await getCurrentAppUser();

  if (!appUser || !isApproved || appUser.is_blocked) {
    redirect("/login");
  }
  if (mustChangePassword) {
    redirect("/set-password");
  }
  if (!["user", "admin", "superadmin"].includes(appUser.role_code)) {
    redirect("/login");
  }

  const moduleAccess = await getWorkspaceModuleAccess(appUser);
  if (
    appUser.role_code === "user" &&
    (moduleAccess.moduleLookupFailed ||
      !moduleAccess.modules.some(
        ({ moduleCode }) =>
          moduleCode === "reports" &&
          moduleAccess.enabledModuleCodes.includes(moduleCode),
      ))
  ) {
    redirect("/user-dashboard");
  }

  const isAdmin =
    appUser.role_code === "admin" || appUser.role_code === "superadmin";
  if (isAdmin) {
    return {
      appUser,
      moduleAccess,
      isAdmin,
      rights: [],
      rightsLoadFailed: false,
    };
  }

  try {
    return {
      appUser,
      moduleAccess,
      isAdmin,
      rights: await getUserRights(appUser.user_id),
      rightsLoadFailed: false,
    };
  } catch (error) {
    console.error("Unable to verify report access.", error);
    return {
      appUser,
      moduleAccess,
      isAdmin,
      rights: [],
      rightsLoadFailed: true,
    };
  }
}

export function hasReportAccess(
  access: ReportsAccess,
  rightCode: string,
): boolean {
  return (
    access.isAdmin ||
    (!access.rightsLoadFailed && access.rights.includes(rightCode))
  );
}

export function formatReportRunDate() {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date());
}
