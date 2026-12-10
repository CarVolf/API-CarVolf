/** Who issues a printed document: the letterhead's garage details (components/documents/document.tsx). */
export type DocumentIssuer = {
  name: string;
  legalName?: string | null;
  /** Branch name, printed small under the garage name. */
  branch?: string | null;
  /** Garage icon for the letterhead; the built-in CarVolf logo when null. */
  logoUrl?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  gstin?: string | null;
};
