import { NextResponse } from "next/server";
import { getProductMutationAccess } from "@/lib/product-mutation-access";
import { parseProductInput } from "@/lib/product-input";
import { createAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ prodcode: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getProductMutationAccess("product.edit");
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
    return jsonResponse({ message: "Invalid product request." }, 400);
  }

  const parsed = parseProductInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid product request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("product_edit", {
    p_actor_user_id: access.actor.user_id,
    p_prodcode: prodcode.toUpperCase(),
    p_description: parsed.value.description,
    p_unit: parsed.value.unit,
  });

  if (error?.code === "P0002") {
    return jsonResponse({ message: "Active product not found." }, 404);
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to edit this product." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse(
      { message: "Check the product details and try again." },
      400,
    );
  }
  if (error) {
    console.error("Unable to update product.", { code: error.code });
    return jsonResponse(
      { message: "Unable to update product. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Product updated." }, 200);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await getProductMutationAccess("product.delete");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { prodcode } = await params;
  if (!/^[A-Z]{2}\d{4}$/i.test(prodcode)) {
    return jsonResponse({ message: "Active product not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("product_soft_delete", {
    p_actor_user_id: access.actor.user_id,
    p_prodcode: prodcode.toUpperCase(),
  });

  if (error?.code === "P0001") {
    return jsonResponse(
      {
        message:
          "This product still has active prices or sales. Remove them first.",
      },
      409,
    );
  }
  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Product is already inactive or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to delete this product." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid product code." }, 400);
  }
  if (error) {
    console.error("Unable to delete product.", { code: error.code });
    return jsonResponse(
      { message: "Unable to delete product. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Product marked inactive." }, 200);
}
