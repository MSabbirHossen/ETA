"use client";

// Shown when the root layout itself fails, so it cannot rely on styles or translations
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, padding: '15vh 24px', color: '#071324', background: '#F3F6FA' }}>
        <main style={{ maxWidth: 480, margin: '0 auto' }}>
          <h1>This page could not be shown</h1>
          <p>Your saved work is not affected. Try again in a moment.</p>
          <button
            type="button"
            onClick={reset}
            style={{ padding: '12px 20px', border: 0, borderRadius: 8, background: '#0752B5', color: '#fff', font: 'inherit' }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
