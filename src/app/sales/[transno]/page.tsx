import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import PaymentsManager, {
  type SalePayment,
} from "@/features/sales/PaymentsManager";
import SaleDetailsManager, {
  type PricedSaleProduct,
  type SaleDetailLine,
} from "@/features/sales/SaleDetailsManager";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { getUserRights } from "@/lib/rights";
import {
  addSalesDetailAmounts,
  calculateSalesDetailLineTotal,
} from "@/lib/sales-detail-money";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

type SaleDetailPageProps = {
  params: Promise<{ transno: string }>;
};

type SaleHeader = {
  transno: string;
  salesdate: string | null;
  custno: string | null;
  empno: string | null;
  is_deleted?: boolean;
};

type SaleDetailRow = {
  prodcode: string;
  quantity: number | string;
};

type PricedProductRow = {
  prodcode: string;
  description: string | null;
  unit: string | null;
  unitprice: number | string;
};

type SalePaymentRow = {
  orno: string;
  paydate: string | null;
  amount: number | string | null;
};

type SaleBalanceRow = {
  sales_total: number | string;
  total_paid: number | string;
  balance: number | string;
  payment_status: string;
};

export default function SaleDetailPage({ params }: SaleDetailPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hope-ivory px-4 py-8 text-hope-ink sm:px-6">
          <section className="mx-auto w-full max-w-3xl rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <p className="text-sm text-hope-ink/80">Loading sale...</p>
          </section>
        </main>
      }
    >
      <SaleDetailPageContent params={params} />
    </Suspense>
  );
}

async function SaleDetailPageContent({ params }: SaleDetailPageProps) {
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

  const { transno } = await params;
  if (!/^TR\d{6}$/.test(transno)) {
    notFound();
  }

  const isAdmin =
    appUser.role_code === "admin" || appUser.role_code === "superadmin";
  const admin = createAdminClient();
  const saleResult = isAdmin
    ? await admin
        .from("sales")
        .select("transno, salesdate, custno, empno, is_deleted")
        .eq("transno", transno)
        .maybeSingle()
    : await admin
        .from("sales_active")
        .select("transno, salesdate, custno, empno")
        .eq("transno", transno)
        .maybeSingle();

  if (saleResult.error) {
    console.error("Unable to load sale header.", {
      code: saleResult.error.code,
    });
    throw new Error("Unable to load sale header.");
  }
  const sale = saleResult.data as SaleHeader | null;
  if (!sale) {
    notFound();
  }
  const saleIsDeleted = isAdmin && sale.is_deleted === true;

  const [
    { data: customer, error: customerError },
    { data: employee, error: employeeError },
  ] = await Promise.all([
    sale.custno
      ? admin
          .from("customer")
          .select("custno, custname")
          .eq("custno", sale.custno)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    sale.empno
      ? admin
          .from("employee")
          .select("empno, firstname, lastname")
          .eq("empno", sale.empno)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (customerError) {
    console.error("Unable to load the sale customer.", {
      code: customerError.code,
    });
    throw new Error("Unable to load the sale customer.");
  }
  if (employeeError) {
    console.error("Unable to load the sale salesperson.", {
      code: employeeError.code,
    });
    throw new Error("Unable to load the sale salesperson.");
  }

  const salespersonName = [employee?.firstname, employee?.lastname]
    .filter(Boolean)
    .join(" ");

  let canViewDetails = isAdmin;
  let canAddDetail = isAdmin;
  let canEditDetail = isAdmin;
  let canDeleteDetail = isAdmin;
  let canRecordPayment = isAdmin;

  if (!isAdmin) {
    try {
      const rights = await getUserRights(appUser.user_id);
      canViewDetails = rights.includes("sales.saleDetail.view");
      canRecordPayment =
        canViewDetails && rights.includes("sales.sale.edit");
      if (canViewDetails) {
        canAddDetail = rights.includes("sales.saleDetail.add");
        canEditDetail = rights.includes("sales.saleDetail.edit");
        canDeleteDetail = rights.includes("sales.saleDetail.delete");
      }
    } catch (error) {
      console.error("Unable to verify the user's sale detail rights.", error);
      throw new Error("Unable to verify sale detail permissions.");
    }
  }

  if (saleIsDeleted) {
    canAddDetail = false;
    canEditDetail = false;
    canDeleteDetail = false;
    canRecordPayment = false;
  }

  let saleDetailLines: SaleDetailLine[] = [];
  let saleDetailProducts: PricedSaleProduct[] = [];
  let saleTotal = "0.00";
  let payments: SalePayment[] = [];
  let transactionSalesTotal = "0.00";
  let totalPaid = "0.00";
  let balance = "0.00";
  let paymentStatus = "Unpaid";
  const today = new Date().toISOString().slice(0, 10);

  if (canViewDetails) {
    const detailResult = await admin
      .from("salesdetail_active")
      .select("prodcode, quantity")
      .eq("transno", sale.transno)
      .order("prodcode");

    if (detailResult.error) {
      console.error("Unable to load sale details.", {
        code: detailResult.error.code,
      });
      throw new Error("Unable to load sale details.");
    }

    const rawLines: SaleDetailRow[] = detailResult.data ?? [];
    const activeProductCodes = rawLines.map(({ prodcode }) => prodcode);
    const pricesResult = await admin.rpc(
      "sales_products_priced_as_of",
      {
        p_salesdate: sale.salesdate,
        p_prodcodes: canAddDetail ? null : activeProductCodes,
      },
    );

    if (pricesResult.error) {
      console.error("Unable to load sale detail prices.", {
        message: pricesResult.error.message,
        code: pricesResult.error.code,
      });
      throw new Error("Unable to load sale detail prices.");
    }

    const priceRows: PricedProductRow[] = pricesResult.data ?? [];
    const pricedProducts: PricedSaleProduct[] = priceRows.map((product) => ({
      prodcode: product.prodcode,
      description: product.description ?? "",
      unit: product.unit ?? "",
      unitprice: String(product.unitprice),
    }));
    const pricedProductsByCode = new Map<string, PricedSaleProduct>(
      pricedProducts.map((product) => [product.prodcode, product]),
    );

    saleDetailLines = rawLines.map((line) => {
      const product = pricedProductsByCode.get(line.prodcode);
      if (!product || !Number.isFinite(Number(product.unitprice))) {
        console.error("Sale detail product has no price for the sale date.", {
          transno: sale.transno,
          prodcode: line.prodcode,
        });
        throw new Error("Unable to load sale detail prices.");
      }

      const quantity = String(line.quantity);
      const lineTotal = calculateSalesDetailLineTotal(
        quantity,
        product.unitprice,
      );
      saleTotal = addSalesDetailAmounts(saleTotal, lineTotal);

      return {
        ...product,
        quantity,
        lineTotal,
      };
    });

    if (canAddDetail) {
      const activeCodeSet = new Set(activeProductCodes);
      saleDetailProducts = pricedProducts.filter(
        (product) => !activeCodeSet.has(product.prodcode),
      );
    }

    const { data: paymentData, error: paymentError } = await admin
      .from("payment_active")
      .select("orno, paydate, amount")
      .eq("transno", sale.transno)
      .order("paydate", { ascending: false })
      .order("orno", { ascending: false });

    if (paymentError) {
      console.error("Unable to load sale payments.", {
        code: paymentError.code,
      });
      throw new Error("Unable to load sale payments.");
    }

    payments = ((paymentData ?? []) as SalePaymentRow[]).map((payment) => ({
      orno: payment.orno,
      paydate: payment.paydate,
      amount:
        payment.amount === null ? null : String(payment.amount),
    }));

    if (!saleIsDeleted) {
      const balanceResult = await admin
        .from("v_sales_payment_balance")
        .select("sales_total, total_paid, balance, payment_status")
        .eq("transno", sale.transno)
        .maybeSingle();

      if (balanceResult.error) {
        console.error("Unable to load sale balance.", {
          code: balanceResult.error.code,
        });
        throw new Error("Unable to load sale balance.");
      }
      if (!balanceResult.data) {
        console.error("No active sale balance was returned.", {
          transno: sale.transno,
        });
        throw new Error("Unable to load sale balance.");
      }

      const saleBalance = balanceResult.data as SaleBalanceRow;
      transactionSalesTotal = String(saleBalance.sales_total);
      totalPaid = String(saleBalance.total_paid);
      balance = String(saleBalance.balance);
      paymentStatus = saleBalance.payment_status;
    }
  }

  return (
    <AppShell
      appUser={appUser}
      moduleAccess={moduleAccess}
      currentPath="/sales"
    >
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          <header className="mb-6">
            <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
              Workspace
            </p>
            <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
              Sale {sale.transno}
            </h1>
            <p className="mt-2 text-sm leading-6 text-hope-ink/80">
              {saleIsDeleted
                ? "This sale is inactive and read-only."
                : "Sale header details."}
            </p>
            {saleIsDeleted ? (
              <span className="mt-3 inline-flex rounded-full bg-hope-gold/20 px-2 py-0.5 text-xs font-semibold text-hope-forest">
                Inactive
              </span>
            ) : null}
          </header>

          <section className="rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <dl className="grid gap-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">
                  Transaction No
                </dt>
                <dd className="mt-1 text-sm font-medium text-hope-forest">
                  {sale.transno}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">
                  Sales Date
                </dt>
                <dd className="mt-1 text-sm text-hope-ink">
                  {sale.salesdate ?? ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">
                  Customer
                </dt>
                <dd className="mt-1 text-sm text-hope-ink">
                  {sale.custno} - {customer?.custname ?? ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hope-ink/70">
                  Salesperson
                </dt>
                <dd className="mt-1 text-sm text-hope-ink">
                  {sale.empno} - {salespersonName}
                </dd>
              </div>
            </dl>
          </section>

          <section className="mt-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <h2 className="mb-5 text-lg font-semibold text-hope-forest">
              Sale Details
            </h2>
            {canViewDetails ? (
              <SaleDetailsManager
                transno={sale.transno}
                lines={saleDetailLines}
                products={saleDetailProducts}
                saleTotal={saleTotal}
                canAdd={canAddDetail}
                canEdit={canEditDetail}
                canDelete={canDeleteDetail}
              />
            ) : (
              <p className="text-sm text-hope-ink/75">
                You do not have access to Sale Details.
              </p>
            )}
          </section>

          <section className="mt-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <h2 className="mb-5 text-lg font-semibold text-hope-forest">
              Payments
            </h2>
            {canViewDetails ? (
              <PaymentsManager
                transno={sale.transno}
                payments={payments}
                salesTotal={transactionSalesTotal}
                totalPaid={totalPaid}
                balance={balance}
                paymentStatus={paymentStatus}
                today={today}
                canRecord={canRecordPayment}
              />
            ) : (
              <p className="text-sm text-hope-ink/75">
                You do not have access to Payments.
              </p>
            )}
          </section>

          <Link
            className="mt-5 inline-flex min-h-10 items-center rounded-[6px] border border-hope-border bg-white px-4 text-sm font-semibold text-hope-forest no-underline hover:bg-hope-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
            href="/sales"
          >
            Back to Sales
          </Link>
        </section>
      </main>
    </AppShell>
  );
}
