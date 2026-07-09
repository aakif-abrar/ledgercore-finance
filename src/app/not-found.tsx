import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        The page you requested does not exist or has been moved.
      </p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-teal-600 hover:underline dark:text-teal-400">
        Return home
      </Link>
    </main>
  );
}
