import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSalesAdminAccess } from "@/lib/sales-status-mutation-access";
import { isSalesTransactionNumber } from "@/lib/sales-detail-input";

type RouteContext = { params: Promise<{ transno: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(
  _request: Request,
  { params }: RouteContext,
) {
  const access = await getSalesAdminAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { transno } = await params;
  if (!isSalesTransactionNumber(transno)) {
    return jsonResponse({ message: "Invalid transaction number." }, 404);
  }

  const { error } = await createAdminClient().rpc("sales_restore", {
    p_actor_user_id: access.actor.user_id,
    p_transno: transno,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Sale is already active or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore sales." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid transaction number." }, 400);
  }
  if (error) {
    console.error("Unable to restore sale.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore sale. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Sale restored." }, 200);
}
