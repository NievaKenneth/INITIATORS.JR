"use client";

export default function PrintButton() {
  return (
    <button
      className="min-h-10 rounded-[6px] bg-hope-forest px-4 text-sm font-semibold text-white hover:bg-hope-green-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
      type="button"
      onClick={() => window.print()}
    >
      Print / Save as PDF
    </button>
  );
}
