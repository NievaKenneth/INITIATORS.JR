import { NextResponse } from "next/server";
import {
  getEmployeeMutationAccess,
} from "@/lib/employee-mutation-access";
import { parseEmployeeSeparationInput } from "@/lib/employee-input";
import { createAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ empno: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getEmployeeMutationAccess(
    "humanResources.employee.edit",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  if (!/^\d{5}$/.test(empno)) {
    return jsonResponse({ message: "Active employee not found." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid separation date request." }, 400);
  }

  const parsed = parseEmployeeSeparationInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid separation date request." }, 400);
  }
  if (!parsed.value && parsed.errors) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const admin = createAdminClient();
  const { data: employee, error: employeeError } = await admin
    .from("employee")
    .select("hiredate")
    .eq("empno", empno)
    .eq("is_deleted", false)
    .maybeSingle();

  if (employeeError) {
    console.error("Unable to load employee hire date.", {
      code: employeeError.code,
    });
    return jsonResponse(
      { message: "Unable to update separation date. Please try again." },
      500,
    );
  }
  if (!employee) {
    return jsonResponse({ message: "Active employee not found." }, 404);
  }
  if (parsed.value && parsed.value < employee.hiredate) {
    return jsonResponse(
      {
        errors: {
          sepdate: "Separation date cannot be before the hire date.",
        },
      },
      400,
    );
  }

  const { error } = await admin.rpc("employee_set_separation", {
    p_actor_user_id: access.actor.user_id,
    p_empno: empno,
    p_sepdate: parsed.value,
  });

  if (error?.code === "P0002") {
    return jsonResponse({ message: "Active employee not found." }, 404);
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to edit this employee." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse(
      {
        errors: {
          sepdate:
            error.message === "Separation date cannot be before the hire date."
              ? error.message
              : "Enter a valid separation date.",
        },
      },
      400,
    );
  }
  if (error) {
    console.error("Unable to update employee separation date.", {
      code: error.code,
    });
    return jsonResponse(
      { message: "Unable to update separation date. Please try again." },
      500,
    );
  }

  return jsonResponse(
    { message: "Employee separation date updated." },
    200,
  );
}
