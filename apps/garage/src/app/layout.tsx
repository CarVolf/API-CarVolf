import type { Metadata } from "next";
import { Google_Sans_Code, Google_Sans_Flex } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";

// Interface typeface. Variable weight plus optical size, which the browser sets
// automatically from font-size. Has tabular figures for money columns. See docs/design/design-system.md → Typography.
const googleSansFlex = Google_Sans_Flex({
  variable: "--font-google-sans-flex",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  display: "swap",
  // next/font has no metrics for this family yet, so use a plain system fallback.
  adjustFontFallback: false,
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

// Codes: Job IDs, part numbers, registration numbers.
const googleSansCode = Google_Sans_Code({
  variable: "--font-google-sans-code",
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export const metadata: Metadata = {
  title: { default: "CarVolf Garage", template: "%s · CarVolf Garage" },
  description: "Garage operating system: service, inventory and billing",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-IN"
      className={`${googleSansFlex.variable} ${googleSansCode.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
