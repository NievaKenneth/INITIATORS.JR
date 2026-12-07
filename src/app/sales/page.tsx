import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import NewSaleForm from "@/features/sales/NewSaleForm";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { hasRight } from "@/lib/rights";
import { formatSignedSalesDetailAmount } from "@/lib/sales-detail-money";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

type SearchParam = string | string[] | undefined;

type SalesSearchParams = {
  q?: SearchParam;
  from?: SearchParam;
  to?: SearchParam;
};

type SalesPageProps = {
  searchParams: Promise<SalesSearchParams>;
};

type SaleRecord = {
  transno: string;
  salesdate: string | null;
  custno: string | null;
  empno: string | null;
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
  balance: number | string;
};

function firstValue(value: SearchParam) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function buildDisplayName(firstname: string | null, lastname: string | null) {
  return [firstname, lastname].filter(Boolean).join(" ");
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
  if (!isAdmin) {
    [canAdd, canViewBalances] = await Promise.all([
      hasRight(appUser.user_id, "sales.sale.add"),
      hasRight(appUser.user_id, "sales.saleDetail.view"),
    ]);
  }
  const params = await searchParams;
  const search = firstValue(params.q).trim().toLocaleLowerCase();
  const from = firstValue(params.from);
  const to = firstValue(params.to);
  const admin = createAdminClient();

  const { data: sales, error: salesError } = await admin
    .from("sales_active")
    .select("transno, salesdate, custno, empno")
    .order("salesdate", { ascending: false })
    .order("transno", { ascending: false });

  if (salesError) {
    console.error("Unable to load active sales.", { code: salesError.code });
    throw new Error("Unable to load active sales.");
  }
  if (!sales) {
    throw new Error("Active sales query returned no result.");
  }
  const saleRecords = sales as SaleRecord[];
  const balanceByTransno = new Map<string, string>();
  if (canViewBalances && saleRecords.length > 0) {
    const balanceResult = await admin
      .from("v_sales_payment_balance")
      .select("transno, balance")
      .in(
        "transno",
        saleRecords.map(({ transno }) => transno),
      );

    if (balanceResult.error) {
      console.error("Unable to load sales balances.", {
        code: balanceResult.error.code,
      });
      throw new Error("Unable to load sales balances.");
    }

    for (const balance of (balanceResult.data ?? []) as SaleBalanceRecord[]) {
      balanceByTransno.set(balance.transno, String(balance.balance));
    }
  }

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

  const customerNames = new Map(
    (customers ?? []).map((customer: CustomerRecord) => [
      customer.custno,
      customer.custname ?? "",
    ]),
  );
  const employeeNames = new Map(
    (employees ?? []).map((employee: EmployeeRecord) => [
      employee.empno,
      buildDisplayName(employee.firstname, employee.lastname),
    ]),
  );
  const rows = saleRecords.filter((sale) => {
    if (from && (sale.salesdate ?? "") < from) {
      return false;
    }
    if (to && (sale.salesdate ?? "") > to) {
      return false;
    }
    if (!search) {
      return true;
    }

    return [
      sale.transno,
      sale.custno ? customerNames.get(sale.custno) ?? "" : "",
      sale.empno ? employeeNames.get(sale.empno) ?? "" : "",
    ].some((value) => value.toLocaleLowerCase().includes(search));
  });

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
                    <th className="px-4 py-3" scope="col">Transaction No</th>
                    <th className="px-4 py-3" scope="col">Sales Date</th>
                    <th className="px-4 py-3" scope="col">Customer Name</th>
                    <th className="px-4 py-3" scope="col">Salesperson Name</th>
                    {canViewBalances ? (
                      <th className="px-4 py-3" scope="col">Balance</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hope-border">
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        className="px-4 py-8 text-center text-sm text-hope-ink/75"
                        colSpan={canViewBalances ? 5 : 4}
                      >
                        No sales found.
                      </td>
                    </tr>
                  ) : (
                    rows.map((sale) => (
                      <tr className="hover:bg-hope-sage/30" key={sale.transno}>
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
                          <td
                            className={`px-4 py-3 ${
                              (balanceByTransno.get(sale.transno) ?? "")
                                .startsWith("-")
                                ? "font-semibold text-red-700"
                                : ""
                            }`}
                          >
                            {balanceByTransno.has(sale.transno)
                              ? formatSignedSalesDetailAmount(
                                  balanceByTransno.get(sale.transno) ?? "0",
                                )
                              : "—"}
                          </td>
                        ) : null}
                      </tr>
                    ))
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
