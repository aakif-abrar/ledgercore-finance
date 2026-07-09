"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, ErrorState, Input, Label } from "@/components/ui";

export function NewClientForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const response = await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form.entries())),
    });

    setPending(false);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ detail: "Could not create the client" }));
      setError(body.detail ?? "Could not create the client");
      return;
    }

    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <div className="mb-6">
        <Button onClick={() => setOpen(true)}>Add client</Button>
      </div>
    );
  }

  return (
    <Card className="mb-6">
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <ErrorState message={error} />
          </div>
        )}
        <div>
          <Label htmlFor="name">Contact name</Label>
          <Input id="name" name="name" required maxLength={160} />
        </div>
        <div>
          <Label htmlFor="companyName">Company</Label>
          <Input id="companyName" name="companyName" maxLength={160} />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" />
        </div>
        <div>
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" name="phone" />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="billingAddress">Billing address</Label>
          <Input id="billingAddress" name="billingAddress" />
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Create client"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
