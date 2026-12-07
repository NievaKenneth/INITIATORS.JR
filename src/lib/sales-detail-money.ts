type DecimalInput = string | number;

function toCents(value: DecimalInput): bigint {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) {
    throw new Error("Expected a non-negative decimal with up to 2 decimals.");
  }

  const whole = BigInt(match[1]);
  const fraction = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  return whole * BigInt(100) + fraction;
}

function toSignedCents(value: DecimalInput): bigint {
  const match = /^(-?)(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) {
    throw new Error("Expected a signed decimal with up to 2 decimals.");
  }

  const whole = BigInt(match[2]);
  const fraction = BigInt((match[3] ?? "").padEnd(2, "0") || "0");
  const cents = whole * BigInt(100) + fraction;
  return match[1] === "-" ? -cents : cents;
}

function toTenThousandths(value: DecimalInput): bigint {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,4}))?$/.exec(String(value));
  if (!match) {
    throw new Error("Expected a non-negative decimal with up to 4 decimals.");
  }

  const whole = BigInt(match[1]);
  const fraction = BigInt((match[2] ?? "").padEnd(4, "0") || "0");
  return whole * BigInt(10000) + fraction;
}

function formatCents(value: bigint): string {
  const whole = value / BigInt(100);
  const fraction = (value % BigInt(100)).toString().padStart(2, "0");
  return `${whole}.${fraction}`;
}

function formatSignedCents(value: bigint): string {
  const absoluteValue = value < 0 ? -value : value;
  return `${value < 0 ? "-" : ""}${formatCents(absoluteValue)}`;
}

function formatTenThousandths(value: bigint): string {
  const whole = value / BigInt(10000);
  const fraction = (value % BigInt(10000)).toString().padStart(4, "0");
  const trimmedFraction = fraction.replace(/0+$/, "");
  return `${whole}.${trimmedFraction.padEnd(2, "0")}`;
}

export function formatSalesDetailAmount(value: DecimalInput): string {
  return formatCents(toCents(value));
}

export function formatSignedSalesDetailAmount(value: DecimalInput): string {
  return formatSignedCents(toSignedCents(value));
}

export function formatSalesDetailTotal(value: DecimalInput): string {
  return formatTenThousandths(toTenThousandths(value));
}

export function calculateSalesDetailLineTotal(
  quantity: DecimalInput,
  unitPrice: DecimalInput,
): string {
  return formatTenThousandths(toCents(quantity) * toCents(unitPrice));
}

export function addSalesDetailAmounts(
  first: DecimalInput,
  second: DecimalInput,
): string {
  return formatTenThousandths(
    toTenThousandths(first) + toTenThousandths(second),
  );
}
