export type JobInputField = "jobcode" | "jobdesc";
export type JobInputErrors = Partial<Record<JobInputField, string>>;

export type JobInput = {
  jobcode: string;
  jobdesc: string;
};

export type JobEditInput = {
  jobdesc: string;
};

type JobInputResult =
  | { value: JobInput; errors: null }
  | { value: null; errors: JobInputErrors }
  | null;

type JobEditInputResult =
  | { value: JobEditInput; errors: null }
  | { value: null; errors: JobInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJobDescription(body: Record<string, unknown>) {
  const jobdesc =
    typeof body.jobdesc === "string" ? body.jobdesc.trim() : "";
  const errors: JobInputErrors = {};

  if (!jobdesc) {
    errors.jobdesc = "Enter a job description.";
  } else if (jobdesc.length > 20) {
    errors.jobdesc = "Job Description must be 20 characters or fewer.";
  }

  return { jobdesc, errors };
}

export function parseJobInput(body: unknown): JobInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const jobcode = typeof body.jobcode === "string" ? body.jobcode.trim() : "";
  const { jobdesc, errors } = parseJobDescription(body);

  if (!jobcode) {
    errors.jobcode = "Enter a job code.";
  } else if (!/^[A-Z0-9]{2,4}$/.test(jobcode)) {
    errors.jobcode = "Job Code must be 2 to 4 uppercase letters or digits.";
  }

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { jobcode, jobdesc }, errors: null };
}

export function parseJobEditInput(body: unknown): JobEditInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const { jobdesc, errors } = parseJobDescription(body);
  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { jobdesc }, errors: null };
}
