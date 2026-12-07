import { createAdminClient } from "@/lib/supabase/admin";
import {
  getSalesDetailMutationAccess,
} from "@/lib/sales-detail-mutation-access";
import {
  isSalesTransactionNumber,
  parseSalesDetailAddInput,
} from "@/lib/sales-detail-input";
import {
  salesDetailJsonResponse,
  salesDetailRpcErrorResponse,
} from "@/lib/sales-detail-api";

type SalesDetailsRouteContext = {
  params: Promise<{ transno: string }>;
};

export async function POST(
  request: Request,
  { params }: SalesDetailsRouteContext,
) {
  const access = await getSalesDetailMutationAccess("sales.saleDetail.add");
  if (!access.actor) {
    return salesDetailJsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const { transno } = await params;
  if (!isSalesTransactionNumber(transno)) {
    return salesDetailJsonResponse({ message: "Invalid sale number." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return salesDetailJsonResponse({ message: "Invalid sale detail request." }, 400);
  }

  const parsed = parseSalesDetailAddInput(body);
  if (!parsed) {
    return salesDetailJsonResponse({ message: "Invalid sale detail request." }, 400);
  }
  if (!parsed.value) {
    return salesDetailJsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("sales_detail_add", {
    p_actor_user_id: access.actor.user_id,
    p_transno: transno,
    p_prodcode: parsed.value.prodcode,
    p_quantity: parsed.value.quantity,
  });

  if (error) {
    return salesDetailRpcErrorResponse(error);
  }

  return salesDetailJsonResponse({ message: "Sale detail added." }, 201);
}
