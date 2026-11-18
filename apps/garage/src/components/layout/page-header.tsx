/**
 * Page title (top-left, `h1-core`), optional one-line description, actions on the right.
 * The title always sits at the top: actions are top-aligned and pulled up 4px so a 40px
 * button row centres on the 32px title line instead of pushing the title down.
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
    // From md up the title block shrinks (its description wraps) so actions stay beside the title.
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4 md:flex-nowrap">
      <div className="min-w-0 md:flex-1">
        <h1 className="h1-core text-ui-fg-base">{title}</h1>
        {description && <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 txt-small text-ui-fg-subtle">{description}</div>}
      </div>
      {actions && <div className="-my-1 ml-auto flex flex-wrap items-center justify-end gap-2 md:max-w-[60%] md:shrink-0">{actions}</div>}
    </div>
  );
}
