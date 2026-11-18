/** Label/value pairs for detail panels. Empty values show an em dash. */
export function DetailList({ items, columns = 2 }: { items: [label: string, value: React.ReactNode][]; columns?: 1 | 2 | 3 }) {
  const grid = columns === 1 ? "" : columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3";
  return (
    <dl className={`grid gap-x-6 gap-y-4 ${grid}`}>
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="txt-compact-xsmall text-ui-fg-muted">{label}</dt>
          <dd className="mt-0.5 truncate txt-compact-small text-ui-fg-base">{value || value === 0 ? value : "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
