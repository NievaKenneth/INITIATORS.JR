import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getJobAdminAccess } from "@/lib/job-mutation-access";

type RouteContext = { params: Promise<{ jobcode: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function POST(_request: Request, { params }: RouteContext) {
  const access = await getJobAdminAccess();
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { jobcode } = await params;
  if (!/^[A-Z0-9]{2,4}$/.test(jobcode)) {
    return jsonResponse({ message: "Inactive job not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("job_restore", {
    p_actor_user_id: access.actor.user_id,
    p_jobcode: jobcode,
  });

  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Job is already active or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "Only Admin or Superadmin can restore jobs." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid job code." }, 400);
  }
  if (error) {
    console.error("Unable to restore job.", { code: error.code });
    return jsonResponse(
      { message: "Unable to restore job. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Job restored." }, 200);
}
