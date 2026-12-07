import type { ParsedTopReportInput } from "@/lib/reports/top-report-input";

export default function TopReportFilters({
  action,
  filters,
}: {
  action: string;
  filters: ParsedTopReportInput;
}) {
  return (
    <form
      action={action}
      className="print-hide mb-5 flex flex-wrap items-end gap-4 rounded-[10px] border border-hope-border bg-white p-5 shadow-[0_2px_10px_rgb(20_45_39_/_5%)]"
      method="get"
    >
      <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
        From date
        <input
          className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
          defaultValue={filters.inputFrom}
          name="from"
          type="date"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
        To date
        <input
          className="min-h-10 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
          defaultValue={filters.inputTo}
          name="to"
          type="date"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-hope-forest">
        Top N
        <input
          className="min-h-10 w-28 rounded-[6px] border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
          defaultValue={filters.inputTopN}
          max={100}
          min={1}
          name="topN"
          step={1}
          type="number"
        />
      </label>
      <button
        className="min-h-10 rounded-[6px] bg-hope-green-2 px-4 text-sm font-semibold text-white hover:bg-hope-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
        type="submit"
      >
        Run report
      </button>
    </form>
  );
}
