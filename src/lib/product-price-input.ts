export type ProductPriceInputField = "effectiveDate" | "unitPrice";
export type ProductPriceInputErrors = Partial<
  Record<ProductPriceInputField, string>
>;

export type ProductPriceInput = {
  effectiveDate: string | null;
  unitPrice: string;
};

type ProductPriceInputResult =
  | { value: ProductPriceInput; errors: null }
  | { value: null; errors: ProductPriceInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export function parseProductPriceInput(
  body: unknown,
  requireEffectiveDate: boolean,
): ProductPriceInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const errors: ProductPriceInputErrors = {};
  let effectiveDate: string | null = null;
  if (requireEffectiveDate) {
    effectiveDate =
      typeof body.effectiveDate === "string" ? body.effectiveDate.trim() : "";
    if (!isValidDate(effectiveDate)) {
      errors.effectiveDate = "Enter a valid effective date.";
    }
  }

  const rawUnitPrice =
    typeof body.unitPrice === "number" && Number.isFinite(body.unitPrice)
      ? String(body.unitPrice)
      : typeof body.unitPrice === "string"
        ? body.unitPrice.trim()
        : "";
  const numericUnitPrice = Number(rawUnitPrice);
  if (
    !/^\d+(?:\.\d{1,2})?$/.test(rawUnitPrice) ||
    !Number.isFinite(numericUnitPrice) ||
    numericUnitPrice <= 0 ||
    numericUnitPrice > 99_999_999.99
  ) {
    errors.unitPrice =
      "Enter a unit price greater than 0 with no more than 2 decimal places.";
  }

  if (Object.keys(errors).length > 0) {
    return { value: null, errors };
  }

  return {
    value: {
      effectiveDate,
      unitPrice: numericUnitPrice.toFixed(2),
    },
    errors: null,
  };
}

export function isValidProductPriceDate(value: string) {
  return isValidDate(value);
}
