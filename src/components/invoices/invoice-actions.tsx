"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, ErrorState, Input, Label, Select } from "@/components/ui";

interface Props {
  invoiceId: string;
  status: string;
  balanceDue: string;
  canWrite: boolean;
  canVoid: boolean;
  canRecordPayment: boolean;
}

export function InvoiceActions({ invoiceId, status, balanceDue, canWrite, canVoid, canRecordPayment }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [payingOpen, setPayingOpen] = useState(false);

  async function post(path: string) {
    setPending(true);
    setError(null);
    const response = await fetch(path, { method: "POST" });
    setPending(false);

    if (!response.ok) {
      const body = await response.json().catch(() => ({ detail: "The action failed" }));
      setError(body.detail ?? "The action failed");
      return null;
    }
    router.refresh();
    return response.json().catch(() => null);
  }

  async function duplicate() {
    const draft = await post(`/api/invoices/${invoiceId}/duplicate`);
    if (draft?.id) router.push(`/dashboard/invoices/${draft.id}`);
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const response = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceId,
        amount: form.get("amount"),
        paidAt: form.get("paidAt"),
        method: form.get("method"),
        reference: form.get("reference"),
      }),
    });

    setPending(false);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ detail: "Could not record the payment" }));
      setError(body.detail ?? "Could not record the payment");
      return;
    }

    setPayingOpen(false);
    router.refresh();
  }

  const isVoid = status === "VOID";
  const isDraft = status === "DRAFT";
  const isPaid = status === "PAID";

  return (
    <div className="space-y-4">
      {error && <ErrorState message={error} />}

      <div className="flex flex-wrap gap-2">
        <a href={`/api/invoices/${invoiceId}/pdf`}>
          <Button variant="secondary">Download PDF</Button>
        </a>

        {canWrite && isDraft && (
          <Button onClick={() => post(`/api/invoices/${invoiceId}/send`)} disabled={pending}>
            Mark as sent
          </Button>
        )}

        {canRecordPayment && !isDraft && !isVoid && !isPaid && (
          <Button onClick={() => setPayingOpen((open) => !open)}>{payingOpen ? "Cancel" : "Record payment"}</Button>
        )}

        {canWrite && <Button variant="secondary" onClick={duplicate} disabled={pending}>Duplicate</Button>}

        {canVoid && !isVoid && (
          <Button variant="danger" onClick={() => post(`/api/invoices/${invoiceId}/void`)} disabled={pending}>
            Void
          </Button>
        )}
      </div>

      {payingOpen && (
        <Card>
          <form onSubmit={submitPayment} className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="amount">Amount</Label>
              <Input id="amount" name="amount" inputMode="decimal" defaultValue={balanceDue} required />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Cannot exceed the remaining balance of {balanceDue}.
              </p>
            </div>
            <div>
              <Label htmlFor="paidAt">Paid on</Label>
              <Input
                id="paidAt"
                name="paidAt"
                type="date"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </div>
            <div>
              <Label htmlFor="method">Method</Label>
              <Select id="method" name="method" defaultValue="BANK_TRANSFER">
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="CHEQUE">Cheque</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="reference">Reference</Label>
              <Input id="reference" name="reference" />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={pending}>
                {pending ? "Recording…" : "Record payment"}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
