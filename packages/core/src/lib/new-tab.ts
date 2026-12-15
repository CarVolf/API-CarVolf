/**
 * Links that open in a new browser tab, so the person keeps their place (docs/design/design-system.md
 * → Links and new tabs):
 *   - documents: print views, receipts, reports, QR stickers, gate passes;
 *   - links from one screen to a record in another section (View Invoice from delivery, the
 *     customer or vehicle on a job, the job card from QC, a purchase order from a part).
 * Same tab: the sidebar, page tabs, Back, a list's own rows, and moving a workflow forward
 * (Start Inspection, Create Job Card, the page a save lands on).
 *
 *   <Link href={…} {...NEW_TAB}>   or   openInNewTab(url) from an event handler.
 */
export const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" } as const;

export function openInNewTab(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}
