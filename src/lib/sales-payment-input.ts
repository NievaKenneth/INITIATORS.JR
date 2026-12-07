export type SalesPaymentInputField = "paydate" | "amount";
export type SalesPaymentInputErrors = Partial<
  Record<SalesPaymentInputField, string>
>;

export type SalesPaymentAddInput = {
  paydate: string;
  amount: string;
};

type SalesPaymentInputResult<T> =
  | { value: T; errors: null }
  | { value: null; errors: SalesPaymentInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function parseSalesPaymentAddInput(
  body: unknown,
): SalesPaymentInputResult<SalesPaymentAddInput> {
  if (!isRecord(body)) {
    return null;
  }

  const paydate = typeof body.paydate === "string" ? body.paydate.trim() : "";
  const amount = typeof body.amount === "string" ? body.amount.trim() : "";
  const errors: SalesPaymentInputErrors = {};

  if (!isValidDate(paydate)) {
    errors.paydate = "Enter a valid payment date.";
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) {
    errors.amount = "Enter an amount greater than zero with up to 2 decimals.";
  } else if (Number(amount) <= 0 || Number(amount) > 99999999.99) {
    errors.amount = "Amount must be between 0.01 and 99999999.99.";
  }

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return { value: { paydate, amount }, errors: null };
}
