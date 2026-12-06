import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getJobHistoryAdminAccess } from "@/lib/job-history-mutation-access";
import { isJobHistoryKey } from "@/lib/job-history-input";

type RouteContext = { params: Promise<{ empno: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(request: Request, { params }: RouteContext) {
  const access = await getJobHistoryAdminAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { empno } = await params;
  const search = new URL(request.url).searchParams;
  const jobcode = search.get("jobcode") ?? "";
  const effdate = search.get("effdate") ?? "";
  if (!isJobHistoryKey(empno, jobcode, effdate)) {
    return jsonResponse({ message: "Invalid job history key." }, 400);
  }

  const { error } = await createAdminClient().rpc("job_history_restore", {
    p_actor_user_id: access.actor.user_id,
    p_empno: empno,
    p_jobcode: jobcode,
    p_effdate: effdate,
  });

  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore job history." },
      403,
    );
  }
  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Active employee or inactive job history row not found." },
      404,
    );
  }
  if (error?.code === "23505") {
    return jsonResponse(
      {
        message:
          "This employee already has active job history for that effective date.",
      },
      409,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse(
      { message: "Check the employee, job, department, and effective date." },
      400,
    );
  }
  if (error) {
    console.error("Unable to restore job history.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore job history. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Job history restored." }, 200);
}
