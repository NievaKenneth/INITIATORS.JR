export type DepartmentInputField = "deptcode" | "deptname";
export type DepartmentInputErrors = Partial<
  Record<DepartmentInputField, string>
>;

export type DepartmentInput = {
  deptcode: string;
  deptname: string;
};

export type DepartmentEditInput = {
  deptname: string;
};

type DepartmentInputResult =
  | { value: DepartmentInput; errors: null }
  | { value: null; errors: DepartmentInputErrors }
  | null;

type DepartmentEditInputResult =
  | { value: DepartmentEditInput; errors: null }
  | { value: null; errors: DepartmentInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDepartmentName(body: Record<string, unknown>) {
  const deptname =
    typeof body.deptname === "string" ? body.deptname.trim() : "";
  const errors: DepartmentInputErrors = {};

  if (!deptname) {
    errors.deptname = "Enter a department name.";
  } else if (deptname.length > 20) {
    errors.deptname = "Department Name must be 20 characters or fewer.";
  }

  return { deptname, errors };
}

export function parseDepartmentInput(
  body: unknown,
): DepartmentInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const deptcode =
    typeof body.deptcode === "string" ? body.deptcode.trim() : "";
  const { deptname, errors } = parseDepartmentName(body);

  if (!deptcode) {
    errors.deptcode = "Enter a department code.";
  } else if (!/^[A-Z0-9]{2,3}$/.test(deptcode)) {
    errors.deptcode =
      "Department Code must be 2 to 3 uppercase letters or digits.";
  }

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { deptcode, deptname }, errors: null };
}

export function parseDepartmentEditInput(
  body: unknown,
): DepartmentEditInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const { deptname, errors } = parseDepartmentName(body);
  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { deptname }, errors: null };
}
