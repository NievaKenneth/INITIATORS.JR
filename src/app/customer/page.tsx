import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import CustomerFormDialog from "@/features/customer/CustomerFormDialog";
import CustomerStatusAction from "@/features/customer/CustomerStatusAction";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { hasRight } from "@/lib/rights";
import {
  formatSalesDetailAmount,
  formatSignedSalesDetailAmount,
} from "@/lib/sales-detail-money";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

type PayTerm = "COD" | "30D" | "45D";
type StatusFilter = "all" | "active" | "inactive";
type SearchParam = string | string[] | undefined;

type CustomerSearchParams = {
  q?: SearchParam;
  payterm?: SearchParam;
  status?: SearchParam;
};

type CustomerPageProps = {
  searchParams: Promise<CustomerSearchParams>;
};

type CustomerRow = {
  custno: string;
  custname: string | null;
  address: string | null;
  payterm: PayTerm | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type CustomerCounts = {
  active: number;
  inactive: number;
  all: number;
};

type CustomerBalanceRow = {
  custno: string;
  custname: string | null;
  total_sales: number | string;
  total_paid: number | string;
  balance: number | string;
};

function firstValue(value: SearchParam) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isPayTerm(value: string): value is PayTerm {
  return value === "COD" || value === "30D" || value === "45D";
}

function getStatusFilter(value: string): StatusFilter {
  return value === "active" || value === "inactive" ? value : "all";
}

function buildSearchFilter(search: string) {
  const escaped = search
    .replace(/[\r\n]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
  const pattern = `"%${escaped}%"`;

  return ["custno", "custname", "address", "payterm"]
    .map((column) => `${column}.ilike.${pattern}`)
    .join(",");
}

async function getCustomerCount(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  payterm: PayTerm | null,
  isDeleted?: boolean,
) {
  let query = admin
    .from("customer")
    .select("custno", { count: "exact", head: true });

  if (isDeleted !== undefined) {
    query = query.eq("is_deleted", isDeleted);
  }
  if (payterm) {
    query = query.eq("payterm", payterm);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { count, error } = await query;
  if (error) {
    console.error("Unable to count customers.", { code: error.code });
    throw new Error("Unable to count customers.");
  }
  if (count === null) {
    throw new Error("Customer count was not returned.");
  }

  return count;
}

async function getAdminCustomers(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  payterm: PayTerm | null,
  status: StatusFilter,
): Promise<CustomerRow[]> {
  let query = admin
    .from("customer")
    .select("custno, custname, address, payterm, is_deleted, stamp")
    .order("custno");

  if (status === "active") {
    query = query.eq("is_deleted", false);
  } else if (status === "inactive") {
    query = query.eq("is_deleted", true);
  }
  if (payterm) {
    query = query.eq("payterm", payterm);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load customers.", { code: error.code });
    throw new Error("Unable to load customers.");
  }
  if (!data) {
    throw new Error("Customer query returned no result.");
  }

  const stampActorIds = Array.from(
    new Set(
      data.flatMap(({ stamp }) => {
        const match = stamp
          ? /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(stamp)
          : null;
        if (!match) {
          return [];
        }

        const compactId = match[2];
        return [
          compactId.replace(
            /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/i,
            "$1-$2-$3-$4-$5",
          ),
        ];
      }),
    ),
  );

  const stampNames = new Map<string, string>();
  if (stampActorIds.length > 0) {
    const { data: users, error: usersError } = await admin
      .from("app_user")
      .select("user_id, first_name, last_name")
      .in("user_id", stampActorIds);

    if (usersError) {
      console.error("Unable to load customer stamp names.", {
        code: usersError.code,
      });
      throw new Error("Unable to load customer stamp names.");
    }

    for (const user of users ?? []) {
      stampNames.set(
        user.user_id.replace(/-/g, "").toLowerCase(),
        `${user.first_name} ${user.last_name}`.trim(),
      );
    }
  }

  return data.map((row) => {
    if (!row.stamp) {
      return row;
    }

    const match = /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(row.stamp);
    if (!match) {
      return row;
    }

    const displayName = stampNames.get(match[2].toLowerCase());
    if (!displayName) {
      return row;
    }

    return {
      ...row,
      stamp: `${match[1]}${displayName}${row.stamp.slice(match[0].length)}`,
    };
  });
}

async function getActiveCustomers(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  payterm: PayTerm | null,
): Promise<CustomerRow[]> {
  let query = admin
    .from("customer_active")
    .select("custno, custname, address, payterm")
    .order("custno");

  if (payterm) {
    query = query.eq("payterm", payterm);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load active customers.", { code: error.code });
    throw new Error("Unable to load active customers.");
  }
  if (!data) {
    throw new Error("Active customer query returned no result.");
  }

  return data;
}

export default function CustomerPage({ searchParams }: CustomerPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hope-ivory px-4 py-8 text-hope-ink sm:px-6">
          <section className="mx-auto w-full max-w-3xl rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <p className="text-sm text-hope-ink/80">Loading customers...</p>
          </section>
        </main>
      }
    >
      <CustomerPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomerPageContent({ searchParams }: CustomerPageProps) {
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

  const moduleAccess: WorkspaceModuleAccess =
    await getWorkspaceModuleAccess(appUser);
  if (
    appUser.role_code === "user" &&
    (moduleAccess.moduleLookupFailed ||
      !moduleAccess.modules.some(
        ({ moduleCode }) =>
          (moduleCode === "customer" || moduleCode === "customers") &&
          moduleAccess.enabledModuleCodes.includes(moduleCode),
      ))
  ) {
    redirect("/user-dashboard");
  }

  const isAdmin =
    appUser.role_code === "admin" || appUser.role_code === "superadmin";
  let canAdd = isAdmin;
  let canEdit = isAdmin;
  let canDelete = isAdmin;
  let canViewBalances = isAdmin;
  if (!isAdmin) {
    [canAdd, canEdit, canDelete, canViewBalances] = await Promise.all([
      hasRight(appUser.user_id, "customer.add"),
      hasRight(appUser.user_id, "customer.edit"),
      hasRight(appUser.user_id, "customer.delete"),
      hasRight(appUser.user_id, "sales.saleDetail.view"),
    ]);
  }

  const params = await searchParams;
  const search = firstValue(params.q).trim();
  const requestedPayterm = firstValue(params.payterm);
  const payterm = isPayTerm(requestedPayterm) ? requestedPayterm : null;
  const status = isAdmin ? getStatusFilter(firstValue(params.status)) : "active";
  const searchFilter = search ? buildSearchFilter(search) : null;
  const admin = createAdminClient();

  let counts: CustomerCounts | null = null;
  if (isAdmin) {
    const [active, inactive, all] = await Promise.all([
      getCustomerCount(admin, searchFilter, payterm, false),
      getCustomerCount(admin, searchFilter, payterm, true),
      getCustomerCount(admin, searchFilter, payterm),
    ]);
    counts = { active, inactive, all };
  }

  const rows = isAdmin
    ? await getAdminCustomers(admin, searchFilter, payterm, status)
    : await getActiveCustomers(admin, searchFilter, payterm);
  const activeCustomerNumbers = rows
    .filter((row) => row.is_deleted !== true)
    .map(({ custno }) => custno);
  let customerBalances: CustomerBalanceRow[] = [];

  if (canViewBalances && activeCustomerNumbers.length > 0) {
    const balanceResult = await admin
      .from("v_customer_sales_payment_balance")
      .select("custno, custname, total_sales, total_paid, balance")
      .in("custno", activeCustomerNumbers)
      .order("custno");

    if (balanceResult.error) {
      console.error("Unable to load customer balances.", {
        code: balanceResult.error.code,
      });
      throw new Error("Unable to load customer balances.");
    }
    if (!balanceResult.data) {
      throw new Error("Customer balance query returned no result.");
    }

    customerBalances = balanceResult.data as CustomerBalanceRow[];
  }

  return (
    <AppShell
      appUser={appUser}
      moduleAccess={moduleAccess}
      currentPath="/customer"
    >
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
                Workspace
              </p>
              <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
                Customer
              </h1>
              <p className="mt-2 text-sm leading-6 text-hope-ink/80">
                Search and filter customer records.
              </p>
            </div>
            {canAdd ? <CustomerFormDialog mode="add" /> : null}
          </header>

          <section className="mb-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <form
              action="/customer"
              className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
              method="get"
            >
              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Search
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="q"
                  placeholder="Cust no, name, address, or pay terms"
                  type="search"
                  defaultValue={search}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Pay Terms
                <select
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="payterm"
                  defaultValue={payterm ?? "all"}
                >
                  <option value="all">All</option>
                  <option value="COD">COD</option>
                  <option value="30D">30D</option>
                  <option value="45D">45D</option>
                </select>
              </label>

              {isAdmin && counts ? (
                <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                  Status
                  <select
                    className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                    name="status"
                    defaultValue={status}
                  >
                    <option value="all">All ({counts.all})</option>
                    <option value="active">Active ({counts.active})</option>
                    <option value="inactive">
                      Inactive ({counts.inactive})
                    </option>
                  </select>
                </label>
              ) : null}

              <button
                className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                type="submit"
              >
                Apply filters
              </button>
            </form>
          </section>

          <section className="overflow-hidden rounded-[10px] border border-hope-border bg-white shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                  <tr>
                    <th className="px-4 py-3" scope="col">Cust No</th>
                    <th className="px-4 py-3" scope="col">Customer Name</th>
                    <th className="px-4 py-3" scope="col">Address</th>
                    <th className="px-4 py-3" scope="col">Pay Terms</th>
                    {isAdmin ? (
                      <>
                        <th className="px-4 py-3" scope="col">Status</th>
                        <th className="px-4 py-3" scope="col">Stamp</th>
                      </>
                    ) : null}
                    {canEdit || canDelete || isAdmin ? (
                      <th className="px-4 py-3" scope="col">Actions</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hope-border">
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        className="px-4 py-8 text-center text-sm text-hope-ink/75"
                        colSpan={
                          4 +
                          (isAdmin ? 2 : 0) +
                          (canEdit || canDelete || isAdmin ? 1 : 0)
                        }
                      >
                        No customers found.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const inactive = isAdmin && row.is_deleted === true;
                      return (
                        <tr
                          className={
                            inactive
                              ? "bg-hope-ivory text-hope-ink/75"
                              : "hover:bg-hope-sage/30"
                          }
                          key={row.custno}
                        >
                          <td className="px-4 py-3 font-medium text-hope-forest">
                            {row.custno}
                          </td>
                          <td className="px-4 py-3">{row.custname ?? ""}</td>
                          <td className="px-4 py-3">{row.address ?? ""}</td>
                          <td className="px-4 py-3">{row.payterm ?? ""}</td>
                          {isAdmin ? (
                            <>
                              <td className="px-4 py-3">
                                {inactive ? "Inactive" : "Active"}
                              </td>
                              <td className="px-4 py-3">{row.stamp ?? ""}</td>
                            </>
                          ) : null}
                          {canEdit || canDelete || isAdmin ? (
                            <td className="px-4 py-3">
                              {!inactive ? (
                                <div className="flex flex-wrap gap-2">
                                  {canEdit ? (
                                    <CustomerFormDialog
                                      mode="edit"
                                      customer={{
                                        custno: row.custno,
                                        custname: row.custname,
                                        address: row.address,
                                        payterm: row.payterm,
                                      }}
                                    />
                                  ) : null}
                                  {canDelete ? (
                                    <CustomerStatusAction
                                      action="delete"
                                      custno={row.custno}
                                      custname={row.custname}
                                    />
                                  ) : null}
                                </div>
                              ) : isAdmin ? (
                                <CustomerStatusAction
                                  action="restore"
                                  custno={row.custno}
                                  custname={row.custname}
                                />
                              ) : null}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {canViewBalances ? (
            <section className="mt-5 overflow-hidden rounded-[10px] border border-hope-border bg-white shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
              <header className="px-5 pt-5 sm:px-6">
                <h2 className="text-lg font-semibold text-hope-forest">
                  Customer Balances
                </h2>
                <p className="mt-1 text-sm text-hope-ink/75">
                  Totals for active sales of the customers shown above.
                </p>
              </header>
              <div className="overflow-x-auto p-5 sm:p-6">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                    <tr>
                      <th className="px-4 py-3" scope="col">Cust No</th>
                      <th className="px-4 py-3" scope="col">Customer Name</th>
                      <th className="px-4 py-3" scope="col">Total Sales</th>
                      <th className="px-4 py-3" scope="col">Total Paid</th>
                      <th className="px-4 py-3" scope="col">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hope-border">
                    {customerBalances.length === 0 ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-sm text-hope-ink/75"
                          colSpan={5}
                        >
                          No active customer balances for this filter.
                        </td>
                      </tr>
                    ) : (
                      customerBalances.map((customer) => (
                        <tr
                          className="hover:bg-hope-sage/30"
                          key={customer.custno}
                        >
                          <td className="px-4 py-3 font-medium text-hope-forest">
                            {customer.custno}
                          </td>
                          <td className="px-4 py-3">
                            {customer.custname ?? ""}
                          </td>
                          <td className="px-4 py-3">
                            {formatSalesDetailAmount(
                              String(customer.total_sales),
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {formatSalesDetailAmount(
                              String(customer.total_paid),
                            )}
                          </td>
                          <td
                            className={`px-4 py-3 ${
                              String(customer.balance).startsWith("-")
                                ? "font-semibold text-red-700"
                                : ""
                            }`}
                          >
                            {formatSignedSalesDetailAmount(
                              String(customer.balance),
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </section>
      </main>
    </AppShell>
  );
}
