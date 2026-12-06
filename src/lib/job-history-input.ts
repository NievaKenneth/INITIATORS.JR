export type JobHistoryInputField =
  | "jobcode"
  | "effdate"
  | "salary"
  | "deptcode";
export type JobHistoryInputErrors = Partial<
  Record<JobHistoryInputField, string>
>;

export type JobHistoryAddInput = {
  jobcode: string;
  effdate: string;
  salary: string;
  deptcode: string;
};

export type JobHistoryEditInput = {
  salary: string;
  deptcode: string;
};

type JobHistoryAddResult =
  | { value: JobHistoryAddInput; errors: null }
  | { value: null; errors: JobHistoryInputErrors }
  | null;
type JobHistoryEditResult =
  | { value: JobHistoryEditInput; errors: null }
  | { value: null; errors: JobHistoryInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0, 4)) < 1) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function parseSalary(value: unknown, errors: JobHistoryInputErrors) {
  const salary = typeof value === "string" ? value.trim() : "";
  if (!/^\d+(?:\.\d{1,2})?$/.test(salary)) {
    errors.salary = "Enter a non-negative salary with up to 2 decimal places.";
  } else if (Number(salary) > 99999999.99) {
    errors.salary = "Salary must be 99999999.99 or less.";
  }
  return salary;
}

function parseDepartment(value: unknown, errors: JobHistoryInputErrors) {
  const deptcode = typeof value === "string" ? value.trim() : "";
  if (!deptcode || deptcode.length > 3) {
    errors.deptcode = "Select an active department.";
  }
  return deptcode;
}

export function parseJobHistoryAddInput(
  body: unknown,
): JobHistoryAddResult {
  if (!isRecord(body)) {
    return null;
  }

  const jobcode = typeof body.jobcode === "string" ? body.jobcode.trim() : "";
  const effdate = typeof body.effdate === "string" ? body.effdate : "";
  const errors: JobHistoryInputErrors = {};
  const salary = parseSalary(body.salary, errors);
  const deptcode = parseDepartment(body.deptcode, errors);

  if (!jobcode || jobcode.length > 4) {
    errors.jobcode = "Select an active job.";
  }
  if (!effdate || !isRealDate(effdate)) {
    errors.effdate = "Enter a valid effective date.";
  }

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return {
    value: { jobcode, effdate, salary, deptcode },
    errors: null,
  };
}

export function parseJobHistoryEditInput(
  body: unknown,
): JobHistoryEditResult {
  if (!isRecord(body)) {
    return null;
  }

  const errors: JobHistoryInputErrors = {};
  const salary = parseSalary(body.salary, errors);
  const deptcode = parseDepartment(body.deptcode, errors);

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { salary, deptcode }, errors: null };
}

export function isJobHistoryKey(
  empno: string,
  jobcode: string,
  effdate: string,
) {
  return (
    /^\d{5}$/.test(empno) &&
    jobcode.length > 0 &&
    jobcode.length <= 4 &&
    isRealDate(effdate)
  );
}
