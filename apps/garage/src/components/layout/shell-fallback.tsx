/** Static placeholder shown while the session streams in. Matches AppShell's footprint. */
export function ShellFallback() {
  return (
    <div className="flex min-h-screen flex-1 bg-ui-sidebar-bg">
      <aside className="hidden w-64 shrink-0 md:block" />
      <main className="flex-1 bg-ui-bg-subtle p-4 md:my-2 md:mr-2 md:rounded-surface md:px-8 md:pt-14">
        <div className="h-8 w-48 animate-pulse rounded-inner bg-ui-bg-component" />
      </main>
    </div>
  );
}
