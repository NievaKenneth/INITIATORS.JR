import { createAdminClient } from "@/lib/supabase/admin";
import {
  salesPaymentJsonResponse,
  salesPaymentRpcErrorResponse,
} from "@/lib/sales-payment-api";
import { parseSalesPaymentAddInput } from "@/lib/sales-payment-input";
import { getSalesPaymentMutationAccess } from "@/lib/sales-payment-mutation-access";
import { isSalesTransactionNumber } from "@/lib/sales-detail-input";

type SalesPaymentsRouteContext = {
  params: Promise<{ transno: string }>;
};

export async function POST(
  request: Request,
  { params }: SalesPaymentsRouteContext,
) {
  const access = await getSalesPaymentMutationAccess();
  if (!access.actor) {
    return salesPaymentJsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const { transno } = await params;
  if (!isSalesTransactionNumber(transno)) {
    return salesPaymentJsonResponse({ message: "Invalid sale number." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return salesPaymentJsonResponse(
      { message: "Invalid payment request." },
      400,
    );
  }

  const parsed = parseSalesPaymentAddInput(body);
  if (!parsed) {
    return salesPaymentJsonResponse(
      { message: "Invalid payment request." },
      400,
    );
  }
  if (!parsed.value) {
    return salesPaymentJsonResponse({ errors: parsed.errors }, 400);
  }

  const { data: orno, error } = await createAdminClient().rpc("payment_add", {
    p_actor_user_id: access.actor.user_id,
    p_transno: transno,
    p_paydate: parsed.value.paydate,
    p_amount: parsed.value.amount,
  });

  if (error) {
    return salesPaymentRpcErrorResponse(error);
  }
  if (typeof orno !== "string" || !/^OR\d{6}$/.test(orno)) {
    console.error("Payment RPC returned an invalid receipt number.");
    return salesPaymentJsonResponse(
      { message: "Unable to confirm the recorded payment. Please refresh." },
      500,
    );
  }

  return salesPaymentJsonResponse(
    { orno, message: `Payment ${orno} recorded.` },
    201,
  );
}
