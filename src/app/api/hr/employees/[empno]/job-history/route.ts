import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getJobHistoryMutationAccess,
} from "@/lib/job-history-mutation-access";
import {
  isJobHistoryKey,
  parseJobHistoryAddInput,
  parseJobHistoryEditInput,
} from "@/lib/job-history-input";

type RouteContext = { params: Promise<{ empno: string }> };
type HistoryStatus = "active" | "inactive" | "all";
type RpcError = { code: string; message: string };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

function isAdminRole(roleCode: string) {
  return roleCode === "admin" || roleCode === "superadmin";
}

function getHistoryStatus(value: string | null): HistoryStatus {
  return value === "inactive" || value === "all" ? value : "active";
}

function getHistoryKey(request: Request, empno: string) {
  const search = new URL(request.url).searchParams;
  const jobcode = search.get("jobcode") ?? "";
  const effdate = search.get("effdate") ?? "";
  return isJobHistoryKey(empno, jobcode, effdate)
    ? { empno, jobcode, effdate }
    : null;
}

function rpcErrorResponse(error: RpcError, action: string) {
  if (error.code === "42501") {
    return jsonResponse(
      { message: `You are not authorized to ${action} job history.` },
      403,
    );
  }
  if (error.code === "P0002") {
    return jsonResponse(
      { message: "Active employee or job history row not found." },
      404,
    );
  }
  if (error.code === "23505") {
    return jsonResponse(
      {
        errors: {
          effdate:
            "A job history row already exists for this employee and effective date.",
        },
      },
      409,
    );
  }
  if (error.code === "22023") {
    if (error.message.includes("Effective date cannot be before")) {
      return jsonResponse(
        { errors: { effdate: "Effective date cannot be before the employee hire date." } },
        400,
      );
    }
    if (error.message.includes("Select an active job")) {
      return jsonResponse({ errors: { jobcode: "Select an active job." } }, 400);
    }
    if (error.message.includes("Select an active department")) {
      return jsonResponse(
        { errors: { deptcode: "Select an active department." } },
        400,
      );
    }
    if (error.message.includes("Salary must be")) {
      return jsonResponse(
        {
          errors: {
            salary:
              "Salary must be between 0 and 99999999.99 with no more than 2 decimal places.",
          },
        },
        400,
      );
    }
    return jsonResponse(
      { message: "Check the job history details and try again." },
      400,
    );
  }

  console.error(`Unable to ${action} job history.`, { code: error.code });
  return jsonResponse(
    { message: `Unable to ${action} job history. Please try again.` },
    500,
  );
}

function getStampActorId(stamp: string | null) {
  const match = stamp ? /^(\S+\s+)([0-9a-f]{32})(?=\s|$)/i.exec(stamp) : null;
  if (!match) {
    return null;
  }

  return match[2].replace(
    /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/i,
    "$1-$2-$3-$4-$5",
  );
}

export async function GET(request: Request, { params }: RouteContext) {
  const access = await getJobHistoryMutationAccess(
    "humanResources.jobHistory.view",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  if (!/^\d{5}$/.test(empno)) {
    return jsonResponse({ message: "Employee not found." }, 404);
  }

  const isAdmin = isAdminRole(access.actor.role_code);
  const admin = createAdminClient();
  const { data: employee, error: employeeError } = await admin
    .from("employee")
    .select("empno, is_deleted")
    .eq("empno", empno)
    .maybeSingle();

  if (employeeError) {
    console.error("Unable to load employee for job history.", {
      code: employeeError.code,
    });
    return jsonResponse(
      { message: "Unable to load job history. Please try again." },
      500,
    );
  }
  if (!employee || (!isAdmin && employee.is_deleted)) {
    return jsonResponse({ message: "Employee not found." }, 404);
  }

  const requestedStatus = getHistoryStatus(
    new URL(request.url).searchParams.get("status"),
  );
  const status: HistoryStatus = isAdmin ? requestedStatus : "active";
  let historyQuery = admin
    .from("jobhistory")
    .select("empno, jobcode, effdate, salary, deptcode, is_deleted, stamp")
    .eq("empno", empno)
    .order("effdate", { ascending: false })
    .order("jobcode", { ascending: true });

  if (!isAdmin) {
    historyQuery = historyQuery.eq("is_deleted", false);
  }

  const [historyResult, activeJobsResult, activeDepartmentsResult] =
    await Promise.all([
      historyQuery,
      admin
        .from("job_active")
        .select("jobcode, jobdesc")
        .order("jobcode"),
      admin
        .from("department_active")
        .select("deptcode, deptname")
        .order("deptcode"),
    ]);

  if (historyResult.error) {
    console.error("Unable to load employee job history.", {
      code: historyResult.error.code,
    });
    return jsonResponse(
      { message: "Unable to load job history. Please try again." },
      500,
    );
  }
  if (activeJobsResult.error || activeDepartmentsResult.error) {
    console.error("Unable to load job history options.", {
      code: activeJobsResult.error?.code ?? activeDepartmentsResult.error?.code,
    });
    return jsonResponse(
      { message: "Unable to load job history. Please try again." },
      500,
    );
  }

  const allHistoryRows = historyResult.data ?? [];
  const counts = isAdmin
    ? {
        active: allHistoryRows.filter((row) => row.is_deleted === false).length,
        inactive: allHistoryRows.filter((row) => row.is_deleted === true).length,
        all: allHistoryRows.length,
      }
    : null;
  const historyRows = isAdmin
    ? allHistoryRows.filter(
        (row) =>
          status === "all" ||
          row.is_deleted === (status === "inactive"),
      )
    : allHistoryRows;
  const jobcodes = Array.from(new Set(historyRows.map((row) => row.jobcode)));
  const deptcodes = Array.from(
    new Set(historyRows.map((row) => row.deptcode).filter(Boolean)),
  );
  const [jobsResult, departmentsResult] = await Promise.all([
    jobcodes.length > 0
      ? admin.from("job").select("jobcode, jobdesc").in("jobcode", jobcodes)
      : Promise.resolve({ data: [], error: null }),
    deptcodes.length > 0
      ? admin
          .from("department")
          .select("deptcode, deptname")
          .in("deptcode", deptcodes)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (jobsResult.error || departmentsResult.error) {
    console.error("Unable to load job history descriptions.", {
      code: jobsResult.error?.code ?? departmentsResult.error?.code,
    });
    return jsonResponse(
      { message: "Unable to load job history. Please try again." },
      500,
    );
  }

  const jobNames = new Map(
    (jobsResult.data ?? []).map((job) => [job.jobcode, job.jobdesc]),
  );
  const departmentNames = new Map(
    (departmentsResult.data ?? []).map((department) => [
      department.deptcode,
      department.deptname,
    ]),
  );
  const stampActorIds = isAdmin
    ? Array.from(
        new Set(
          historyRows
            .map((row) => getStampActorId(row.stamp))
            .filter((userId): userId is string => userId !== null),
        ),
      )
    : [];
  const stampNames = new Map<string, string>();

  if (stampActorIds.length > 0) {
    const { data: users, error: usersError } = await admin
      .from("app_user")
      .select("user_id, first_name, last_name")
      .in("user_id", stampActorIds);

    if (usersError) {
      console.error("Unable to load job history stamp names.", {
        code: usersError.code,
      });
      return jsonResponse(
        { message: "Unable to load job history. Please try again." },
        500,
      );
    }

    for (const user of users ?? []) {
      stampNames.set(
        user.user_id.replace(/-/g, "").toLowerCase(),
        `${user.first_name} ${user.last_name}`.trim(),
      );
    }
  }

  const rows = historyRows.map((row) => {
    const result = {
      empno: row.empno,
      jobcode: row.jobcode,
      effdate: row.effdate,
      salary: row.salary === null ? null : Number(row.salary),
      deptcode: row.deptcode,
      jobdesc: jobNames.get(row.jobcode) ?? null,
      deptname: row.deptcode
        ? departmentNames.get(row.deptcode) ?? null
        : null,
    };
    if (!isAdmin) {
      return result;
    }

    if (!row.stamp) {
      return { ...result, is_deleted: row.is_deleted, stamp: row.stamp };
    }

    const actorId = getStampActorId(row.stamp)?.replace(/-/g, "").toLowerCase();
    const displayName = actorId ? stampNames.get(actorId) : null;
    const match = /^(\S+\s+)[0-9a-f]{32}(?=\s|$)/i.exec(row.stamp);
    return match && displayName
      ? {
          ...result,
          is_deleted: row.is_deleted,
          stamp: `${match[1]}${displayName}${row.stamp.slice(match[0].length)}`,
        }
      : { ...result, is_deleted: row.is_deleted, stamp: row.stamp };
  });

  return jsonResponse(
    {
      history: rows,
      counts,
      status,
      isEmployeeActive: !employee.is_deleted,
      jobs: activeJobsResult.data ?? [],
      departments: activeDepartmentsResult.data ?? [],
    },
    200,
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  const access = await getJobHistoryMutationAccess(
    "humanResources.jobHistory.add",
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
    return jsonResponse({ message: "Invalid job history request." }, 400);
  }

  const parsed = parseJobHistoryAddInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid job history request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("job_history_add", {
    p_actor_user_id: access.actor.user_id,
    p_empno: empno,
    p_jobcode: parsed.value.jobcode,
    p_effdate: parsed.value.effdate,
    p_salary: parsed.value.salary,
    p_deptcode: parsed.value.deptcode,
  });

  if (error) {
    return rpcErrorResponse(error, "add");
  }

  return jsonResponse({ message: "Job history added." }, 201);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getJobHistoryMutationAccess(
    "humanResources.jobHistory.edit",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  const key = getHistoryKey(request, empno);
  if (!key) {
    return jsonResponse({ message: "Invalid job history key." }, 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid job history request." }, 400);
  }

  const parsed = parseJobHistoryEditInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid job history request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("job_history_edit", {
    p_actor_user_id: access.actor.user_id,
    p_empno: key.empno,
    p_jobcode: key.jobcode,
    p_effdate: key.effdate,
    p_salary: parsed.value.salary,
    p_deptcode: parsed.value.deptcode,
  });

  if (error) {
    return rpcErrorResponse(error, "edit");
  }

  return jsonResponse({ message: "Job history updated." }, 200);
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const access = await getJobHistoryMutationAccess(
    "humanResources.jobHistory.delete",
  );
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  const key = getHistoryKey(request, empno);
  if (!key) {
    return jsonResponse({ message: "Invalid job history key." }, 400);
  }

  const { error } = await createAdminClient().rpc("job_history_soft_delete", {
    p_actor_user_id: access.actor.user_id,
    p_empno: key.empno,
    p_jobcode: key.jobcode,
    p_effdate: key.effdate,
  });

  if (error) {
    return rpcErrorResponse(error, "delete");
  }

  return jsonResponse({ message: "Job history marked inactive." }, 200);
}
