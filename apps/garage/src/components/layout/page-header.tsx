/**
 * The top bar: page title (`text-2xl font-semibold`) and optional one-line description in a bar across the top
 * of the content surface, with the profile menu pinned to its right by AppShell (the right
 * padding keeps the title clear of it). Page actions sit in a row under the bar, right-aligned,
 * primary action last. Must be the first thing a page renders: the bar's negative margins
 * cancel the content padding so it runs edge to edge.
 */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  /** Text, or text with a status badge (e.g. <><Badge/> · Owner: …</>). */
  description?: React.ReactNode;
  /** Primary action goes last (right-most). */
  actions?: React.ReactNode;
}) {
  return (
    <>
      <div
        data-page-bar
        className="-mx-5 -mt-5 mb-4 border-b border-border bg-card px-5 py-5 pr-16 md:rounded-t-[20px] md:pr-72 lg:pr-[32rem]"
      >
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        {description && <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">{description}</div>}
      </div>
      {actions && <div className="mb-4 flex flex-wrap items-center justify-end gap-2">{actions}</div>}
    </>
  );
}
