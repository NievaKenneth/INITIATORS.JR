import { NextResponse } from "next/server";

type SalesPaymentRpcError = {
  code?: string;
  message: string;
};

export function salesPaymentJsonResponse(
  body: Record<string, unknown>,
  status: number,
) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export function salesPaymentRpcErrorResponse(error: SalesPaymentRpcError) {
  if (error.code === "42501") {
    return salesPaymentJsonResponse(
      { message: "You are not authorized to record a payment." },
      403,
    );
  }
  if (error.code === "P0002") {
    return salesPaymentJsonResponse({ message: error.message }, 404);
  }
  if (error.code === "22023" || error.code === "22003") {
    return salesPaymentJsonResponse({ message: error.message }, 400);
  }
  if (error.code === "54000") {
    return salesPaymentJsonResponse({ message: error.message }, 409);
  }

  console.error("Unable to record payment.", { code: error.code });
  return salesPaymentJsonResponse(
    { message: "Unable to record payment. Please try again." },
    500,
  );
}
