import "server-only";

import type { createAdminClient } from "@/lib/supabase/admin";

export type CurrentProductPrice = {
  effdate: string;
  unitprice: number | null;
};

type CurrentProductPricesResult =
  | { prices: Map<string, CurrentProductPrice>; error: null }
  | { prices: null; error: { code: string } };

export async function getCurrentProductPrices(
  admin: ReturnType<typeof createAdminClient>,
  prodcodes: string[],
): Promise<CurrentProductPricesResult> {
  if (prodcodes.length === 0) {
    return { prices: new Map(), error: null };
  }

  const asOfDate = new Date().toISOString().slice(0, 10);
  const { data, error } = await admin
    .from("pricehist")
    .select("prodcode, effdate, unitprice")
    .in("prodcode", prodcodes)
    .eq("is_deleted", false)
    .lte("effdate", asOfDate)
    .order("effdate", { ascending: false });

  if (error) {
    return { prices: null, error: { code: error.code } };
  }
  if (!data) {
    return { prices: null, error: { code: "NO_DATA" } };
  }

  const prices = new Map<string, CurrentProductPrice>();
  for (const row of data) {
    if (!prices.has(row.prodcode)) {
      prices.set(row.prodcode, {
        effdate: row.effdate,
        unitprice: row.unitprice === null ? null : Number(row.unitprice),
      });
    }
  }

  return { prices, error: null };
}
