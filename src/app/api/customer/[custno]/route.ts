import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCustomerMutationAccess } from "@/lib/customer-mutation-access";
import { parseCustomerInput } from "@/lib/customer-input";

type RouteContext = { params: Promise<{ custno: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getCustomerMutationAccess("customer.edit");
  if (!access.actor) {
    return jsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const { custno } = await params;
  if (!custno || custno.length > 5) {
    return jsonResponse({ message: "Active customer not found." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid customer request." }, 400);
  }

  const parsed = parseCustomerInput(body, custno);
  if (!parsed) {
    return jsonResponse({ message: "Invalid customer request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("customer_edit", {
    p_actor_user_id: access.actor.user_id,
    p_custno: parsed.value.custno,
    p_custname: parsed.value.custname,
    p_address: parsed.value.address,
    p_payterm: parsed.value.payterm,
  });

  if (error) {
    if (error.code === "P0002") {
      return jsonResponse({ message: "Active customer not found." }, 404);
    }
    if (error.code === "42501") {
      return jsonResponse(
        { message: "You are not authorized to edit this customer." },
        403,
      );
    }
    if (error.code === "22023") {
      return jsonResponse(
        { message: "Check the customer details and try again." },
        400,
      );
    }

    console.error("Unable to update customer.", { code: error.code });
    return jsonResponse(
      { message: "Unable to update customer. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Customer updated." }, 200);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await getCustomerMutationAccess("customer.delete");
  if (!access.actor) {
    return jsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const { custno } = await params;
  if (!custno || custno.length > 5) {
    return jsonResponse({ message: "Active customer not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("customer_soft_delete", {
    p_actor_user_id: access.actor.user_id,
    p_custno: custno,
  });

  if (error?.code === "P0001") {
    return jsonResponse(
      { message: "This customer still has active sales and cannot be deleted." },
      409,
    );
  }
  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Customer is already inactive or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to delete this customer." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid customer number." }, 400);
  }
  if (error) {
    console.error("Unable to delete customer.", { code: error.code });
    return jsonResponse(
      { message: "Unable to delete customer. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Customer marked inactive." }, 200);
}
