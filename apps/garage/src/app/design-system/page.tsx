import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Search, Plus, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldsDemo } from "./fields-demo";
import { PageHeader } from "@/components/layout/page-header";
import { workOrderStatus, stockStatus, invoiceStatus } from "@/config/status";
import { formatINR, formatKm } from "@/lib/format";

export const metadata: Metadata = { title: "Design System" };

// Development reference for docs/design/design-system.md. Not served in production.
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const swatches = [
    ["bg-ui-bg-base", "bg-base"],
    ["bg-ui-bg-subtle", "bg-subtle"],
    ["bg-ui-bg-component", "bg-component"],
    ["bg-ui-bg-highlight", "bg-highlight"],
    ["bg-ui-brand", "brand"],
    ["bg-ui-bg-interactive", "bg-interactive"],
    ["bg-ui-fg-base", "fg-base"],
    ["bg-ui-fg-subtle", "fg-subtle"],
    ["bg-ui-fg-muted", "fg-muted"],
    ["bg-ui-fg-icon", "fg-icon"],
    ["bg-ui-border-base", "border-base"],
    ["bg-ui-border-strong", "border-strong"],
  ];
  const jobs = [
    { id: "CVG001_0142", customer: "Priya Mehta", vehicle: "Hyundai Creta SX", reg: "RJ-14-CB-7781", km: 42310, amount: 11623, status: workOrderStatus.in_progress },
    { id: "CVG001_0141", customer: "Karan Singh", vehicle: "Tata Nexon EV", reg: "RJ-14-EV-2210", km: 18240, amount: 5192, status: workOrderStatus.awaiting_parts },
    { id: "CVG001_0139", customer: "Meera Rao", vehicle: "Maruti Baleno", reg: "RJ-14-AB-3310", km: 61002, amount: 0, status: workOrderStatus.rwr },
    { id: "CVG001_0138", customer: "Rohit Sharma", vehicle: "Maruti Swift ZXI", reg: "RJ-14-CA-1234", km: 42388, amount: 8950, status: workOrderStatus.awaiting_qc },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl p-6 md:p-10">
      <PageHeader
        title="Design System"
        description="CarVolf identity on Ghost-UI foundations, Medusa UI structure. Spec: docs/design/design-system.md"
        actions={
          <>
            <Button variant="secondary">Export</Button>
            <Button>
              <Plus />
              New Check-In
            </Button>
          </>
        }
      />

      <section className="mb-10">
        <h2 className="mb-3 h2-core">Colour</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {swatches.map(([cls, name]) => (
            <div key={name} className="txt-compact-xsmall text-ui-fg-subtle">
              <div className={`mb-1.5 h-12 rounded-inner hairline border-ui-border-base ${cls}`} />
              {name}
            </div>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 h2-core">Type</h2>
        <div className="space-y-2">
          <p className="h1-core">h1-core · Service Orders</p>
          <p className="h2-core">h2-core · Customer & Vehicle</p>
          <p className="h3-core">h3-core · Payment Summary</p>
          <p className="txt-compact-medium">txt-compact-medium · Body text in forms and panels.</p>
          <p className="txt-compact-small text-ui-fg-subtle">txt-compact-small · Table cells, secondary text.</p>
          <p className="txt-compact-xsmall text-ui-fg-muted">txt-compact-xsmall · Meta, timestamps.</p>
          <p className="txt-compact-medium txt-numeric">txt-numeric · {formatINR(1234567.5)} · {formatKm(42310)}</p>
          <p className="font-mono txt-compact-small">font-mono · CVG001_0142 · BP-SW-1102</p>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 h2-core">Actions</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button>Create Estimate</Button>
          <Button variant="secondary">Save as Draft</Button>
          <Button variant="inverted">Print</Button>
          <Button variant="transparent">Cancel</Button>
          <Button variant="danger">Void Invoice</Button>
          <Button variant="link">View Invoice</Button>
          <Button size="small" variant="secondary">Small</Button>
          <Button size="large">Large</Button>
          <Button size="icon" variant="secondary" aria-label="Add service">
            <Wrench />
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className="mb-10 grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="ds-reg">Registration Number</Label>
          <Input id="ds-reg" placeholder="RJ-14-CB-7781" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ds-search">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ui-fg-icon" />
            <Input id="ds-search" className="pl-9" placeholder="Job, customer, vehicle…" />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ds-err">Mobile</Label>
          <Input id="ds-err" aria-invalid defaultValue="98290" />
          <p className="txt-compact-xsmall text-ui-fg-error">Enter a 10-digit mobile number.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ds-dis">Garage Code</Label>
          <Input id="ds-dis" disabled defaultValue="CVG001" />
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 h2-core">Select, Search and Date</h2>
        <FieldsDemo />
      </section>

      <section className="mb-10">
        <h2 className="mb-3 h2-core">Status Tags</h2>
        <div className="flex flex-wrap gap-2">
          {[...Object.values(workOrderStatus), ...Object.values(invoiceStatus), ...Object.values(stockStatus)].map((s) => (
            <Badge key={s.label} color={s.color}>
              {s.label}
            </Badge>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <Card className="gap-0 py-0">
          <CardHeader className="hairline-b border-ui-border-base py-4">
            <CardTitle>Service Orders</CardTitle>
            <CardDescription>4 active · 1 awaiting parts</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0">
            <table className="w-full txt-compact-small">
              <thead className="text-left text-ui-fg-subtle">
                <tr className="hairline-b border-ui-border-base">
                  <th className="px-4 py-2.5 txt-compact-small-plus">Job ID</th>
                  <th className="px-4 py-2.5 txt-compact-small-plus">Customer & Vehicle</th>
                  <th className="px-4 py-2.5 text-right txt-compact-small-plus">Odometer</th>
                  <th className="px-4 py-2.5 text-right txt-compact-small-plus">Amount</th>
                  <th className="px-4 py-2.5 txt-compact-small-plus">Status</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="hairline-b border-ui-border-base last:border-0 hover:bg-ui-bg-base-hover">
                    <td className="px-4 py-2.5 font-mono">{j.id}</td>
                    <td className="px-4 py-2.5">
                      <div className="txt-compact-small-plus">{j.customer}</div>
                      <div className="txt-compact-xsmall text-ui-fg-muted">
                        {j.vehicle} · <span className="font-mono">{j.reg}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right txt-numeric">{formatKm(j.km)}</td>
                    <td className="px-4 py-2.5 text-right txt-numeric">{j.amount ? formatINR(j.amount) : "—"}</td>
                    <td className="px-4 py-2.5">
                      <Badge color={j.status.color}>{j.status.label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
