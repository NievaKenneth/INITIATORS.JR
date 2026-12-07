export type SalesInputField = "salesDate" | "custNo" | "empNo";
export type SalesInputErrors = Partial<Record<SalesInputField, string>>;

export type SalesInput = {
  salesDate: string;
  custNo: string;
  empNo: string;
};

type SalesInputResult =
  | { value: SalesInput; errors: null }
  | { value: null; errors: SalesInputErrors }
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

export function parseSalesInput(body: unknown): SalesInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const salesDate =
    typeof body.salesDate === "string" ? body.salesDate : "";
  const custNo = typeof body.custNo === "string" ? body.custNo.trim() : "";
  const empNo = typeof body.empNo === "string" ? body.empNo.trim() : "";
  const errors: SalesInputErrors = {};

  if (!salesDate || !isRealDate(salesDate)) {
    errors.salesDate = "Enter a valid sales date.";
  }
  if (!custNo) {
    errors.custNo = "Select a customer.";
  } else if (custNo.length > 5) {
    errors.custNo = "Select a valid customer.";
  }
  if (!/^\d{5}$/.test(empNo)) {
    errors.empNo = "Select a valid salesperson.";
  }

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return {
    value: { salesDate, custNo, empNo },
    errors: null,
  };
}
