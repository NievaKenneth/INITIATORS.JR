export type AuditLogSearchParam = string | string[] | undefined;

export type AuditLogSearchParams = {
  table?: AuditLogSearchParam;
  action?: AuditLogSearchParam;
  user?: AuditLogSearchParam;
  recordKey?: AuditLogSearchParam;
  from?: AuditLogSearchParam;
  to?: AuditLogSearchParam;
  page?: AuditLogSearchParam;
};

export const auditLogTables = [
  "employee",
  "department",
  "job",
  "jobhistory",
  "customer",
  "sales",
  "salesdetail",
  "product",
  "payment",
  "pricehist",
  "user_permission",
] as const;

export const auditLogActions = [
  "ADD",
  "EDIT",
  "DELETE",
  "RESTORE",
] as const;

export const auditLogPageSize = 25;

export type AuditLogTable = (typeof auditLogTables)[number];
export type AuditLogAction = (typeof auditLogActions)[number];

export type ParsedAuditLogInput = {
  tableName: AuditLogTable | null;
  action: AuditLogAction | null;
  actionBy: string | null;
  recordKey: string | null;
  fromDate: string | null;
  toDate: string | null;
  page: number;
  inputTable: string;
  inputAction: string;
  inputUser: string;
  inputRecordKey: string;
  inputFrom: string;
  inputTo: string;
  errors: string[];
};

function getSingleValue(
  value: AuditLogSearchParam,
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

export function parseAuditLogInput(
  params: AuditLogSearchParams,
): ParsedAuditLogInput {
  const errors: string[] = [];
  const inputTable = getSingleValue(params.table, "Table", errors);
  const inputAction = getSingleValue(params.action, "Action", errors);
  const inputUser = getSingleValue(params.user, "User", errors);
  const inputRecordKey = getSingleValue(params.recordKey, "Record key", errors);
  const inputFrom = getSingleValue(params.from, "From date", errors);
  const inputTo = getSingleValue(params.to, "To date", errors);
  const inputPage = getSingleValue(params.page, "Page", errors);
  const tableValue = inputTable.trim().toLowerCase();
  const actionValue = inputAction.trim().toUpperCase();
  const actionBy = inputUser.trim();
  const recordKey = inputRecordKey.trim();
  const tableName = tableValue === ""
    ? null
    : auditLogTables.find((table) => table === tableValue) ?? null;
  const action = actionValue === ""
    ? null
    : auditLogActions.find((item) => item === actionValue) ?? null;
  const fromDate = parseDate(inputFrom, "From date", errors);
  const toDate = parseDate(inputTo, "To date", errors);
  const pageValue = inputPage === "" ? "1" : inputPage;
  const pageNumber = Number(pageValue);
  const maxPage = Math.floor(2147483647 / auditLogPageSize);

  if (tableValue !== "" && tableName === null) {
    errors.push("Table must be selected from the available audit tables.");
  }
  if (actionValue !== "" && action === null) {
    errors.push("Action must be ADD, EDIT, DELETE, or RESTORE.");
  }
  if (actionBy.length > 50) {
    errors.push("User filter must be 50 characters or fewer.");
  }
  if (recordKey.length > 60) {
    errors.push("Record key filter must be 60 characters or fewer.");
  }
  if (
    !/^\d+$/.test(pageValue) ||
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    pageNumber > maxPage
  ) {
    errors.push("Page must be a positive whole number.");
  }
  if (fromDate && toDate && fromDate > toDate) {
    errors.push("From date must be on or before To date.");
  }

  return {
    tableName,
    action,
    actionBy: actionBy || null,
    recordKey: recordKey || null,
    fromDate,
    toDate,
    page: Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= maxPage
      ? pageNumber
      : 1,
    inputTable,
    inputAction,
    inputUser,
    inputRecordKey,
    inputFrom,
    inputTo,
    errors,
  };
}
