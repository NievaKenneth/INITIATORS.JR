import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSalesAddAccess } from "@/lib/sales-mutation-access";
import { parseSalesInput } from "@/lib/sales-input";

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(request: Request) {
  const access = await getSalesAddAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid sale request." }, 400);
  }

  const parsed = parseSalesInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid sale request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { data, error } = await createAdminClient().rpc("sales_add", {
    p_actor_user_id: access.actor.user_id,
    p_salesdate: parsed.value.salesDate,
    p_custno: parsed.value.custNo,
    p_empno: parsed.value.empNo,
  });

  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to add this sale." },
      403,
    );
  }
  if (
    error?.code === "22023" ||
    error?.code === "22007" ||
    error?.code === "22008"
  ) {
    return jsonResponse(
      { message: "Check the sale details and try again." },
      400,
    );
  }
  if (error?.code === "54000") {
    return jsonResponse(
      { message: "The transaction number range TR000001-TR999999 is exhausted." },
      409,
    );
  }
  if (error) {
    console.error("Unable to add sale.", { code: error.code });
    return jsonResponse(
      { message: "Unable to add sale. Please try again." },
      500,
    );
  }
  if (typeof data !== "string" || !/^TR\d{6}$/.test(data)) {
    console.error("Sales add returned no valid transaction number.");
    return jsonResponse(
      { message: "Unable to add sale. Please try again." },
      500,
    );
  }

  return jsonResponse(
    { message: `Sale ${data} added.`, transNo: data },
    201,
  );
}
