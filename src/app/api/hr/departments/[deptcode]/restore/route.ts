import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDepartmentAdminAccess } from "@/lib/department-mutation-access";

type RouteContext = { params: Promise<{ deptcode: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(_request: Request, { params }: RouteContext) {
  const access = await getDepartmentAdminAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { deptcode } = await params;
  if (!/^[A-Z0-9]{2,3}$/.test(deptcode)) {
    return jsonResponse({ message: "Inactive department not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("department_restore", {
    p_actor_user_id: access.actor.user_id,
    p_deptcode: deptcode,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Department is already active or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore departments." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid department code." }, 400);
  }
  if (error) {
    console.error("Unable to restore department.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore department. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Department restored." }, 200);
}
