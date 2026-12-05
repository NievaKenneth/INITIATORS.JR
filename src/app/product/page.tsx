import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/features/app-shell/AppShell";
import ProductFormDialog from "@/features/products/ProductFormDialog";
import ProductPriceHistoryDialog from "@/features/products/ProductPriceHistoryDialog";
import ProductStatusAction from "@/features/products/ProductStatusAction";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentAppUser } from "@/lib/supabase/profile";
import { hasRight } from "@/lib/rights";
import {
  getWorkspaceModuleAccess,
  type WorkspaceModuleAccess,
} from "@/lib/workspace";

type ProductUnit = "pc" | "ea" | "mtr" | "pkg" | "ltr";
type StatusFilter = "all" | "active" | "inactive";
type SearchParam = string | string[] | undefined;

type ProductSearchParams = {
  q?: SearchParam;
  unit?: SearchParam;
  status?: SearchParam;
};

type ProductPageProps = {
  searchParams: Promise<ProductSearchParams>;
};

type ProductRecord = {
  prodcode: string;
  description: string | null;
  unit: ProductUnit | null;
  is_deleted?: boolean;
  stamp?: string | null;
};

type ProductRow = ProductRecord & {
  currentPrice: number | null;
};

type ProductCounts = {
  active: number;
  inactive: number;
  all: number;
};

function firstValue(value: SearchParam) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isProductUnit(value: string): value is ProductUnit {
  return ["pc", "ea", "mtr", "pkg", "ltr"].includes(value);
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

  return ["prodcode", "description"]
    .map((column) => `${column}.ilike.${pattern}`)
    .join(",");
}

function buildStatusHref(
  status: StatusFilter,
  search: string,
  unit: ProductUnit | null,
) {
  const params = new URLSearchParams();
  if (search) {
    params.set("q", search);
  }
  if (unit) {
    params.set("unit", unit);
  }
  params.set("status", status);
  return `/product?${params.toString()}`;
}

async function getProductCount(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  unit: ProductUnit | null,
  isDeleted?: boolean,
) {
  let query = admin
    .from("product")
    .select("prodcode", { count: "exact", head: true });

  if (isDeleted !== undefined) {
    query = query.eq("is_deleted", isDeleted);
  }
  if (unit) {
    query = query.eq("unit", unit);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { count, error } = await query;
  if (error) {
    console.error("Unable to count products.", { code: error.code });
    throw new Error("Unable to count products.");
  }
  if (count === null) {
    throw new Error("Product count was not returned.");
  }

  return count;
}

async function getAdminProducts(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  unit: ProductUnit | null,
  status: StatusFilter,
): Promise<ProductRecord[]> {
  let query = admin
    .from("product")
    .select("prodcode, description, unit, is_deleted, stamp")
    .order("prodcode");

  if (status === "active") {
    query = query.eq("is_deleted", false);
  } else if (status === "inactive") {
    query = query.eq("is_deleted", true);
  }
  if (unit) {
    query = query.eq("unit", unit);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load products.", { code: error.code });
    throw new Error("Unable to load products.");
  }
  if (!data) {
    throw new Error("Product query returned no result.");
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
    const { data: users, error: usersError } = await admin
      .from("app_user")
      .select("user_id, first_name, last_name")
      .in("user_id", stampActorIds);

    if (usersError) {
      console.error("Unable to load product stamp names.", {
        code: usersError.code,
      });
      throw new Error("Unable to load product stamp names.");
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

async function getActiveProducts(
  admin: ReturnType<typeof createAdminClient>,
  searchFilter: string | null,
  unit: ProductUnit | null,
): Promise<ProductRecord[]> {
  let query = admin
    .from("product_active")
    .select("prodcode, description, unit")
    .order("prodcode");

  if (unit) {
    query = query.eq("unit", unit);
  }
  if (searchFilter) {
    query = query.or(searchFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("Unable to load active products.", { code: error.code });
    throw new Error("Unable to load active products.");
  }
  if (!data) {
    throw new Error("Active product query returned no result.");
  }

  return data;
}

async function addCurrentPrices(
  admin: ReturnType<typeof createAdminClient>,
  products: ProductRecord[],
): Promise<ProductRow[]> {
  if (products.length === 0) {
    return [];
  }

  const asOfDate = new Date().toISOString().slice(0, 10);
  const { data: priceRows, error } = await admin
    .from("pricehist_active")
    .select("prodcode, effdate, unitprice")
    .in(
      "prodcode",
      products.map(({ prodcode }) => prodcode),
    )
    .lte("effdate", asOfDate)
    .order("effdate", { ascending: false });

  if (error) {
    console.error("Unable to load current product prices.", {
      code: error.code,
    });
    throw new Error("Unable to load current product prices.");
  }
  if (!priceRows) {
    throw new Error("Product price query returned no result.");
  }

  const currentPrices = new Map<string, number | null>();
  for (const price of priceRows) {
    if (!currentPrices.has(price.prodcode)) {
      currentPrices.set(
        price.prodcode,
        price.unitprice === null ? null : Number(price.unitprice),
      );
    }
  }

  return products.map((product) => ({
    ...product,
    currentPrice: currentPrices.get(product.prodcode) ?? null,
  }));
}

function formatPrice(price: number | null) {
  return price === null ? "No price" : price.toFixed(2);
}

export default function ProductPage({ searchParams }: ProductPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hope-ivory px-4 py-8 text-hope-ink sm:px-6">
          <section className="mx-auto w-full max-w-3xl rounded-[10px] border border-hope-border bg-white p-6 shadow-[0_2px_10px_rgb(20_45_39_/_5%)] sm:p-8">
            <p className="text-sm text-hope-ink/80">Loading products...</p>
          </section>
        </main>
      }
    >
      <ProductPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ProductPageContent({ searchParams }: ProductPageProps) {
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
          moduleCode === "products" &&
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
  let canAddPrice = isAdmin;
  let canEditPrice = isAdmin;
  let canDeletePrice = isAdmin;
  if (!isAdmin) {
    [
      canAdd,
      canEdit,
      canDelete,
      canAddPrice,
      canEditPrice,
      canDeletePrice,
    ] = await Promise.all([
      hasRight(appUser.user_id, "product.add"),
      hasRight(appUser.user_id, "product.edit"),
      hasRight(appUser.user_id, "product.delete"),
      hasRight(appUser.user_id, "product.price.add"),
      hasRight(appUser.user_id, "product.price.edit"),
      hasRight(appUser.user_id, "product.price.delete"),
    ]);
  }
  const params = await searchParams;
  const search = firstValue(params.q).trim();
  const requestedUnit = firstValue(params.unit);
  const unit = isProductUnit(requestedUnit) ? requestedUnit : null;
  const status = isAdmin ? getStatusFilter(firstValue(params.status)) : "active";
  const searchFilter = search ? buildSearchFilter(search) : null;
  const admin = createAdminClient();

  let counts: ProductCounts | null = null;
  if (isAdmin) {
    const [active, inactive, all] = await Promise.all([
      getProductCount(admin, searchFilter, unit, false),
      getProductCount(admin, searchFilter, unit, true),
      getProductCount(admin, searchFilter, unit),
    ]);
    counts = { active, inactive, all };
  }

  const products = isAdmin
    ? await getAdminProducts(admin, searchFilter, unit, status)
    : await getActiveProducts(admin, searchFilter, unit);
  const rows = await addCurrentPrices(admin, products);

  return (
    <AppShell
      appUser={appUser}
      moduleAccess={moduleAccess}
      currentPath="/product"
    >
      <main className="min-h-[calc(100vh-72px)] px-4 py-8 text-hope-ink sm:px-6 sm:py-10 lg:px-8">
        <section className="mx-auto w-full max-w-6xl">
          <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-xs font-bold tracking-[0.1em] text-hope-green-2 uppercase">
                Workspace
              </p>
              <h1 className="text-2xl leading-tight font-semibold text-hope-forest">
                Product
              </h1>
              <p className="mt-2 text-sm leading-6 text-hope-ink/80">
                Search products and review their current prices.
              </p>
            </div>
            {canAdd ? <ProductFormDialog mode="add" /> : null}
          </header>

          <section className="mb-5 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]">
            <form
              action="/product"
              className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
              method="get"
            >
              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Search
                <input
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="q"
                  placeholder="Product code or description"
                  type="search"
                  defaultValue={search}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
                Unit
                <select
                  className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
                  name="unit"
                  defaultValue={unit ?? "all"}
                >
                  <option value="all">All</option>
                  <option value="pc">pc</option>
                  <option value="ea">ea</option>
                  <option value="mtr">mtr</option>
                  <option value="pkg">pkg</option>
                  <option value="ltr">ltr</option>
                </select>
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
              aria-label="Product status filter"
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
                  href={buildStatusHref(filter, search, unit)}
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
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="bg-hope-sage text-xs font-bold tracking-[0.06em] text-hope-forest uppercase">
                  <tr>
                    <th className="px-4 py-3" scope="col">Code</th>
                    <th className="px-4 py-3" scope="col">Description</th>
                    <th className="px-4 py-3" scope="col">Unit</th>
                    <th className="px-4 py-3" scope="col">Current price</th>
                    {isAdmin ? (
                      <>
                        <th className="px-4 py-3" scope="col">Status</th>
                        <th className="px-4 py-3" scope="col">Stamp</th>
                      </>
                    ) : null}
                    <th className="px-4 py-3" scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hope-border">
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        className="px-4 py-8 text-center text-sm text-hope-ink/75"
                        colSpan={isAdmin ? 7 : 5}
                      >
                        No products found.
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
                          key={row.prodcode}
                        >
                          <td className="px-4 py-3 font-medium text-hope-forest">
                            {row.prodcode}
                          </td>
                          <td className="px-4 py-3">{row.description ?? ""}</td>
                          <td className="px-4 py-3">{row.unit ?? ""}</td>
                          <td className="px-4 py-3">
                            {formatPrice(row.currentPrice)}
                          </td>
                          {isAdmin ? (
                            <>
                              <td className="px-4 py-3">
                                {inactive ? "Inactive" : "Active"}
                              </td>
                              <td className="px-4 py-3">{row.stamp ?? ""}</td>
                            </>
                          ) : null}
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-2">
                              <ProductPriceHistoryDialog
                                prodcode={row.prodcode}
                                description={row.description}
                                unit={row.unit}
                                isProductActive={!inactive}
                                isAdmin={isAdmin}
                                canAdd={canAddPrice}
                                canEdit={canEditPrice}
                                canDelete={canDeletePrice}
                              />
                              {inactive ? (
                                isAdmin ? (
                                  <ProductStatusAction
                                    action="restore"
                                    prodcode={row.prodcode}
                                    description={row.description}
                                  />
                                ) : null
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {canEdit ? (
                                    <ProductFormDialog
                                      mode="edit"
                                      product={{
                                        prodcode: row.prodcode,
                                        description: row.description,
                                        unit: row.unit,
                                      }}
                                    />
                                  ) : null}
                                  {canDelete ? (
                                    <ProductStatusAction
                                      action="delete"
                                      prodcode={row.prodcode}
                                      description={row.description}
                                    />
                                  ) : null}
                                </div>
                              )}
                            </div>
                          </td>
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
