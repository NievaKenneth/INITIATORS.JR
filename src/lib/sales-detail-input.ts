export type SalesDetailInputField = "prodcode" | "quantity";
export type SalesDetailInputErrors = Partial<
  Record<SalesDetailInputField, string>
>;

export type SalesDetailAddInput = {
  prodcode: string;
  quantity: string;
};

export type SalesDetailEditInput = {
  quantity: string;
};

type SalesDetailInputResult<T> =
  | { value: T; errors: null }
  | { value: null; errors: SalesDetailInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseQuantity(
  value: unknown,
  errors: SalesDetailInputErrors,
): string {
  const quantity = typeof value === "string" ? value.trim() : "";
  if (!/^\d+(?:\.\d{1,2})?$/.test(quantity)) {
    errors.quantity = "Enter a quantity greater than zero with up to 2 decimals.";
  } else if (Number(quantity) <= 0 || Number(quantity) > 99999999.99) {
    errors.quantity = "Quantity must be between 0.01 and 99999999.99.";
  }
  return quantity;
}

export function parseSalesDetailAddInput(
  body: unknown,
): SalesDetailInputResult<SalesDetailAddInput> {
  if (!isRecord(body)) {
    return null;
  }

  const prodcode = typeof body.prodcode === "string"
    ? body.prodcode.trim().toUpperCase()
    : "";
  const errors: SalesDetailInputErrors = {};
  const quantity = parseQuantity(body.quantity, errors);

  if (!prodcode || prodcode.length > 6) {
    errors.prodcode = "Select an active product.";
  }

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { prodcode, quantity }, errors: null };
}

export function parseSalesDetailEditInput(
  body: unknown,
): SalesDetailInputResult<SalesDetailEditInput> {
  if (!isRecord(body)) {
    return null;
  }

  const errors: SalesDetailInputErrors = {};
  const quantity = parseQuantity(body.quantity, errors);
  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { quantity }, errors: null };
}

export function isSalesDetailKey(transno: string, prodcode: string) {
  return isSalesTransactionNumber(transno) &&
    prodcode.length > 0 &&
    prodcode.length <= 6;
}

export function isSalesTransactionNumber(transno: string) {
  return /^TR\d{6}$/.test(transno);
}
