import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDepartmentMutationAccess } from "@/lib/department-mutation-access";
import { parseDepartmentEditInput } from "@/lib/department-input";

type RouteContext = { params: Promise<{ deptcode: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getDepartmentMutationAccess(
    "humanResources.department.edit",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { deptcode } = await params;
  if (!/^[A-Z0-9]{2,3}$/.test(deptcode)) {
    return jsonResponse({ message: "Active department not found." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid department request." }, 400);
  }

  const parsed = parseDepartmentEditInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid department request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("department_edit", {
    p_actor_user_id: access.actor.user_id,
    p_deptcode: deptcode,
    p_deptname: parsed.value.deptname,
  });

  if (error?.code === "P0002") {
    return jsonResponse({ message: "Active department not found." }, 404);
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to edit this department." },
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
    console.error("Unable to update department.", { code: error.code });
    return jsonResponse(
      { message: "Unable to update department. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Department updated." }, 200);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await getDepartmentMutationAccess(
    "humanResources.department.delete",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { deptcode } = await params;
  if (!/^[A-Z0-9]{2,3}$/.test(deptcode)) {
    return jsonResponse({ message: "Active department not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("department_soft_delete", {
    p_actor_user_id: access.actor.user_id,
    p_deptcode: deptcode,
  });

  if (error?.code === "P0001") {
    return jsonResponse(
      {
        message:
          "This department still has active employees' job history and cannot be deleted.",
      },
      409,
    );
  }
  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Department is already inactive or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to delete this department." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid department code." }, 400);
  }
  if (error) {
    console.error("Unable to delete department.", { code: error.code });
    return jsonResponse(
      { message: "Unable to delete department. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Department marked inactive." }, 200);
}
