import { Suspense } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import ReportFrame from "@/features/reports/ReportFrame";
import ReportLoading from "@/features/reports/ReportLoading";
import { getCurrentProductPrices } from "@/lib/product-current-price";
import {
  formatReportRunDate,
  getReportsAccess,
  hasReportAccess,
} from "@/lib/reports";

type ProductReportRow = {
  prodcode: string;
  description: string | null;
  unit: string | null;
};

export default function ProductMasterListPage() {
  return (
    <Suspense fallback={<ReportLoading />}>
      <ProductMasterListContent />
    </Suspense>
  );
}

async function ProductMasterListContent() {
  const access = await getReportsAccess();
  const canView = hasReportAccess(access, "reports.productMasterList");

  if (!canView || access.rightsLoadFailed) {
    return (
      <ReportFrame
        appUser={access.appUser}
        moduleAccess={access.moduleAccess}
        title="Product Master List"
        runDate={formatReportRunDate()}
        canPrint={false}
      >
        <p className="text-sm text-hope-ink/75" role="status">
          {access.rightsLoadFailed
            ? "Unable to verify report access. Please try again."
            : "You do not have access to this report."}
        </p>
      </ReportFrame>
    );
  }

  const admin = createAdminClient();
  const { data: products, error } = await admin
    .from("product_active")
    .select("prodcode, description, unit")
    .order("prodcode");

  if (error) {
    console.error("Unable to load Product Master List products.", {
      code: error.code,
    });
    throw new Error("Unable to load Product Master List.");
  }

  const productRows = (products ?? []) as ProductReportRow[];
  const pricesResult = await getCurrentProductPrices(
    admin,
    productRows.map(({ prodcode }) => prodcode),
  );
  if (pricesResult.error) {
    console.error("Unable to load Product Master List prices.", {
      code: pricesResult.error.code,
    });
    throw new Error("Unable to load Product Master List prices.");
  }

  return (
    <ReportFrame
      appUser={access.appUser}
      moduleAccess={access.moduleAccess}
      title="Product Master List"
      runDate={formatReportRunDate()}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
          <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
            <tr>
              <th className="px-4 py-3" scope="col">Product code</th>
              <th className="px-4 py-3" scope="col">Description</th>
              <th className="px-4 py-3" scope="col">Unit</th>
              <th className="px-4 py-3" scope="col">Current price</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hope-border">
            {productRows.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center" colSpan={4}>
                  No active products found.
                </td>
              </tr>
            ) : (
              productRows.map((product) => {
                const price =
                  pricesResult.prices.get(product.prodcode)?.unitprice ?? null;
                return (
                  <tr className="hover:bg-hope-sage/30" key={product.prodcode}>
                    <td className="px-4 py-3 font-medium text-hope-forest">
                      {product.prodcode}
                    </td>
                    <td className="px-4 py-3">{product.description ?? "—"}</td>
                    <td className="px-4 py-3">{product.unit ?? "—"}</td>
                    <td className="px-4 py-3">
                      {price === null ? "—" : price.toFixed(2)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </ReportFrame>
  );
}
