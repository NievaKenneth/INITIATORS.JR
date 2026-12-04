import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCustomerAdminAccess } from "@/lib/customer-mutation-access";

type RouteContext = { params: Promise<{ custno: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(_request: Request, { params }: RouteContext) {
  const access = await getCustomerAdminAccess();
  if (!access.actor) {
    return jsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const { custno } = await params;
  if (!custno || custno.length > 5) {
    return jsonResponse({ message: "Inactive customer not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("customer_restore", {
    p_actor_user_id: access.actor.user_id,
    p_custno: custno,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Customer is already active or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore customers." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid customer number." }, 400);
  }
  if (error) {
    console.error("Unable to restore customer.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore customer. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Customer restored." }, 200);
}
