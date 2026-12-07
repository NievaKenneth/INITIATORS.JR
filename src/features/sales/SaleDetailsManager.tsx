"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  calculateSalesDetailLineTotal,
  formatSalesDetailAmount,
  formatSalesDetailTotal,
} from "@/lib/sales-detail-money";

export type SaleDetailLine = {
  prodcode: string;
  description: string;
  unit: string;
  quantity: string;
  unitprice: string;
  lineTotal: string;
};

export type PricedSaleProduct = {
  prodcode: string;
  description: string;
  unit: string;
  unitprice: string;
};

type SaleDetailsManagerProps = {
  transno: string;
  lines: SaleDetailLine[];
  products: PricedSaleProduct[];
  saleTotal: string;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

export default function SaleDetailsManager({
  transno,
  lines,
  products,
  saleTotal,
  canAdd,
  canEdit,
  canDelete,
}: SaleDetailsManagerProps) {
  const router = useRouter();
  const [prodcode, setProdcode] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [editingProdcode, setEditingProdcode] = useState<string | null>(null);
  const [editQuantity, setEditQuantity] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  const selectedProduct = products.find((product) => product.prodcode === prodcode);
  const parsedQuantity = Number(quantity);
  const canPreview =
    selectedProduct !== undefined &&
    /^\d+(?:\.\d{1,2})?$/.test(quantity) &&
    parsedQuantity > 0 &&
    parsedQuantity <= 99999999.99;
  const previewTotal = canPreview
    ? calculateSalesDetailLineTotal(quantity, selectedProduct.unitprice)
    : null;
  const hasActions = canEdit || canDelete;

  async function submit(
    event: FormEvent<HTMLFormElement>,
    url: string,
    method: "POST" | "PATCH",
    requestQuantity: string,
    requestProdcode?: string,
  ) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage("");
    setNotice("");

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(requestProdcode ? { prodcode: requestProdcode } : {}),
          quantity: requestQuantity,
        }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) {
        setErrorMessage(result.message ?? "Unable to save this sale detail.");
        return false;
      }

      setNotice(result.message ?? "Sale detail saved.");
      router.refresh();
      return true;
    } catch {
      setErrorMessage("Unable to save this sale detail. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addLine(event: FormEvent<HTMLFormElement>) {
    const saved = await submit(
      event,
      `/api/sales/${transno}/details`,
      "POST",
      quantity,
      prodcode,
    );
    if (saved) {
      setProdcode("");
      setQuantity("1");
    }
  }

  async function editLine(
    event: FormEvent<HTMLFormElement>,
    lineProdcode: string,
  ) {
    const saved = await submit(
      event,
      `/api/sales/${transno}/details/${lineProdcode}`,
      "PATCH",
      editQuantity,
    );
    if (saved) {
      setEditingProdcode(null);
      setEditQuantity("");
    }
  }

  async function deleteLine(lineProdcode: string) {
    if (!window.confirm(`Delete ${lineProdcode} from this sale?`)) {
      return;
    }

    setBusy(true);
    setErrorMessage("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/sales/${transno}/details/${lineProdcode}`,
        { method: "DELETE" },
      );
      const result = await response.json() as { message?: string };
      if (!response.ok) {
        setErrorMessage(result.message ?? "Unable to delete this sale detail.");
        return;
      }

      setNotice(result.message ?? "Sale detail deleted.");
      router.refresh();
    } catch {
      setErrorMessage("Unable to delete this sale detail. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {errorMessage ? (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {errorMessage}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-hope-ivory px-3 py-2 text-sm text-hope-forest">
          {notice}
        </p>
      ) : null}

      {canAdd ? (
        <form
          className="mb-6 grid gap-4 rounded-lg border border-hope-border bg-hope-ivory/50 p-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end"
          onSubmit={addLine}
        >
          <label className="block text-sm font-medium text-hope-forest">
            Product
            <select
              className="mt-1 min-h-10 w-full rounded-md border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
              value={prodcode}
              onChange={(event) => setProdcode(event.target.value)}
              required
              disabled={busy || products.length === 0}
            >
              <option value="">Select a product</option>
              {products.map((product) => (
                <option key={product.prodcode} value={product.prodcode}>
                  {product.prodcode} - {product.description}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-hope-forest">
            Quantity
            <input
              className="mt-1 min-h-10 w-full rounded-md border border-hope-border bg-white px-3 text-sm text-hope-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hope-green-2"
              type="number"
              min="0.01"
              max="99999999.99"
              step="0.01"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
              disabled={busy}
            />
          </label>
          <button
            className="min-h-10 rounded-md bg-hope-forest px-4 text-sm font-semibold text-white hover:bg-hope-green-2 disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={busy || !selectedProduct || !canPreview}
          >
            {busy ? "Saving..." : "Add line"}
          </button>
          {selectedProduct && canPreview ? (
            <p className="text-sm text-hope-ink/80 sm:col-span-3">
              Unit price as of sale date:{" "}
              {formatSalesDetailAmount(selectedProduct.unitprice)} · Line total:{" "}
              {previewTotal}
            </p>
          ) : null}
          {products.length === 0 ? (
            <p className="text-sm text-hope-ink/70 sm:col-span-3">
              No active products have a price for this sale date.
            </p>
          ) : null}
        </form>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-hope-border text-xs font-semibold tracking-wide text-hope-ink/70 uppercase">
              <th className="px-3 py-3">Product code</th>
              <th className="px-3 py-3">Description</th>
              <th className="px-3 py-3">Unit</th>
              <th className="px-3 py-3">Quantity</th>
              <th className="px-3 py-3">Unit price (as of sale date)</th>
              <th className="px-3 py-3">Line total</th>
              {hasActions ? <th className="px-3 py-3">Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td
                  className="px-3 py-6 text-center text-hope-ink/70"
                  colSpan={hasActions ? 7 : 6}
                >
                  No sale details yet.
                </td>
              </tr>
            ) : (
              lines.map((line) => (
                <tr
                  className="border-b border-hope-border/70"
                  key={line.prodcode}
                >
                  <td className="px-3 py-3 font-medium text-hope-forest">{line.prodcode}</td>
                  <td className="px-3 py-3">{line.description}</td>
                  <td className="px-3 py-3">{line.unit}</td>
                  <td className="px-3 py-3">
                    {editingProdcode === line.prodcode ? (
                      <form
                        className="flex items-center gap-2"
                        onSubmit={(event) => editLine(event, line.prodcode)}
                      >
                        <input
                          className="min-h-9 w-28 rounded-md border border-hope-border px-2 text-sm"
                          type="number"
                          min="0.01"
                          max="99999999.99"
                          step="0.01"
                          value={editQuantity}
                          onChange={(event) => setEditQuantity(event.target.value)}
                          required
                          disabled={busy}
                          aria-label={`Quantity for ${line.prodcode}`}
                        />
                        <button
                          className="text-xs font-semibold text-hope-forest underline disabled:opacity-60"
                          type="submit"
                          disabled={busy}
                        >
                          Save
                        </button>
                        <button
                          className="text-xs text-hope-ink/70 underline"
                          type="button"
                          onClick={() => setEditingProdcode(null)}
                          disabled={busy}
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      formatSalesDetailAmount(line.quantity)
                    )}
                  </td>
                  <td className="px-3 py-3">{formatSalesDetailAmount(line.unitprice)}</td>
                  <td className="px-3 py-3 font-medium">
                    {formatSalesDetailTotal(line.lineTotal)}
                  </td>
                  {hasActions ? (
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        {canEdit ? (
                          <button
                            className="text-xs font-semibold text-hope-forest underline disabled:opacity-60"
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingProdcode(line.prodcode);
                              setEditQuantity(String(line.quantity));
                              setErrorMessage("");
                              setNotice("");
                            }}
                          >
                            Edit
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            className="text-xs font-semibold text-red-700 underline disabled:opacity-60"
                            type="button"
                            disabled={busy}
                            onClick={() => deleteLine(line.prodcode)}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-hope-border font-semibold text-hope-forest">
              <td className="px-3 py-4" colSpan={5}>
                Sale total
              </td>
              <td className="px-3 py-4">{formatSalesDetailTotal(saleTotal)}</td>
              {hasActions ? <td /> : null}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
