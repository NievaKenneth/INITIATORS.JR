import { NextResponse } from "next/server";

type SalesDetailRpcError = {
  code?: string;
  message: string;
};

export function salesDetailJsonResponse(
  body: Record<string, unknown>,
  status: number,
) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export function salesDetailRpcErrorResponse(error: SalesDetailRpcError) {
  if (error.code === "42501") {
    return salesDetailJsonResponse(
      { message: "You are not authorized to manage this sale detail." },
      403,
    );
  }
  if (error.code === "P0002") {
    return salesDetailJsonResponse({ message: error.message }, 404);
  }
  if (error.code === "23505") {
    return salesDetailJsonResponse({ message: error.message }, 409);
  }
  if (error.code === "22023" || error.code === "22003") {
    return salesDetailJsonResponse({ message: error.message }, 400);
  }

  console.error("Unable to save sale detail.", { code: error.code });
  return salesDetailJsonResponse(
    { message: "Unable to save sale detail. Please try again." },
    500,
  );
}
