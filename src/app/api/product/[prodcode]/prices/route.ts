import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getProductModuleAccess,
  getProductMutationAccess,
} from "@/lib/product-mutation-access";
import { parseProductPriceInput } from "@/lib/product-price-input";

type RouteContext = { params: Promise<{ prodcode: string }> };
type PriceStatus = "active" | "inactive" | "all";

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

function getPriceStatus(value: string | null): PriceStatus {
  return value === "active" || value === "inactive" ? value : "all";
}

async function getPriceCount(
  prodcode: string,
  isDeleted?: boolean,
){
  let query = createAdminClient()
    .from("pricehist")
    .select("effdate", { count: "exact", head: true })
    .eq("prodcode", prodcode);

  if (isDeleted !== undefined) {
    query = query.eq("is_deleted", isDeleted);
  }

  return query;
}

export async function GET(request: Request, { params }: RouteContext) {
  const access = await getProductModuleAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { prodcode: rawProdcode } = await params;
  if (!/^[A-Z]{2}\d{4}$/i.test(rawProdcode)) {
    return jsonResponse({ message: "Product not found." }, 404);
  }
  const prodcode = rawProdcode.toUpperCase();
  const isAdmin =
    access.actor.role_code === "admin" ||
    access.actor.role_code === "superadmin";
  const admin = createAdminClient();

  const { data: product, error: productError } = await admin
    .from("product")
    .select("prodcode, is_deleted")
    .eq("prodcode", prodcode)
    .maybeSingle();

  if (productError) {
    console.error("Unable to load product for price history.", {
      code: productError.code,
    });
    return jsonResponse(
      { message: "Unable to load price history. Please try again." },
      500,
    );
  }
  if (!product || (!isAdmin && product.is_deleted)) {
    return jsonResponse({ message: "Product not found." }, 404);
  }

  const requestedStatus = getPriceStatus(
    new URL(request.url).searchParams.get("status"),
  );
  const status: PriceStatus = isAdmin ? requestedStatus : "active";
  let query = admin
    .from("pricehist")
    .select("effdate, prodcode, unitprice, is_deleted, stamp")
    .eq("prodcode", prodcode)
    .order("effdate", { ascending: false });

  if (status === "active" || !isAdmin) {
    query = query.eq("is_deleted", false);
  } else if (status === "inactive") {
    query = query.eq("is_deleted", true);
  }

  const asOfDate = new Date().toISOString().slice(0, 10);
  const [
    pricesResult,
    currentResult,
    activeCountResult,
    inactiveCountResult,
    allCountResult,
  ] =
    await Promise.all([
      query,
      admin
        .from("pricehist")
        .select("effdate")
        .eq("prodcode", prodcode)
        .eq("is_deleted", false)
        .lte("effdate", asOfDate)
        .order("effdate", { ascending: false })
        .limit(1)
        .maybeSingle(),
      isAdmin
        ? getPriceCount(prodcode, false)
        : Promise.resolve({ count: 0, error: null }),
      isAdmin
        ? getPriceCount(prodcode, true)
        : Promise.resolve({ count: 0, error: null }),
      isAdmin
        ? getPriceCount(prodcode)
        : Promise.resolve({ count: 0, error: null }),
    ]);

  if (pricesResult.error) {
    console.error("Unable to load product prices.", {
      code: pricesResult.error.code,
    });
    return jsonResponse(
      { message: "Unable to load price history. Please try again." },
      500,
    );
  }
  if (!pricesResult.data) {
    return jsonResponse(
      { message: "Price history query returned no result." },
      500,
    );
  }
  if (currentResult.error) {
    console.error("Unable to load the current product price.", {
      code: currentResult.error.code,
    });
    return jsonResponse(
      { message: "Unable to load price history. Please try again." },
      500,
    );
  }
  const countError =
    activeCountResult.error ??
    inactiveCountResult.error ??
    allCountResult.error;
  if (
    countError ||
    activeCountResult.count === null ||
    inactiveCountResult.count === null ||
    allCountResult.count === null
  ) {
    console.error("Unable to count product prices.", {
      code: countError?.code,
    });
    return jsonResponse(
      { message: "Unable to load price history. Please try again." },
      500,
    );
  }

  const stampActorIds = Array.from(
    new Set(
      pricesResult.data.flatMap(({ stamp }) => {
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
      console.error("Unable to load product price stamp names.", {
        code: usersError.code,
      });
      return jsonResponse(
        { message: "Unable to load price history. Please try again." },
        500,
      );
    }

    for (const user of users ?? []) {
      stampNames.set(
        user.user_id.replace(/-/g, "").toLowerCase(),
        `${user.first_name} ${user.last_name}`.trim(),
      );
    }
  }

  const prices = pricesResult.data.map((row) => {
    if (!row.stamp) {
      return { ...row, unitprice: Number(row.unitprice) };
    }

    const match = /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(row.stamp);
    if (!match) {
      return { ...row, unitprice: Number(row.unitprice) };
    }

    const displayName = stampNames.get(match[2].toLowerCase());
    return {
      ...row,
      unitprice: Number(row.unitprice),
      stamp: displayName
        ? `${match[1]}${displayName}${row.stamp.slice(match[0].length)}`
        : row.stamp,
    };
  });

  return jsonResponse(
    {
      prices,
      currentDate: currentResult.data?.effdate ?? null,
      counts: isAdmin
        ? {
            active: activeCountResult.count,
            inactive: inactiveCountResult.count,
            all: allCountResult.count,
          }
        : null,
      status,
    },
    200,
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  const access = await getProductMutationAccess("product.price.add");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { prodcode } = await params;
  if (!/^[A-Z]{2}\d{4}$/i.test(prodcode)) {
    return jsonResponse({ message: "Active product not found." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid price request." }, 400);
  }

  const parsed = parseProductPriceInput(body, true);
  if (!parsed) {
    return jsonResponse({ message: "Invalid price request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("product_price_add", {
    p_actor_user_id: access.actor.user_id,
    p_prodcode: prodcode.toUpperCase(),
    p_effdate: parsed.value.effectiveDate,
    p_unitprice: parsed.value.unitPrice,
  });

  if (error?.code === "P0001") {
    return jsonResponse(
      { message: "This product already has a price for that date." },
      409,
    );
  }
  if (error?.code === "P1001") {
    return jsonResponse(
      {
        message:
          "An inactive price already exists for that date. Ask an Admin to restore it.",
      },
      409,
    );
  }
  if (error?.code === "P0002") {
    return jsonResponse({ message: "Active product not found." }, 404);
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to add prices." },
      403,
    );
  }
  if (error?.code === "22023" || error?.code === "22003") {
    return jsonResponse(
      { message: "Check the effective date and unit price and try again." },
      400,
    );
  }
  if (error?.code === "23505") {
    return jsonResponse(
      { message: "This product already has a price for that date." },
      409,
    );
  }
  if (error) {
    console.error("Unable to add product price.", { code: error.code });
    return jsonResponse(
      { message: "Unable to add price. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Price added." }, 201);
}
