import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDepartmentMutationAccess } from "@/lib/department-mutation-access";
import { parseDepartmentInput } from "@/lib/department-input";

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

async function getDepartmentStatus(deptcode: string) {
  const { data, error } = await createAdminClient()
    .from("department")
    .select("is_deleted")
    .eq("deptcode", deptcode)
    .maybeSingle();

  if (error) {
    console.error("Unable to check the department code.", {
      code: error.code,
    });
    return { status: null, error };
  }

  return { status: data?.is_deleted ?? null, error: null };
}

function duplicateResponse(isDeleted: boolean) {
  const deptcode = isDeleted
    ? "This department code is inactive. Ask an Admin to restore it."
    : "This department code already exists.";

  return jsonResponse({ errors: { deptcode } }, 409);
}

export async function POST(request: Request) {
  const access = await getDepartmentMutationAccess(
    "humanResources.department.add",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid department request." }, 400);
  }

  const parsed = parseDepartmentInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid department request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const existing = await getDepartmentStatus(parsed.value.deptcode);
  if (existing.error) {
    return jsonResponse(
      { message: "Unable to add department. Please try again." },
      500,
    );
  }
  if (existing.status !== null) {
    return duplicateResponse(existing.status);
  }

  const { error } = await createAdminClient().rpc("department_add", {
    p_actor_user_id: access.actor.user_id,
    p_deptcode: parsed.value.deptcode,
    p_deptname: parsed.value.deptname,
  });

  if (error?.code === "23505") {
    const duplicate = await getDepartmentStatus(parsed.value.deptcode);
    if (duplicate.error) {
      return jsonResponse(
        { message: "Unable to add department. Please try again." },
        500,
      );
    }
    if (duplicate.status !== null) {
      return duplicateResponse(duplicate.status);
    }
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to add this department." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse(
      { message: "Check the department details and try again." },
      400,
    );
  }
  if (error) {
    console.error("Unable to add department.", { code: error.code });
    return jsonResponse(
      { message: "Unable to add department. Please try again." },
      500,
    );
  }

  return jsonResponse(
    { message: `Department ${parsed.value.deptcode} added.` },
    201,
  );
}
