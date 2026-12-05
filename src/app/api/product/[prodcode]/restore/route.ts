import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductAdminAccess } from "@/lib/product-mutation-access";

type RouteContext = { params: Promise<{ prodcode: string }> };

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

  const { prodcode } = await params;
  if (!/^[A-Z]{2}\d{4}$/i.test(prodcode)) {
    return jsonResponse({ message: "Inactive product not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("product_restore", {
    p_actor_user_id: access.actor.user_id,
    p_prodcode: prodcode.toUpperCase(),
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Product is already active or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore products." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid product code." }, 400);
  }
  if (error) {
    console.error("Unable to restore product.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore product. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Product restored." }, 200);
}
