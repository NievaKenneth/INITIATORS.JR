export type ProductUnit = "pc" | "ea" | "mtr" | "pkg" | "ltr";
export type ProductInputField = "description" | "unit";
export type ProductInputErrors = Partial<Record<ProductInputField, string>>;

export type ProductInput = {
  description: string;
  unit: ProductUnit;
};

type ProductInputResult =
  | { value: ProductInput; errors: null }
  | { value: null; errors: ProductInputErrors }
  | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProductUnit(value: string): value is ProductUnit {
  return value === "pc" || value === "ea" || value === "mtr" ||
    value === "pkg" || value === "ltr";
}

export function parseProductInput(body: unknown): ProductInputResult {
  if (!isRecord(body)) {
    return null;
  }

  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const unit =
    typeof body.unit === "string" && isProductUnit(body.unit)
      ? body.unit
      : null;
  const errors: ProductInputErrors = {};

  if (!description) {
    errors.description = "Enter a product description.";
  } else if (description.length > 30) {
    errors.description = "Product description must be 30 characters or fewer.";
  }

  if (unit === null) {
    errors.unit = "Select a valid unit.";
  }

  if (Object.keys(errors).length > 0 || unit === null) {
    return { value: null, errors };
  }

  return { value: { description, unit }, errors: null };
}
