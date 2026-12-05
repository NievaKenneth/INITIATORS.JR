import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductMutationAccess } from "@/lib/product-mutation-access";
import {
  isValidProductPriceDate,
  parseProductPriceInput,
} from "@/lib/product-price-input";

type RouteContext = {
  params: Promise<{ prodcode: string; effdate: string }>;
};

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getProductMutationAccess("product.price.edit");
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid price request." }, 400);
  }

  const parsed = parseProductPriceInput(body, false);
  if (!parsed) {
    return jsonResponse({ message: "Invalid price request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("product_price_edit", {
    p_actor_user_id: access.actor.user_id,
    p_prodcode: prodcode.toUpperCase(),
    p_effdate: effdate,
    p_unitprice: parsed.value.unitPrice,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Active product or price not found." },
      404,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to edit prices." },
      403,
    );
  }
  if (error?.code === "22023" || error?.code === "22003") {
    return jsonResponse(
      { message: "Check the effective date and unit price and try again." },
      400,
    );
  }
  if (error) {
    console.error("Unable to update product price.", { code: error.code });
    return jsonResponse(
      { message: "Unable to update price. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Price updated." }, 200);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await getProductMutationAccess("product.price.delete");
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

  const { error } = await createAdminClient().rpc("product_price_soft_delete", {
    p_actor_user_id: access.actor.user_id,
    p_prodcode: prodcode.toUpperCase(),
    p_effdate: effdate,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Active product or price not found." },
      404,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to delete prices." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid effective date." }, 400);
  }
  if (error) {
    console.error("Unable to delete product price.", { code: error.code });
    return jsonResponse(
      { message: "Unable to delete price. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Price marked inactive." }, 200);
}
