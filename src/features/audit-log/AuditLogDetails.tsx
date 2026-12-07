type AuditLogDetailsProps = {
  oldValues: unknown;
  newValues: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return JSON.stringify(value, null, 2);
}

export default function AuditLogDetails({
  oldValues,
  newValues,
}: AuditLogDetailsProps) {
  const oldRecord = isRecord(oldValues) ? oldValues : {};
  const newRecord = isRecord(newValues) ? newValues : {};
  const fields = Array.from(
    new Set([...Object.keys(oldRecord), ...Object.keys(newRecord)]),
  ).sort();

  return (
    <details className="min-w-[180px]">
      <summary className="cursor-pointer font-semibold text-hope-green-2 underline underline-offset-2">
        Details
      </summary>
      <div className="mt-3 overflow-x-auto rounded-md border border-hope-border bg-white p-3">
        {fields.length === 0 ? (
          <p className="text-sm text-hope-ink/75">No field values recorded.</p>
        ) : (
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead className="bg-hope-sage text-[10px] font-bold tracking-[0.06em] text-hope-forest uppercase">
              <tr>
                <th className="px-3 py-2" scope="col">Field</th>
                <th className="px-3 py-2" scope="col">Old value</th>
                <th className="px-3 py-2" scope="col">New value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hope-border">
              {fields.map((field) => {
                const hasOldValue = Object.prototype.hasOwnProperty.call(
                  oldRecord,
                  field,
                );
                const hasNewValue = Object.prototype.hasOwnProperty.call(
                  newRecord,
                  field,
                );
                const changed =
                  hasOldValue !== hasNewValue ||
                  JSON.stringify(oldRecord[field]) !==
                    JSON.stringify(newRecord[field]);

                return (
                  <tr
                    className={changed ? "bg-hope-gold/10" : ""}
                    key={field}
                  >
                    <th className="px-3 py-2 align-top font-semibold text-hope-forest">
                      <span>{field}</span>
                      {changed ? (
                        <span className="ml-2 inline-flex rounded-full bg-hope-gold/30 px-2 py-0.5 text-[10px] font-semibold text-hope-forest">
                          Changed
                        </span>
                      ) : null}
                    </th>
                    <td className="max-w-[360px] whitespace-pre-wrap break-words px-3 py-2 align-top text-hope-ink">
                      {formatValue(oldRecord[field])}
                    </td>
                    <td className="max-w-[360px] whitespace-pre-wrap break-words px-3 py-2 align-top text-hope-ink">
                      {formatValue(newRecord[field])}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </details>
  );
}
