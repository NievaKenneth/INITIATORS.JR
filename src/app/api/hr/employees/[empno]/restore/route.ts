import { NextResponse } from "next/server";
import { getEmployeeAdminAccess } from "@/lib/employee-mutation-access";
import { createAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ empno: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(_request: Request, { params }: RouteContext) {
  const access = await getEmployeeAdminAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  if (!/^\d{5}$/.test(empno)) {
    return jsonResponse({ message: "Inactive employee not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("employee_restore", {
    p_actor_user_id: access.actor.user_id,
    p_empno: empno,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Employee is already active or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore employees." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid employee number." }, 400);
  }
  if (error) {
    console.error("Unable to restore employee.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore employee. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Employee restored." }, 200);
}
