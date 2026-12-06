import { NextResponse } from "next/server";
import { getEmployeeMutationAccess } from "@/lib/employee-mutation-access";
import { parseEmployeeInput } from "@/lib/employee-input";
import { createAdminClient } from "@/lib/supabase/admin";

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

async function getNextEmployeeNumber() {
  const { data, error } = await createAdminClient()
    .from("employee")
    .select("empno")
    .filter("empno", "match", "^[0-9]{5}$")
    .order("empno", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Unable to generate the next employee number.", {
      code: error.code,
    });
    return { empno: null, error };
  }

  const highestNumber = data ? Number(data.empno) : 0;

  if (highestNumber >= 99999) {
    return { empno: null, error: null };
  }

  return {
    empno: String(highestNumber + 1).padStart(5, "0"),
    error: null,
  };
}

export async function GET() {
  const access = await getEmployeeMutationAccess("humanResources.employee.add");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno, error } = await getNextEmployeeNumber();
  if (error) {
    return jsonResponse(
      { message: "Unable to generate an employee number. Please try again." },
      500,
    );
  }
  if (!empno) {
    return jsonResponse(
      { message: "The employee number range 00001-99999 is exhausted." },
      409,
    );
  }

  return jsonResponse({ empno }, 200);
}

export async function POST(request: Request) {
  const access = await getEmployeeMutationAccess("humanResources.employee.add");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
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

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const { data, error } = await createAdminClient().rpc("employee_add", {
      p_actor_user_id: access.actor.user_id,
      p_lastname: parsed.value.lastname,
      p_firstname: parsed.value.firstname,
      p_gender: parsed.value.gender,
      p_birthdate: parsed.value.birthdate,
      p_hiredate: parsed.value.hiredate,
    });

    if (error?.code === "23505") {
      if (attempt < 5) {
        continue;
      }

      return jsonResponse(
        {
          message:
            "Unable to assign a unique employee number after 5 attempts. Please try again.",
        },
        409,
      );
    }
    if (error?.code === "42501") {
      return jsonResponse(
        { message: "You are not authorized to add this employee." },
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
    if (error?.code === "54000") {
      return jsonResponse(
        { message: "The employee number range 00001-99999 is exhausted." },
        409,
      );
    }
    if (error) {
      console.error("Unable to add employee.", { code: error.code });
      return jsonResponse(
        { message: "Unable to add employee. Please try again." },
        500,
      );
    }
    if (typeof data !== "string") {
      console.error("Employee add returned no employee number.");
      return jsonResponse(
        { message: "Unable to add employee. Please try again." },
        500,
      );
    }

    return jsonResponse(
      { message: `Employee ${data} added.`, empno: data },
      201,
    );
  }

  return jsonResponse(
    { message: "Unable to add employee. Please try again." },
    500,
  );
}
