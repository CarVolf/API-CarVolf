import "server-only";
import { garageAppUrl } from "../../env";
import type { RenderedEmail } from "./layout";
import { documentEmail, garageApprovedEmail, inviteEmail, jobUpdateEmail, ownerMessageEmail, passwordResetEmail, ratingRequestEmail, type GarageSender } from "./templates";

/** Every template with sample data, for Console Settings → Emails. */
export function sampleEmails(): { key: string; label: string; email: RenderedEmail }[] {
  const link = new URL("/set-password?token=sample", garageAppUrl()).toString();
  const garage: GarageSender = {
    name: "Shree Auto Care",
    iconUrl: "/brand/carvolf-logo-email.png",
    address: "12 Tonk Road, Jaipur, Rajasthan 302015",
    phone: "98290 12345",
    email: "service@shreeautocare.in",
  };
  const lines = [
    { description: "Periodic service", quantity: "1", amountPaise: 2499_00 },
    { description: "Engine oil 5W-30", quantity: "4 litres", amountPaise: 1840_00 },
    { description: "Front brake pads", quantity: "1 set", amountPaise: 2350_00 },
  ];
  const totals = [
    { label: "Subtotal", paise: 6689_00 },
    { label: "GST", paise: 1204_02 },
    { label: "Total", paise: 7893_00, strong: true },
  ];
  const base = { customerName: "Ritu Mittal", vehicle: "Kia Seltos · RJ-14-LN-1352", date: new Date("2026-11-24") };
  return [
    { key: "invite", label: "Garage Invite", email: inviteEmail({ name: "Neha Gupta", garageName: "Shree Auto Care", roleName: "Service Advisor", url: link, validForMs: 7 * 86_400_000 }) },
    { key: "console-invite", label: "Console Admin Invite", email: inviteEmail({ name: "Priya Sharma", garageName: null, roleName: "Support", url: link, validForMs: 7 * 86_400_000 }) },
    { key: "reset", label: "Password Reset", email: passwordResetEmail({ name: "Neha Gupta", url: link, validForMs: 24 * 3_600_000, requestedBy: "Rakesh Agarwal (Garage Admin)" }) },
    { key: "estimate", label: "Estimate", email: documentEmail(garage, { kind: "estimate", number: "EST-0142", ...base, lines, totals, until: new Date("2026-12-09") }) },
    { key: "invoice", label: "Invoice", email: documentEmail(garage, { kind: "invoice", number: "INV-2026-0215", ...base, lines, totals, balancePaise: 7893_00 }) },
    { key: "receipt", label: "Payment Receipt", email: documentEmail(garage, { kind: "receipt", number: "RCT-0098", ...base, lines: [], totals: [{ label: "Amount Received", paise: 7893_00, strong: true }], method: "UPI", balancePaise: 0 }) },
    { key: "checked-in", label: "Job: Checked In", email: jobUpdateEmail(garage, { event: "checked_in", customerName: "Ritu Mittal", vehicle: "Kia Seltos · RJ-14-LN-1352", jobNumber: "CVG001_0142", rows: [["Expected By", "26 Nov 2026, 6:00 pm"]] }) },
    { key: "estimate-ready", label: "Job: Estimate Ready", email: jobUpdateEmail(garage, { event: "estimate_ready", customerName: "Ritu Mittal", vehicle: "Kia Seltos · RJ-14-LN-1352", jobNumber: "CVG001_0142", rows: [["Estimate", "EST-0142 · ₹7,893.00"]] }) },
    { key: "ready", label: "Job: Ready for Pickup", email: jobUpdateEmail(garage, { event: "ready_for_delivery", customerName: "Ritu Mittal", vehicle: "Kia Seltos · RJ-14-LN-1352", jobNumber: "CVG001_0142", note: "Pickup hours: 9:00 am to 7:00 pm, Monday to Saturday." }) },
    { key: "rating", label: "Job: Rate Your Visit", email: ratingRequestEmail(garage, { customerName: "Ritu Mittal", vehicle: "Kia Seltos · RJ-14-LN-1352", jobNumber: "CVG001_0142", url: new URL("/r/sample", garageAppUrl()).toString() }) },
    { key: "owner-update", label: "Owner: Update", email: ownerMessageEmail({ kind: "update", name: "Rakesh Agarwal", garageName: "Shree Auto Care", subject: "What's new in CarVolf Garage", heading: "What's new this month", message: "Job cards now move to the next step on their own: QC, Payments, then Ready to Deliver.\n\nCustomers can rate their visit from a QR code or a WhatsApp link.", cta: { label: "Open CarVolf Garage", url: new URL("/", garageAppUrl()).toString() } }) },
    { key: "owner-offer", label: "Owner: Offer", email: ownerMessageEmail({ kind: "offer", name: "Rakesh Agarwal", garageName: "Shree Auto Care", subject: "20% off the yearly Pro plan", heading: "20% off the yearly Pro plan", message: "Move to Pro on yearly billing and pay 20% less for the first year. Pro adds more branches, staff and inventory.", cta: { label: "See Plan Details", url: new URL("/subscription", garageAppUrl()).toString() }, offerCode: "PRO20", validTill: new Date("2026-12-31"), unsubscribeUrl: new URL("/unsubscribe?g=sample&s=sample", garageAppUrl()).toString() }) },
    { key: "owner-approved", label: "Owner: Garage Approved", email: garageApprovedEmail({ name: "Rakesh Agarwal", garageName: "Shree Auto Care", garageCode: "CVG014", status: "Active", signInUrl: new URL("/login", garageAppUrl()).toString() }) },
  ];
}
