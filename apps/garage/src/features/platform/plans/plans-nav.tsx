import { PageHeader } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { TabsRow } from "@/components/layout/tabs-row";

const TABS = [
  { href: "/admin/plans", label: "Catalogue" },
  { href: "/admin/plans/access", label: "Plan Access" },
  { href: "/admin/plans/subscriptions", label: "Subscriptions" },
  { href: "/admin/plans/addons", label: "Add-ons" },
];

/** Shared header and route tabs for the four Plans tabs. */
export function PlansHeader({ description, actions, canEdit }: { description: string; actions?: React.ReactNode; canEdit: boolean }) {
  return (
    <>
      <PageHeader title="Plans" description={canEdit ? description : `${description} Only a Super Admin can change prices, plan access and add-ons.`} />
      <TabsRow actions={actions}>
        <RouteTabs label="Plans" tabs={TABS} className="mb-0" />
      </TabsRow>
    </>
  );
}
