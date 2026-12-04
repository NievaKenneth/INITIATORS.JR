export type CustomerInputField = "custno" | "custname" | "address" | "payterm";
export type CustomerInputErrors = Partial<
  Record<CustomerInputField, string>
>;
export type CustomerPayTerm = "COD" | "30D" | "45D";

export type CustomerInput = {
  custno: string;
  custname: string;
  address: string | null;
  payterm: CustomerPayTerm | null;
};

type CustomerInputResult =
  | { value: CustomerInput; errors: null }
  | { value: null; errors: CustomerInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPayTerm(value: string): value is CustomerPayTerm {
  return value === "COD" || value === "30D" || value === "45D";
}

export function parseCustomerInput(
  body: unknown,
  routeCustno?: string,
): CustomerInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const custno =
    routeCustno ??
    (typeof body.custno === "string" ? body.custno.trim() : "");
  const custname =
    typeof body.custname === "string" ? body.custname.trim() : "";
  const rawAddress = body.address;
  const address =
    typeof rawAddress === "string" ? rawAddress.trim() || null : null;
  const rawPayterm = body.payterm;
  const payterm =
    typeof rawPayterm === "string" && isPayTerm(rawPayterm)
      ? rawPayterm
      : null;
  const errors: CustomerInputErrors = {};

  if (!custno) {
    errors.custno = "Enter a Cust No.";
  } else if (custno.length > 5) {
    errors.custno = "Cust No must be 5 characters or fewer.";
  }

  if (!custname) {
    errors.custname = "Enter a customer name.";
  } else if (custname.length > 20) {
    errors.custname = "Customer Name must be 20 characters or fewer.";
  }

  if (typeof rawAddress !== "string") {
    errors.address = "Enter a valid address.";
  } else if (!address) {
    errors.address = "Enter an address.";
  } else if (address.length > 50) {
    errors.address = "Address must be 50 characters or fewer.";
  }

  if (payterm === null) {
    errors.payterm = "Select COD, 30D, or 45D for Pay Terms.";
  }

  if (Object.keys(errors).length > 0 || payterm === null) {
    return { value: null, errors };
  }

  return {
    value: { custno, custname, address, payterm },
    errors: null,
  };
}
