import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductAdminAccess } from "@/lib/product-mutation-access";
import { isValidProductPriceDate } from "@/lib/product-price-input";

type RouteContext = {
  params: Promise<{ prodcode: string; effdate: string }>;
};

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(_request: Request, { params }: RouteContext) {
  const access = await getProductAdminAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { prodcode, effdate } = await params;
  if (!/^[A-Z]{2}\d{4}$/i.test(prodcode)) {
    return jsonResponse({ message: "Active product not found." }, 404);
  }
  if (!isValidProductPriceDate(effdate)) {
    return jsonResponse({ message: "Invalid effective date." }, 400);
  }

  const { error } = await createAdminClient().rpc("product_price_restore", {
    p_actor_user_id: access.actor.user_id,
    p_prodcode: prodcode.toUpperCase(),
    p_effdate: effdate,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Inactive product or price not found." },
      404,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore prices." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid effective date." }, 400);
  }
  if (error) {
    console.error("Unable to restore product price.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore price. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Price restored." }, 200);
}
