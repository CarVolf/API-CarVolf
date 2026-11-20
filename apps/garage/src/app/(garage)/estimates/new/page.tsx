import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { CLOSED_STAGES } from "@/features/jobs/service";
import { getJobSummary } from "@/features/jobs/queries";
import { JobStrip } from "@/features/jobs/job-strip";
import { EstimateForm } from "@/features/estimates/estimate-form";
import { blankEstimateInput } from "@/features/estimates/form-defaults";
import { JobPicker } from "@/features/estimates/job-picker";
import { currentEstimateForJob, estimateFormOptions, issuerGstin, openJobsForEstimate } from "@/features/estimates/queries";
import { isInterState } from "@/features/estimates/schemas";
import { getDocumentSettings } from "@/features/settings/settings-store";
import { jobStage } from "@/config/status";
import { can } from "@/lib/access";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Create Estimate" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** ?job=<jobId> (from Check-In "Send to Estimate") opens the builder; without it, pick an open job. */
export default async function NewEstimatePage({ searchParams }: Props) {
  const ctx = await requireModule("estimates", "create");
  const sp = await searchParams;
  const jobId = typeof sp.job === "string" ? sp.job : undefined;

  if (!jobId) {
    const jobs = await openJobsForEstimate();
    return (
      <>
        <PageHeader back="/estimates" title="Create Estimate" description={`Choose the visit to quote for. Open jobs at ${ctx.branch.name}, newest first.`} />
        <JobPicker jobs={jobs} branchName={ctx.branch.name} canCheckIn={can(ctx.access, "check_in", "create")} />
      </>
    );
  }

  if (!/^[0-9a-f-]{36}$/i.test(jobId)) notFound();
  const existing = await currentEstimateForJob(jobId);
  if (existing) redirect(`/estimates/${existing}`);
  const job = await getJobSummary(ctx.garage.id, jobId);
  if (!job) notFound();
  if (CLOSED_STAGES.includes(job.stage)) {
    const jobs = await openJobsForEstimate();
    return (
      <>
        <PageHeader back="/estimates" title="Create Estimate" description={`${job.jobNumber} is ${jobStage[job.stage].label.toLowerCase()}, so it can't get an estimate. Choose an open job.`} />
        <JobPicker jobs={jobs} branchName={ctx.branch.name} canCheckIn={can(ctx.access, "check_in", "create")} />
      </>
    );
  }

  const [options, gstin, settings] = await Promise.all([estimateFormOptions(job.branchId), issuerGstin(job.branchId), getDocumentSettings(ctx.garage.id)]);

  return (
    <>
      <PageHeader back="/estimates" title="Create Estimate" description="The estimate number is assigned when you first save." />
      <div className="mb-4">
        <JobStrip job={job} />
      </div>
      <EstimateForm
        jobId={job.id}
        defaults={blankEstimateInput(options)}
        options={options}
        interState={isInterState(job.customer.gstin, gstin)}
        canSend={can(ctx.access, "estimates", "edit")}
        validityDays={settings.estimateValidityDays}
        cancelHref="/estimates"
      />
    </>
  );
}
