"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, ErrorState, Input, Label } from "@/components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        password: form.get("password"),
        organizationName: form.get("organizationName"),
      }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({ detail: "Unable to create the workspace" }));
      setError(body.detail ?? "Unable to create the workspace");
      setPending(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">Create your workspace</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        The account that creates an organization becomes its owner.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        {error && <ErrorState message={error} />}
        <div>
          <Label htmlFor="name">Your name</Label>
          <Input id="name" name="name" required maxLength={160} />
        </div>
        <div>
          <Label htmlFor="organizationName">Organization name</Label>
          <Input id="organizationName" name="organizationName" required maxLength={160} />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">At least 10 characters.</p>
        </div>
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Creating…" : "Create workspace"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-teal-600 hover:underline dark:text-teal-400">
          Sign in
        </Link>
      </p>
    </main>
  );
}
