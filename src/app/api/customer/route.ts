import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCustomerMutationAccess } from "@/lib/customer-mutation-access";
import { parseCustomerInput } from "@/lib/customer-input";

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

async function getNextCustomerNumber() {
  const { data, error } = await createAdminClient()
    .from("customer")
    .select("custno");

  if (error) {
    console.error("Unable to generate the next customer number.", {
      code: error.code,
    });
    return { custno: null, error };
  }

  const highestNumber = (data ?? []).reduce((highest, row) => {
    const match = /^C(\d{4})$/.exec(row.custno);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);

  if (highestNumber >= 9999) {
    return { custno: null, error: null };
  }

  return {
    custno: `C${String(highestNumber + 1).padStart(4, "0")}`,
    error: null,
  };
}

function isCustomerNumberDuplicate(error: {
  code: string;
  details: string | null;
}) {
  return error.code === "23505" && /\bkey\s*\(custno\)/i.test(error.details ?? "");
}

export async function GET() {
  const access = await getCustomerMutationAccess("customer.add");
  if (!access.actor) {
    return jsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const { custno, error } = await getNextCustomerNumber();
  if (error) {
    return jsonResponse(
      { message: "Unable to generate a customer number. Please try again." },
      500,
    );
  }
  if (!custno) {
    return jsonResponse(
      { message: "The customer number range C0001-C9999 is exhausted." },
      409,
    );
  }

  return jsonResponse({ custno }, 200);
}

export async function POST(request: Request) {
  const access = await getCustomerMutationAccess("customer.add");
  if (!access.actor) {
    return jsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid customer request." }, 400);
  }

  const parsed = parseCustomerInput(body, "C0001");
  if (!parsed) {
    return jsonResponse({ message: "Invalid customer request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const { custno, error: numberError } = await getNextCustomerNumber();
    if (numberError) {
      return jsonResponse(
        { message: "Unable to generate a customer number. Please try again." },
        500,
      );
    }
    if (!custno) {
      return jsonResponse(
        { message: "The customer number range C0001-C9999 is exhausted." },
        409,
      );
    }

    const { error } = await createAdminClient().rpc("customer_add", {
      p_actor_user_id: access.actor.user_id,
      p_custno: custno,
      p_custname: parsed.value.custname,
      p_address: parsed.value.address,
      p_payterm: parsed.value.payterm,
    });

    if (error && isCustomerNumberDuplicate(error)) {
      if (attempt < 5) {
        continue;
      }

      return jsonResponse(
        {
          message:
            "Unable to assign a unique customer number after 5 attempts. Please try again.",
          errors: { custno: "A unique customer number could not be assigned." },
        },
        409,
      );
    }
    if (error?.code === "42501") {
      return jsonResponse(
        { message: "You are not authorized to add this customer." },
        403,
      );
    }
    if (error?.code === "22023") {
      return jsonResponse(
        { message: "Check the customer details and try again." },
        400,
      );
    }
    if (error) {
      console.error("Unable to add customer.", { code: error.code });
      return jsonResponse(
        { message: "Unable to add customer. Please try again." },
        500,
      );
    }

    return jsonResponse(
      { message: `Customer ${custno} added.`, custno },
      201,
    );
  }

  return jsonResponse(
    { message: "Unable to add customer. Please try again." },
    500,
  );
}
