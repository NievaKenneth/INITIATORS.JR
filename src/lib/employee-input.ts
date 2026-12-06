export type EmployeeInputField =
  | "lastname"
  | "firstname"
  | "gender"
  | "birthdate"
  | "hiredate";
export type EmployeeInputErrors = Partial<
  Record<EmployeeInputField, string>
>;
export type EmployeeGender = "M" | "F";
export type EmployeeSeparationInputErrors = { sepdate?: string };

export type EmployeeInput = {
  lastname: string;
  firstname: string;
  gender: EmployeeGender;
  birthdate: string;
  hiredate: string;
};

type EmployeeInputResult =
  | { value: EmployeeInput; errors: null }
  | { value: null; errors: EmployeeInputErrors }
  | null;

type EmployeeSeparationInputResult =
  | { value: string | null; errors: null }
  | { value: null; errors: EmployeeSeparationInputErrors }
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

export function parseEmployeeSeparationInput(
  body: unknown,
): EmployeeSeparationInputResult {
  if (!isRecord(body) || !("sepdate" in body)) {
    return null;
  }

  if (body.sepdate === null) {
    return { value: null, errors: null };
  }
  if (typeof body.sepdate !== "string" || !isRealDate(body.sepdate)) {
    return {
      value: null,
      errors: { sepdate: "Enter a valid separation date." },
    };
  }

  return { value: body.sepdate, errors: null };
}

export function parseEmployeeInput(body: unknown): EmployeeInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const lastname =
    typeof body.lastname === "string" ? body.lastname.trim() : "";
  const firstname =
    typeof body.firstname === "string" ? body.firstname.trim() : "";
  const gender =
    body.gender === "M" || body.gender === "F" ? body.gender : null;
  const birthdate =
    typeof body.birthdate === "string" ? body.birthdate : "";
  const hiredate =
    typeof body.hiredate === "string" ? body.hiredate : "";
  const errors: EmployeeInputErrors = {};

  if (!lastname) {
    errors.lastname = "Enter a last name.";
  } else if (lastname.length > 15) {
    errors.lastname = "Last Name must be 15 characters or fewer.";
  }

  if (!firstname) {
    errors.firstname = "Enter a first name.";
  } else if (firstname.length > 15) {
    errors.firstname = "First Name must be 15 characters or fewer.";
  }

  if (gender === null) {
    errors.gender = "Select Male or Female.";
  }

  const validBirthdate = isRealDate(birthdate);
  if (!birthdate || !validBirthdate) {
    errors.birthdate = "Enter a valid birth date.";
  } else if (birthdate > new Date().toISOString().slice(0, 10)) {
    errors.birthdate = "Birth Date cannot be in the future.";
  }

  const validHiredate = isRealDate(hiredate);
  if (!hiredate || !validHiredate) {
    errors.hiredate = "Enter a valid hire date.";
  } else if (validBirthdate && hiredate < birthdate) {
    errors.hiredate = "Hire Date cannot be before Birth Date.";
  }

  if (Object.keys(errors).length > 0 || gender === null) {
    return { value: null, errors };
  }

  return {
    value: { lastname, firstname, gender, birthdate, hiredate },
    errors: null,
  };
}
