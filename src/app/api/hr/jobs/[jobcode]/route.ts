import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getJobMutationAccess } from "@/lib/job-mutation-access";
import { parseJobEditInput } from "@/lib/job-input";

type RouteContext = { params: Promise<{ jobcode: string }> };

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await getJobMutationAccess("humanResources.job.edit");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { jobcode } = await params;
  if (!/^[A-Z0-9]{2,4}$/.test(jobcode)) {
    return jsonResponse({ message: "Active job not found." }, 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid job request." }, 400);
  }

  const parsed = parseJobEditInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid job request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const { error } = await createAdminClient().rpc("job_edit", {
    p_actor_user_id: access.actor.user_id,
    p_jobcode: jobcode,
    p_jobdesc: parsed.value.jobdesc,
  });

  if (error?.code === "P0002") {
    return jsonResponse({ message: "Active job not found." }, 404);
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to edit this job." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse(
      { message: "Check the job details and try again." },
      400,
    );
  }
  if (error) {
    console.error("Unable to update job.", { code: error.code });
    return jsonResponse(
      { message: "Unable to update job. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Job updated." }, 200);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await getJobMutationAccess("humanResources.job.delete");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  const { jobcode } = await params;
  if (!/^[A-Z0-9]{2,4}$/.test(jobcode)) {
    return jsonResponse({ message: "Active job not found." }, 404);
  }

  const { error } = await createAdminClient().rpc("job_soft_delete", {
    p_actor_user_id: access.actor.user_id,
    p_jobcode: jobcode,
  });

  if (error?.code === "P0001") {
    return jsonResponse(
      {
        message: "This job is still used in active job history and cannot be deleted.",
      },
      409,
    );
  }
  if (error?.code === "P0002") {
    return jsonResponse(
      { message: "Job is already inactive or no longer exists." },
      409,
    );
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to delete this job." },
      403,
    );
  }
  if (error?.code === "22023") {
    return jsonResponse({ message: "Invalid job code." }, 400);
  }
  if (error) {
    console.error("Unable to delete job.", { code: error.code });
    return jsonResponse(
      { message: "Unable to delete job. Please try again." },
      500,
    );
  }

  return jsonResponse({ message: "Job marked inactive." }, 200);
}
