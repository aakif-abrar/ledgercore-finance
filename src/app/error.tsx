"use client";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">Something went wrong</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{error.message}</p>
      <button
        onClick={reset}
        className="mt-6 rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
      >
        Try again
      </button>
    </main>
  );
}
