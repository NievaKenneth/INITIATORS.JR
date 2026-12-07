"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  formatSalesDetailAmount,
  formatSalesDetailTotal,
  formatSignedSalesDetailAmount,
} from "@/lib/sales-detail-money";

export type SalePayment = {
  orno: string;
  paydate: string | null;
  amount: string | null;
};

type PaymentsManagerProps = {
  transno: string;
  payments: SalePayment[];
  salesTotal: string;
  totalPaid: string;
  balance: string;
  paymentStatus: string;
  today: string;
  canRecord: boolean;
};

export default function PaymentsManager({
  transno,
  payments,
  salesTotal,
  totalPaid,
  balance,
  paymentStatus,
  today,
  canRecord,
}: PaymentsManagerProps) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [paydate, setPaydate] = useState(today);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [assignedOrNo, setAssignedOrNo] = useState("");

  const amountIsValid =
    /^\d+(?:\.\d{1,2})?$/.test(amount) &&
    Number(amount) > 0 &&
    Number(amount) <= 99999999.99;

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage("");
    setNotice("");

    try {
      const response = await fetch(`/api/sales/${transno}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paydate, amount }),
      });
      const result = await response.json() as {
        message?: string;
        orno?: unknown;
      };
      if (!response.ok) {
        setErrorMessage(result.message ?? "Unable to record payment.");
        return;
      }
      if (typeof result.orno !== "string" || !/^OR\d{6}$/.test(result.orno)) {
        setErrorMessage("Unable to confirm the recorded payment. Please refresh.");
        return;
      }

      setAssignedOrNo(result.orno);
      setNotice(result.message ?? `Payment ${result.orno} recorded.`);
      setFormOpen(false);
      setAmount("");
      setPaydate(today);
      router.refresh();
    } catch {
      setErrorMessage("Unable to record payment. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function openForm() {
    setAssignedOrNo("");
    setErrorMessage("");
    setNotice("");
    setFormOpen(true);
  }

  return (
    <div>
      {errorMessage ? (
        <p
          className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
          role="alert"
        >
          {errorMessage}
        </p>
      ) : null}
      {notice ? (
        <p
          className="mb-4 rounded-md bg-hope-ivory px-3 py-2 text-sm text-hope-forest"
          role="status"
        >
          {notice}
        </p>
      ) : null}

      <dl className="mb-5 grid gap-4 rounded-lg border border-hope-border bg-hope-ivory/50 p-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold text-hope-ink/70">
            Total sales
          </dt>
          <dd className="mt-1 text-sm font-semibold text-hope-forest">
            {formatSalesDetailAmount(salesTotal)}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-hope-ink/70">
            Total paid
          </dt>
          <dd className="mt-1 text-sm font-semibold text-hope-forest">
            {formatSalesDetailAmount(totalPaid)}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-hope-ink/70">Balance</dt>
          <dd
            className={`mt-1 text-sm font-semibold ${
              paymentStatus === "Overpaid"
                ? "text-red-700"
                : "text-hope-forest"
            }`}
          >
            {formatSignedSalesDetailAmount(balance)}
          </dd>
          <dd className="mt-1 text-xs text-hope-ink/70">{paymentStatus}</dd>
        </div>
      </dl>

      {canRecord && !formOpen ? (
        <button
          className="mb-5 min-h-10 rounded-[6px] bg-hope-forest px-4 text-sm font-semibold text-white hover:bg-hope-green-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
          type="button"
          onClick={openForm}
        >
          Record Payment
        </button>
      ) : null}

      {canRecord && formOpen ? (
        <form
          className="mb-6 grid gap-4 rounded-lg border border-hope-border bg-hope-ivory/50 p-4 sm:grid-cols-2"
          onSubmit={recordPayment}
        >
          <label className="block text-sm font-medium text-hope-forest">
            OR No
            <input
              className="mt-1 min-h-10 w-full rounded-md border border-hope-border bg-hope-ivory px-3 text-sm text-hope-ink"
              type="text"
              value={assignedOrNo || "Assigned when saved"}
              readOnly
            />
            <span className="mt-1 block text-xs font-normal text-hope-ink/70">
              The server assigns the receipt number when the payment is saved.
            </span>
          </label>
          <label className="block text-sm font-medium text-hope-forest">
            Payment date
            <input
              className="mt-1 min-h-10 w-full rounded-md border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
              type="date"
              value={paydate}
              onChange={(event) => setPaydate(event.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label className="block text-sm font-medium text-hope-forest">
            Amount
            <input
              className="mt-1 min-h-10 w-full rounded-md border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
              disabled={busy}
            />
          </label>
          <div className="flex items-end gap-3">
            <button
              className="min-h-10 rounded-md bg-hope-forest px-4 text-sm font-semibold text-white hover:bg-hope-green-2 disabled:cursor-not-allowed disabled:opacity-60"
              type="submit"
              disabled={busy || !paydate || !amountIsValid}
            >
              {busy ? "Saving..." : "Save Payment"}
            </button>
            <button
              className="min-h-10 rounded-md border border-hope-border bg-white px-4 text-sm font-semibold text-hope-forest hover:bg-hope-ivory disabled:opacity-60"
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-hope-border text-xs font-semibold tracking-wide text-hope-ink/70 uppercase">
              <th className="px-3 py-3" scope="col">OR No</th>
              <th className="px-3 py-3" scope="col">Payment date</th>
              <th className="px-3 py-3" scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 ? (
              <tr>
                <td
                  className="px-3 py-6 text-center text-hope-ink/70"
                  colSpan={3}
                >
                  No payments recorded yet.
                </td>
              </tr>
            ) : (
              payments.map((payment) => (
                <tr className="border-b border-hope-border/70" key={payment.orno}>
                  <td className="px-3 py-3 font-medium text-hope-forest">
                    {payment.orno}
                  </td>
                  <td className="px-3 py-3">{payment.paydate ?? "—"}</td>
                  <td className="px-3 py-3">
                    {payment.amount === null
                      ? "—"
                      : formatSalesDetailAmount(payment.amount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-hope-border font-semibold text-hope-forest">
              <td className="px-3 py-4" colSpan={2}>Total paid so far</td>
              <td className="px-3 py-4">
                {formatSalesDetailTotal(totalPaid)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
