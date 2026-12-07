"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en-IN">
      <body className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 text-neutral-900 antialiased">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-sm">
          <h2 className="text-lg font-semibold">Application error</h2>
          <p className="mt-2 text-sm text-neutral-600">
            We hit an unexpected issue loading the platform. Please try again.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-5 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            Reload page
          </button>
        </div>
      </body>
    </html>
  );
}
