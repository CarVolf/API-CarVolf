/**
 * The top bar: page title (`h1-core`) and optional one-line description in a bar across the top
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
        className="-mx-4 -mt-4 mb-6 hairline-b border-ui-border-base bg-ui-bg-base px-4 py-4 pr-16 md:-mx-8 md:-mt-7 md:rounded-t-surface md:px-8 md:pr-72 lg:pr-[32rem]"
      >
        <h1 className="h1-core text-ui-fg-base">{title}</h1>
        {description && <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 txt-small text-ui-fg-subtle">{description}</div>}
      </div>
      {actions && <div className="mb-6 flex flex-wrap items-center justify-end gap-2">{actions}</div>}
    </>
  );
}
