import { createAdminClient } from "@/lib/supabase/admin";
import {
  getSalesDetailMutationAccess,
} from "@/lib/sales-detail-mutation-access";
import {
  isSalesDetailKey,
  parseSalesDetailEditInput,
} from "@/lib/sales-detail-input";
import {
  salesDetailJsonResponse,
  salesDetailRpcErrorResponse,
} from "@/lib/sales-detail-api";

type SalesDetailRouteContext = {
  params: Promise<{ transno: string; prodcode: string }>;
};

async function getValidParams(
  params: SalesDetailRouteContext["params"],
) {
  const { transno, prodcode } = await params;
  if (!isSalesDetailKey(transno, prodcode)) {
    return null;
  }
  return { transno, prodcode: prodcode.toUpperCase() };
}

export async function PATCH(
  request: Request,
  { params }: SalesDetailRouteContext,
) {
  const access = await getSalesDetailMutationAccess("sales.saleDetail.edit");
  if (!access.actor) {
    return salesDetailJsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const keys = await getValidParams(params);
  if (!keys) {
    return salesDetailJsonResponse({ message: "Invalid sale detail." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return salesDetailJsonResponse({ message: "Invalid sale detail request." }, 400);
  }

  const parsed = parseSalesDetailEditInput(body);
  if (!parsed) {
    return salesDetailJsonResponse({ message: "Invalid sale detail request." }, 400);
  }
  if (!parsed.value) {
    return salesDetailJsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("sales_detail_edit", {
    p_actor_user_id: access.actor.user_id,
    p_transno: keys.transno,
    p_prodcode: keys.prodcode,
    p_quantity: parsed.value.quantity,
  });

  if (error) {
    return salesDetailRpcErrorResponse(error);
  }

  return salesDetailJsonResponse({ message: "Sale detail updated." }, 200);
}

export async function DELETE(
  _request: Request,
  { params }: SalesDetailRouteContext,
) {
  const access = await getSalesDetailMutationAccess("sales.saleDetail.delete");
  if (!access.actor) {
    return salesDetailJsonResponse(
      { message: access.error.message },
      access.error.status,
    );
  }

  const keys = await getValidParams(params);
  if (!keys) {
    return salesDetailJsonResponse({ message: "Invalid sale detail." }, 404);
  }

  const { error } = await createAdminClient().rpc("sales_detail_delete", {
    p_actor_user_id: access.actor.user_id,
    p_transno: keys.transno,
    p_prodcode: keys.prodcode,
  });

  if (error) {
    return salesDetailRpcErrorResponse(error);
  }

  return salesDetailJsonResponse({ message: "Sale detail deleted." }, 200);
}
