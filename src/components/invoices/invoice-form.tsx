"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Button, Card, ErrorState, Input, Label, Select } from "@/components/ui";
import { computeInvoiceTotals, formatMoney, MoneyError } from "@/lib/money";

interface ClientOption {
  id: string;
  name: string;
  companyName: string | null;
}

interface LineItem {
  key: number;
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

const emptyLine = (key: number): LineItem => ({ key, description: "", quantity: "1", unitPrice: "0.00", taxRate: "0" });

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export function InvoiceForm({ clients, currency }: { clients: ClientOption[]; currency: string }) {
  const router = useRouter();
  const [items, setItems] = useState<LineItem[]>([emptyLine(0)]);
  const [discount, setDiscount] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  /**
   * A live preview only. The server recomputes these totals from the same
   * module before anything is written, so a tampered payload cannot set them.
   */
  const preview = useMemo(() => {
    try {
      const totals = computeInvoiceTotals(
        items.map((item) => ({
          quantity: item.quantity || "0",
          unitPrice: item.unitPrice || "0",
          taxRate: item.taxRate || "0",
        })),
        discount || "0",
      );
      return { totals, error: null as string | null };
    } catch (caught) {
      return { totals: null, error: caught instanceof MoneyError ? caught.message : "Check the line item values" };
    }
  }, [items, discount]);

  function updateItem(key: number, field: keyof Omit<LineItem, "key">, value: string) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, [field]: value } : item)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const response = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: form.get("clientId"),
        issueDate: form.get("issueDate"),
        dueDate: form.get("dueDate"),
        discountAmount: discount || "0",
        notes: form.get("notes"),
        terms: form.get("terms"),
        items: items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          taxRate: item.taxRate || "0",
        })),
      }),
    });

    setPending(false);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ detail: "Could not create the invoice" }));
      setError(body.detail ?? "Could not create the invoice");
      return;
    }

    const invoice = await response.json();
    router.push(`/dashboard/invoices/${invoice.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && <ErrorState message={error} />}

      <Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="clientId">Client</Label>
            <Select id="clientId" name="clientId" required>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.companyName ?? client.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="issueDate">Issue date</Label>
            <Input id="issueDate" name="issueDate" type="date" required defaultValue={today()} />
          </div>
          <div>
            <Label htmlFor="dueDate">Due date</Label>
            <Input id="dueDate" name="dueDate" type="date" required defaultValue={inDays(14)} />
          </div>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Line items
          </h2>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setItems((current) => [...current, emptyLine(Date.now())])}
          >
            Add line
          </Button>
        </div>

        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.key} className="grid gap-2 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <Input
                  aria-label="Description"
                  placeholder="Description"
                  value={item.description}
                  onChange={(event) => updateItem(item.key, "description", event.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  aria-label="Quantity"
                  placeholder="Qty"
                  inputMode="decimal"
                  value={item.quantity}
                  onChange={(event) => updateItem(item.key, "quantity", event.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  aria-label="Unit price"
                  placeholder="Unit price"
                  inputMode="decimal"
                  value={item.unitPrice}
                  onChange={(event) => updateItem(item.key, "unitPrice", event.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  aria-label="Tax rate percent"
                  placeholder="Tax %"
                  inputMode="decimal"
                  value={item.taxRate}
                  onChange={(event) => updateItem(item.key, "taxRate", event.target.value)}
                />
              </div>
              <div className="sm:col-span-1">
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={items.length === 1}
                  onClick={() => setItems((current) => current.filter((line) => line.key !== item.key))}
                >
                  ×
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="discountAmount">Discount (fixed amount)</Label>
            <Input
              id="discountAmount"
              inputMode="decimal"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
            <Label htmlFor="notes">Notes</Label>
            <Input id="notes" name="notes" maxLength={2000} />
            <Label htmlFor="terms">Terms</Label>
            <Input id="terms" name="terms" maxLength={2000} />
          </div>

          <div className="rounded-md bg-slate-50 p-4 text-sm dark:bg-slate-800">
            {preview.error ? (
              <ErrorState message={preview.error} />
            ) : (
              <dl className="space-y-1">
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Subtotal</dt>
                  <dd>{formatMoney(preview.totals!.subtotal, currency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Discount</dt>
                  <dd>-{formatMoney(preview.totals!.discountAmount, currency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Tax</dt>
                  <dd>{formatMoney(preview.totals!.taxAmount, currency)}</dd>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold dark:border-slate-700">
                  <dt>Total</dt>
                  <dd>{formatMoney(preview.totals!.totalAmount, currency)}</dd>
                </div>
              </dl>
            )}
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              This preview is recomputed on the server before the invoice is saved.
            </p>
          </div>
        </div>
      </Card>

      <Button type="submit" disabled={pending || preview.error !== null}>
        {pending ? "Creating…" : "Create draft invoice"}
      </Button>
    </form>
  );
}
