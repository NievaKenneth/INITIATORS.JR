import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProductMutationAccess } from "@/lib/product-mutation-access";
import { parseProductInput } from "@/lib/product-input";

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

async function getNextProductCode() {
  const { data, error } = await createAdminClient()
    .from("product")
    .select("prodcode")
    .filter("prodcode", "match", "^NB[0-9]{4}$")
    .order("prodcode", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Unable to generate the next product code.", {
      code: error.code,
    });
    return { prodcode: null, error };
  }

  const match = data ? /^NB(\d{4})$/.exec(data.prodcode) : null;
  const highestNumber = match ? Number(match[1]) : 0;

  if (highestNumber >= 9999) {
    return { prodcode: null, error: null };
  }

  return {
    prodcode: `NB${String(highestNumber + 1).padStart(4, "0")}`,
    error: null,
  };
}

export async function GET() {
  const access = await getProductMutationAccess("product.add");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { prodcode, error } = await getNextProductCode();
  if (error) {
    return jsonResponse(
      { message: "Unable to generate a product code. Please try again." },
      500,
    );
  }
  if (!prodcode) {
    return jsonResponse(
      { message: "The product code range NB0001-NB9999 is exhausted." },
      409,
    );
  }

  return jsonResponse({ prodcode }, 200);
}

export async function POST(request: Request) {
  const access = await getProductMutationAccess("product.add");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid product request." }, 400);
  }

  const parsed = parseProductInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid product request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { data, error } = await createAdminClient().rpc("product_add", {
    p_actor_user_id: access.actor.user_id,
    p_description: parsed.value.description,
    p_unit: parsed.value.unit,
  });

  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to add this product." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse(
      { message: "Check the product details and try again." },
      400,
    );
  }
  if (error?.code === "54000") {
    return jsonResponse(
      { message: "The product code range NB0001-NB9999 is exhausted." },
      409,
    );
  }
  if (error?.code === "23505") {
    return jsonResponse(
      { message: "Unable to assign a unique product code. Please try again." },
      409,
    );
  }
  if (error) {
    console.error("Unable to add product.", { code: error.code });
    return jsonResponse(
      { message: "Unable to add product. Please try again." },
      500,
    );
  }
  if (typeof data !== "string") {
    console.error("Product add returned no product code.");
    return jsonResponse(
      { message: "Unable to add product. Please try again." },
      500,
    );
  }

  return jsonResponse(
    { message: `Product ${data} added.`, prodcode: data },
    201,
  );
}
