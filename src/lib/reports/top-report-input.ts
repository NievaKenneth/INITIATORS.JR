export type ReportSearchParam = string | string[] | undefined;

export type TopReportSearchParams = {
  from?: ReportSearchParam;
  to?: ReportSearchParam;
  topN?: ReportSearchParam;
};

export type ParsedTopReportInput = {
  fromDate: string | null;
  toDate: string | null;
  topN: number;
  inputFrom: string;
  inputTo: string;
  inputTopN: string;
  errors: string[];
};

function getSingleValue(
  value: ReportSearchParam,
  label: string,
  errors: string[],
): string {
  if (Array.isArray(value)) {
    errors.push(`${label} must be provided only once.`);
    return value[0] ?? "";
  }

  return value ?? "";
}

function parseDate(value: string, label: string, errors: string[]) {
  if (value === "") {
    return null;
  }

  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.getUTCFullYear() < 1 ||
    parsedDate.toISOString().slice(0, 10) !== value
  ) {
    errors.push(`${label} must be a valid date.`);
    return null;
  }

  return value;
}

export function parseTopReportInput(
  params: TopReportSearchParams,
): ParsedTopReportInput {
  const errors: string[] = [];
  const inputFrom = getSingleValue(params.from, "From date", errors);
  const inputTo = getSingleValue(params.to, "To date", errors);
  const inputTopN = getSingleValue(params.topN, "Top N", errors);
  const fromDate = parseDate(inputFrom, "From date", errors);
  const toDate = parseDate(inputTo, "To date", errors);
  const topNValue = inputTopN === "" ? "10" : inputTopN;
  const topN = Number(topNValue);

  if (
    !/^\d+$/.test(topNValue) ||
    !Number.isInteger(topN) ||
    topN < 1 ||
    topN > 100
  ) {
    errors.push("Top N must be a whole number from 1 to 100.");
  }
  if (fromDate && toDate && fromDate > toDate) {
    errors.push("From date must be on or before To date.");
  }

  return {
    fromDate,
    toDate,
    topN: Number.isInteger(topN) && topN >= 1 && topN <= 100 ? topN : 10,
    inputFrom,
    inputTo,
    inputTopN: topNValue,
    errors,
  };
}
