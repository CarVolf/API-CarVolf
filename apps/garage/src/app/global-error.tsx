"use client";

/*
 * Last-resort boundary: replaces the root layout, so it carries its own document and styles
 * (global CSS and fonts are not loaded here). Kept self-contained and dependency-free.
 */

const css = `
  :root { color-scheme: light dark; --bg: #f9fafb; --card: #ffffff; --fg: #18181b; --muted: #52525b; --line: #e4e4e7; --primary: #1c70d4; }
  @media (prefers-color-scheme: dark) { :root { --bg: #09090b; --card: #18181b; --fg: #fafafa; --muted: #a1a1aa; --line: #27272a; } }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: var(--bg); color: var(--fg); font: 14px/1.5 ui-sans-serif, system-ui, sans-serif; padding: 24px; box-sizing: border-box; }
  main { width: 100%; max-width: 420px; background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 32px 24px; text-align: center; }
  h1 { font-size: 16px; font-weight: 600; margin: 0 0 4px; }
  p { color: var(--muted); margin: 0 0 16px; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--fg); }
  button { height: 40px; padding: 0 16px; border: 0; border-radius: 8px; background: var(--primary); color: #fff; font: inherit; font-weight: 500; cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
`;

export default function GlobalError({ error, retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  const digest = typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <html lang="en-IN">
      <head>
        <title>CarVolf Garage</title>
        <style>{css}</style>
      </head>
      <body>
        <main role="alert">
          <h1>CarVolf Garage couldn&apos;t load</h1>
          <p>Try again. If it keeps happening, send the reference below to CarVolf support.</p>
          {digest && (
            <p>
              Reference <code>{digest}</code>
            </p>
          )}
          <button type="button" onClick={() => (retry ?? reset ?? (() => window.location.reload()))()}>
            Try Again
          </button>
        </main>
      </body>
    </html>
  );
}
