import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getJobMutationAccess } from "@/lib/job-mutation-access";
import { parseJobInput } from "@/lib/job-input";

function jsonResponse(body: Record<string, unknown>, status: number) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

async function getJobStatus(jobcode: string) {
  const { data, error } = await createAdminClient()
    .from("job")
    .select("is_deleted")
    .eq("jobcode", jobcode)
    .maybeSingle();

  if (error) {
    console.error("Unable to check the job code.", { code: error.code });
    return { status: null, error };
  }

  return { status: data?.is_deleted ?? null, error: null };
}

function duplicateResponse(isDeleted: boolean) {
  const jobcode = isDeleted
    ? "This job code is inactive. Ask an Admin to restore it."
    : "This job code already exists.";

  return jsonResponse({ errors: { jobcode } }, 409);
}

export async function POST(request: Request) {
  const access = await getJobMutationAccess("humanResources.job.add");
  if (!access.actor) {
    return jsonResponse({ message: access.error.message }, access.error.status);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Invalid job request." }, 400);
  }

  const parsed = parseJobInput(body);
  if (!parsed) {
    return jsonResponse({ message: "Invalid job request." }, 400);
  }
  if (!parsed.value) {
    return jsonResponse({ errors: parsed.errors }, 400);
  }

  const existing = await getJobStatus(parsed.value.jobcode);
  if (existing.error) {
    return jsonResponse(
      { message: "Unable to add job. Please try again." },
      500,
    );
  }
  if (existing.status !== null) {
    return duplicateResponse(existing.status);
  }

  const { error } = await createAdminClient().rpc("job_add", {
    p_actor_user_id: access.actor.user_id,
    p_jobcode: parsed.value.jobcode,
    p_jobdesc: parsed.value.jobdesc,
  });

  if (error?.code === "23505") {
    const duplicate = await getJobStatus(parsed.value.jobcode);
    if (duplicate.error) {
      return jsonResponse(
        { message: "Unable to add job. Please try again." },
        500,
      );
    }
    if (duplicate.status !== null) {
      return duplicateResponse(duplicate.status);
    }
  }
  if (error?.code === "42501") {
    return jsonResponse(
      { message: "You are not authorized to add this job." },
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
    console.error("Unable to add job.", { code: error.code });
    return jsonResponse({ message: "Unable to add job. Please try again." }, 500);
  }

  return jsonResponse({ message: `Job ${parsed.value.jobcode} added.` }, 201);
}
