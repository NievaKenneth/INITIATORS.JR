import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import NewSaleForm from "@/features/sales/NewSaleForm";
import SalesStatusAction from "@/features/sales/SalesStatusAction";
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

type SearchParam = string | string[] | undefined;
type StatusFilter = "all" | "active" | "inactive";

type SalesSearchParams = {
  q?: SearchParam;
  from?: SearchParam;
  to?: SearchParam;
  status?: SearchParam;
};

type SalesPageProps = {
  searchParams: Promise<SalesSearchParams>;
};

type SaleRecord = {
  transno: string;
  salesdate: string | null;
  custno: string | null;
  empno: string | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type CustomerRecord = {
  custno: string;
  custname: string | null;
};

type EmployeeRecord = {
  empno: string;
  firstname: string | null;
  lastname: string | null;
};

type SaleBalanceRecord = {
  transno: string;
  sales_total: number | string;
  balance: number | string;
};

type SalesCounts = {
  active: number;
  inactive: number;
  all: number;
};

function firstValue(value: SearchParam) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function getStatusFilter(value: string): StatusFilter {
  return value === "active" || value === "inactive" ? value : "all";
}

function buildDisplayName(firstname: string | null, lastname: string | null) {
  return [firstname, lastname].filter(Boolean).join(" ");
}

function buildSearchFilter(
  search: string,
  customers: CustomerRecord[],
  employees: EmployeeRecord[],
) {
  const escaped = search
    .replace(/[\r\n]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
  const pattern = `"%${escaped}%"`;
  const matchingCustomerNumbers = customers
    .filter((customer) =>
      (customer.custname ?? "").toLocaleLowerCase().includes(search),
    )
    .map(({ custno }) => `"${custno.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
  const matchingEmployeeNumbers = employees
    .filter((employee) =>
      buildDisplayName(employee.firstname, employee.lastname)
        .toLocaleLowerCase()
        .includes(search),
    )
    .map(({ empno }) => `"${empno.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
  const filters = [`transno.ilike.${pattern}`];

  if (matchingCustomerNumbers.length > 0) {
    filters.push(`custno.in.(${matchingCustomerNumbers.join(",")})`);
  }
  if (matchingEmployeeNumbers.length > 0) {
    filters.push(`empno.in.(${matchingEmployeeNumbers.join(",")})`);
  }

  return filters.join(",");
}

function buildStatusHref(
  status: StatusFilter,
  search: string,
  from: string,
  to: string,
) {
  const params = new URLSearchParams();
  params.set("status", status);
  if (search) {
    params.set("q", search);
  }
  if (from) {
    params.set("from", from);
  }
  if (to) {
    params.set("to", to);
  }
  return `/sales?${params.toString()}`;
}

async function getSalesCount(
  admin: ReturnType<typeof createAdminClient>,
  status: StatusFilter,
  searchFilter: string | null,
  from: string,
  to: string,
) {
  let query = admin
    .from("sales")
    .select("transno", { count: "exact", head: true });

  if (status === "active") {
    query = query.eq("is_deleted", false);
  } else if (status === "inactive") {
    query = query.eq("is_deleted", true);
  }
  if (from) {
    query = query.gte("salesdate", from);
  }
  if (to) {
    query = query.lte("salesdate", to);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { count, error } = await query;
  if (error) {
    console.error("Unable to count sales.", { code: error.code });
    throw new Error("Unable to count sales.");
  }
  if (count === null) {
    throw new Error("Sales count was not returned.");
  }

  return count;
}

async function addStampNames(
  admin: ReturnType<typeof createAdminClient>,
  rows: SaleRecord[],
): Promise<SaleRecord[]> {
  const stampActorIds = Array.from(
    new Set(
      rows.flatMap(({ stamp }) => {
        const match = stamp
          ? /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(stamp)
          : null;
        if (!match) {
          return [];
        }

        return [
          match[2].replace(
            /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/i,
            "$1-$2-$3-$4-$5",
          ),
        ];
      }),
    ),
  );
  const stampNames = new Map<string, string>();

  if (stampActorIds.length > 0) {
    const { data: users, error } = await admin
      .from("app_user")
      .select("user_id, first_name, last_name")
      .in("user_id", stampActorIds);

    if (error) {
      console.error("Unable to load sales stamp names.", { code: error.code });
      throw new Error("Unable to load sales stamp names.");
    }

    for (const user of users ?? []) {
      stampNames.set(
        user.user_id.replace(/-/g, "").toLowerCase(),
        `${user.first_name} ${user.last_name}`.trim(),
      );
    }
  }

  return rows.map((row) => {
    if (!row.stamp) {
      return row;
    }

    const match = /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(row.stamp);
    if (!match) {
      return row;
    }

    const displayName = stampNames.get(match[2].toLowerCase());
    return displayName
      ? {
          ...row,
          stamp: `${match[1]}${displayName}${row.stamp.slice(match[0].length)}`,
        }
      : row;
  });
}

export default function SalesPage({ searchParams }: SalesPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hope-ivory px-4 py-8 text-hope-ink sm:px-6">
          <section className="mx-auto w-full max-w-3xl rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <p className="text-sm text-hope-ink/80">Loading sales...</p>
          </section>
        </main>
      }
    >
      <SalesPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SalesPageContent({ searchParams }: SalesPageProps) {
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
          moduleCode === "sales" &&
          moduleAccess.enabledModuleCodes.includes(moduleCode),
      ))
  ) {
    redirect("/user-dashboard");
  }

  const isAdmin =
    appUser.role_code === "admin" || appUser.role_code === "superadmin";
  let canAdd = isAdmin;
  let canViewBalances = isAdmin;
  let canDelete = isAdmin;
  if (!isAdmin) {
    [canAdd, canViewBalances, canDelete] = await Promise.all([
      hasRight(appUser.user_id, "sales.sale.add"),
      hasRight(appUser.user_id, "sales.saleDetail.view"),
      hasRight(appUser.user_id, "sales.sale.delete"),
    ]);
  }
  const params = await searchParams;
  const search = firstValue(params.q).trim().toLocaleLowerCase();
  const from = firstValue(params.from);
  const to = firstValue(params.to);
  const status = isAdmin
    ? getStatusFilter(firstValue(params.status))
    : "active";
  const admin = createAdminClient();

  const [{ data: customers, error: customerError }, { data: employees, error: employeeError }] =
    await Promise.all([
      admin.from("customer").select("custno, custname"),
      admin.from("employee").select("empno, firstname, lastname"),
    ]);

  if (customerError) {
    console.error("Unable to load sales customer names.", {
      code: customerError.code,
    });
    throw new Error("Unable to load sales customer names.");
  }
  if (employeeError) {
    console.error("Unable to load sales salesperson names.", {
      code: employeeError.code,
    });
    throw new Error("Unable to load sales salesperson names.");
  }

  const customerRecords = (customers ?? []) as CustomerRecord[];
  const employeeRecords = (employees ?? []) as EmployeeRecord[];
  const searchFilter = search
    ? buildSearchFilter(search, customerRecords, employeeRecords)
    : null;
  let saleRecords: SaleRecord[];

  if (isAdmin) {
    let query = admin
      .from("sales")
      .select("transno, salesdate, custno, empno, is_deleted, stamp");

    if (status === "active") {
      query = query.eq("is_deleted", false);
    } else if (status === "inactive") {
      query = query.eq("is_deleted", true);
    }
    if (from) {
      query = query.gte("salesdate", from);
    }
    if (to) {
      query = query.lte("salesdate", to);
    }
    if (searchFilter) {
      query = query.or(searchFilter);
    }

    const { data, error } = await query
      .order("salesdate", { ascending: false })
      .order("transno", { ascending: false });
    if (error) {
      console.error("Unable to load sales.", { code: error.code });
      throw new Error("Unable to load sales.");
    }
    if (!data) {
      throw new Error("Sales query returned no result.");
    }
    saleRecords = await addStampNames(admin, data as SaleRecord[]);
  } else {
    let query = admin
      .from("sales_active")
      .select("transno, salesdate, custno, empno");

    if (from) {
      query = query.gte("salesdate", from);
    }
    if (to) {
      query = query.lte("salesdate", to);
    }
    if (searchFilter) {
      query = query.or(searchFilter);
    }

    const { data, error } = await query
      .order("salesdate", { ascending: false })
      .order("transno", { ascending: false });
    if (error) {
      console.error("Unable to load active sales.", { code: error.code });
      throw new Error("Unable to load active sales.");
    }
    if (!data) {
      throw new Error("Active sales query returned no result.");
    }
    saleRecords = data as SaleRecord[];
  }

  let counts: SalesCounts | null = null;
  if (isAdmin) {
    const [active, inactive, all] = await Promise.all([
      getSalesCount(admin, "active", searchFilter, from, to),
      getSalesCount(admin, "inactive", searchFilter, from, to),
      getSalesCount(admin, "all", searchFilter, from, to),
    ]);
    counts = { active, inactive, all };
  }

  const balanceByTransno = new Map<string, SaleBalanceRecord>();
  const activeTransnos = saleRecords
    .filter((sale) => sale.is_deleted !== true)
    .map(({ transno }) => transno);
  if (canViewBalances && activeTransnos.length > 0) {
    const balanceResult = await admin
      .from("v_sales_payment_balance")
      .select("transno, sales_total, balance")
      .in("transno", activeTransnos);

    if (balanceResult.error) {
      console.error("Unable to load sales balances.", {
        code: balanceResult.error.code,
      });
      throw new Error("Unable to load sales balances.");
    }

    for (const balance of (balanceResult.data ?? []) as SaleBalanceRecord[]) {
      balanceByTransno.set(balance.transno, balance);
    }
  }

  const customerNames = new Map(
    customerRecords.map((customer) => [
      customer.custno,
      customer.custname ?? "",
    ]),
  );
  const employeeNames = new Map(
    employeeRecords.map((employee) => [
      employee.empno,
      buildDisplayName(employee.firstname, employee.lastname),
    ]),
  );
  const rows = saleRecords;

  let customersForForm: CustomerRecord[] = [];
  let employeesForForm: EmployeeRecord[] = [];
  if (canAdd) {
    const [
      { data: activeCustomers, error: activeCustomerError },
      { data: activeEmployees, error: activeEmployeeError },
    ] = await Promise.all([
      admin
        .from("customer_active")
        .select("custno, custname")
        .order("custno"),
      admin
        .from("employee_active")
        .select("empno, firstname, lastname, sepdate")
        .is("sepdate", null)
        .order("empno"),
    ]);

    if (activeCustomerError) {
      console.error("Unable to load active customers for a sale.", {
        code: activeCustomerError.code,
      });
      throw new Error("Unable to load active customers for a sale.");
    }
    if (activeEmployeeError) {
      console.error("Unable to load active salespeople.", {
        code: activeEmployeeError.code,
      });
      throw new Error("Unable to load active salespeople.");
    }

    customersForForm = activeCustomers ?? [];
    employeesForForm = activeEmployees ?? [];
  }

  return (
    <AppShell
      appUser={appUser}
      moduleAccess={moduleAccess}
      currentPath="/sales"
    >
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
                Workspace
              </p>
              <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
                Sales
              </h1>
              <p className="mt-2 text-sm leading-6 text-hope-ink/80">
                Search and filter sales records.
              </p>
            </div>
            {canAdd ? (
              <NewSaleForm
                customers={customersForForm}
                employees={employeesForForm}
                today={new Date().toISOString().slice(0, 10)}
              />
            ) : null}
          </header>

          <section className="mb-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <form
              action="/sales"
              className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
              method="get"
            >
              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Search
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="q"
                  placeholder="Transaction no, customer, or salesperson"
                  type="search"
                  defaultValue={firstValue(params.q)}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                From
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="from"
                  type="date"
                  defaultValue={from}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                To
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="to"
                  type="date"
                  defaultValue={to}
                />
              </label>

              {isAdmin ? (
                <input name="status" type="hidden" value={status} />
              ) : null}

              <button
                className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                type="submit"
              >
                Apply filters
              </button>
            </form>
          </section>

          {isAdmin && counts ? (
            <nav
              className="mb-4 flex flex-wrap gap-2"
              aria-label="Sales status filter"
            >
              {(
                [
                  ["active", counts.active],
                  ["inactive", counts.inactive],
                  ["all", counts.all],
                ] as const
              ).map(([filter, count]) => (
                <Link
                  className={`inline-flex min-h-9 items-center rounded-[6px] border px-3 text-sm font-semibold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2 ${
                    status === filter
                      ? "border-hope-green-2 bg-hope-sage text-hope-forest"
                      : "border-hope-border bg-white text-hope-forest hover:bg-hope-ivory"
                  }`}
                  href={buildStatusHref(filter, search, from, to)}
                  key={filter}
                  aria-current={status === filter ? "page" : undefined}
                >
                  {filter === "all"
                    ? `All (${count})`
                    : `${filter === "active" ? "Active" : "Inactive"} (${count})`}
                </Link>
              ))}
            </nav>
          ) : null}

          <section className="overflow-hidden rounded-[10px] border border-hope-border bg-white shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <div className="overflow-x-auto">
              <table
                className={`w-full ${
                  isAdmin ? "min-w-[1100px]" : "min-w-[640px]"
                } border-collapse text-left text-sm`}
              >
                <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                  <tr>
                    <th className="px-4 py-3" scope="col">Transaction No</th>
                    <th className="px-4 py-3" scope="col">Sales Date</th>
                    <th className="px-4 py-3" scope="col">Customer Name</th>
                    <th className="px-4 py-3" scope="col">Salesperson Name</th>
                    {canViewBalances ? (
                      <>
                        <th className="px-4 py-3" scope="col">Total</th>
                        <th className="px-4 py-3" scope="col">Balance</th>
                      </>
                    ) : null}
                    {isAdmin ? (
                      <>
                        <th className="px-4 py-3" scope="col">Status</th>
                        <th className="px-4 py-3" scope="col">Stamp</th>
                      </>
                    ) : null}
                    {canDelete || isAdmin ? (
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
                          (canViewBalances ? 2 : 0) +
                          (isAdmin ? 2 : 0) +
                          (canDelete || isAdmin ? 1 : 0)
                        }
                      >
                        No sales found.
                      </td>
                    </tr>
                  ) : (
                    rows.map((sale) => {
                      const inactive = isAdmin && sale.is_deleted === true;
                      const saleBalance = balanceByTransno.get(sale.transno);
                      return (
                        <tr
                          className={
                            inactive
                              ? "bg-hope-ivory text-hope-ink/75"
                              : "hover:bg-hope-sage/30"
                          }
                          key={sale.transno}
                        >
                          <td className="px-4 py-3 font-medium text-hope-forest">
                            <Link
                              className="text-hope-forest underline decoration-hope-green-2 underline-offset-2"
                              href={`/sales/${encodeURIComponent(sale.transno)}`}
                            >
                              {sale.transno}
                            </Link>
                          </td>
                          <td className="px-4 py-3">{sale.salesdate ?? ""}</td>
                          <td className="px-4 py-3">
                            {sale.custno
                              ? customerNames.get(sale.custno) ?? sale.custno
                              : ""}
                          </td>
                          <td className="px-4 py-3">
                            {sale.empno
                              ? employeeNames.get(sale.empno) ?? sale.empno
                              : ""}
                          </td>
                          {canViewBalances ? (
                            <>
                              <td className="px-4 py-3">
                                {saleBalance
                                  ? formatSalesDetailAmount(
                                      String(saleBalance.sales_total),
                                    )
                                  : "—"}
                              </td>
                              <td
                                className={`px-4 py-3 ${
                                  String(saleBalance?.balance ?? "").startsWith("-")
                                    ? "font-semibold text-red-700"
                                    : ""
                                }`}
                              >
                                {saleBalance
                                  ? formatSignedSalesDetailAmount(
                                      String(saleBalance.balance),
                                    )
                                  : "—"}
                              </td>
                            </>
                          ) : null}
                          {isAdmin ? (
                            <>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                    inactive
                                      ? "bg-hope-gold/20 text-hope-forest"
                                      : "bg-hope-sage text-hope-forest"
                                  }`}
                                >
                                  {inactive ? "Inactive" : "Active"}
                                </span>
                              </td>
                              <td className="px-4 py-3">{sale.stamp ?? ""}</td>
                            </>
                          ) : null}
                          {canDelete || isAdmin ? (
                            <td className="px-4 py-3">
                              {inactive ? (
                                <SalesStatusAction
                                  action="restore"
                                  transno={sale.transno}
                                />
                              ) : canDelete ? (
                                <SalesStatusAction
                                  action="delete"
                                  transno={sale.transno}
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
        </section>
      </main>
    </AppShell>
  );
}
