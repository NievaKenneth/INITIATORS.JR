import { NextResponse } from "next/server";
import { getEmployeeMutationAccess } from "@/lib/employee-mutation-access";
import { parseEmployeeInput } from "@/lib/employee-input";
import { createAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ empno: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

function isEmployeeNumber(value: string) {
  return /^\d{5}$/.test(value);
}

export async function GET(_request: Request, { params }: RouteContext) {
  const access = await getEmployeeMutationAccess("humanResources.employee.edit");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  if (!isEmployeeNumber(empno)) {
    return jsonResponse({ message: "Active employee not found." }, 404);
  }

  const { data, error } = await createAdminClient()
    .from("employee")
    .select("empno, lastname, firstname, gender, birthdate, hiredate")
    .eq("empno", empno)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error) {
    console.error("Unable to load employee details.", { code: error.code });
    return jsonResponse(
      { message: "Unable to load employee details. Please try again." },
      500,
    );
  }
  if (!data) {
    return jsonResponse({ message: "Active employee not found." }, 404);
  }

  return jsonResponse({ employee: data }, 200);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getEmployeeMutationAccess("humanResources.employee.edit");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  if (!isEmployeeNumber(empno)) {
    return jsonResponse({ message: "Active employee not found." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid employee request." }, 400);
  }

  const parsed = parseEmployeeInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid employee request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("employee_edit", {
    p_actor_user_id: access.actor.user_id,
    p_empno: empno,
    p_lastname: parsed.value.lastname,
    p_firstname: parsed.value.firstname,
    p_gender: parsed.value.gender,
    p_birthdate: parsed.value.birthdate,
    p_hiredate: parsed.value.hiredate,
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
  if (
    error?.code === "22023" ||
    error?.code === "22007" ||
    error?.code === "22008"
  ) {
    return jsonResponse(
      { message: "Check the employee details and try again." },
      400,
    );
  }
  if (error) {
    console.error("Unable to update employee.", { code: error.code });
    return jsonResponse(
      { message: "Unable to update employee. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Employee updated." }, 200);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await getEmployeeMutationAccess(
    "humanResources.employee.delete",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  if (!isEmployeeNumber(empno)) {
    return jsonResponse({ message: "Active employee not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("employee_soft_delete", {
    p_actor_user_id: access.actor.user_id,
    p_empno: empno,
  });

  if (
    error?.code === "P0001" &&
    /^Cannot delete employee row: \d+ active related record\(s\) still exist\.$/.test(
      error.message,
    )
  ) {
    return jsonResponse({ message: error.message }, 409);
  }
  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Employee is already inactive or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to delete this employee." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid employee number." }, 400);
  }
  if (error) {
    console.error("Unable to delete employee.", { code: error.code });
    return jsonResponse(
      { message: "Unable to delete employee. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Employee marked inactive." }, 200);
}
