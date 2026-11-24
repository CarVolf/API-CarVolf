"use client";

import { ImagePlus, RotateCcw, Upload } from "lucide-react";
import { useImageUpload } from "@/components/forms/image-slot";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BRAND_IMAGE_TYPES, IMAGE_TYPES, UPLOAD_MAX_BYTES } from "@/lib/images";
import { cn } from "@/lib/utils";
import type { BrandAssets, BrandAssetSlot } from "./assets";
import { removeBrandAsset, uploadBrandAsset } from "./assets-actions";

/** Built-in artwork shown when a slot has no upload. */
const BUILT_IN: Record<BrandAssetSlot, string | null> = {
  brandLogoLight: "/brand/carvolf-logo.svg",
  brandLogoDark: "/brand/carvolf-logo-white.svg",
  garageIcon: "/brand/carvolf-logo.svg",
  garageCover: null,
};

const CARDS: Record<BrandAssetSlot, { title: string; description: string; types: readonly string[]; maxBytes: number; formats: string }> = {
  brandLogoDark: {
    title: "Powered By Logo",
    description: "Shown at the bottom of the side menu for every garage and user, so use white lettering. Each garage sets its own top logo in Settings.",
    types: BRAND_IMAGE_TYPES,
    maxBytes: UPLOAD_MAX_BYTES,
    formats: "PNG, JPG, WebP or SVG · under 3 MB",
  },
  garageIcon: {
    title: "Default Garage Profile Picture",
    description: "Used as the profile picture for every garage that has not uploaded its own logo.",
    types: IMAGE_TYPES,
    maxBytes: UPLOAD_MAX_BYTES,
    formats: "PNG, JPG or WebP · under 3 MB",
  },
  garageCover: {
    title: "Default Garage Cover Image",
    description: "Used as the cover image for every garage that has not uploaded its own cover.",
    types: IMAGE_TYPES,
    maxBytes: UPLOAD_MAX_BYTES,
    formats: "PNG, JPG or WebP · under 3 MB",
  },
  brandLogoLight: {
    title: "Logo on Documents",
    description: "Printed after \"Powered by\" on every garage document, and shown on the sign-in page, so use dark lettering.",
    types: BRAND_IMAGE_TYPES,
    maxBytes: UPLOAD_MAX_BYTES,
    formats: "PNG, JPG, WebP or SVG · under 3 MB",
  },
};

/** Console → Platform Branding: one card per brand image. Editable by a Super Admin only. */
export function BrandAssetCard({ slot, assets, canEdit, className }: { slot: BrandAssetSlot; assets: BrandAssets; canEdit: boolean; className?: string }) {
  const card = CARDS[slot];
  const custom = Boolean(assets[slot]);
  const current = assets[slot] ?? BUILT_IN[slot];
  const { input, pending, onPick, onRemove } = useImageUpload({
    types: card.types,
    maxBytes: card.maxBytes,
    upload: (form) => {
      form.set("slot", slot);
      return uploadBrandAsset(form);
    },
    remove: () => removeBrandAsset(slot),
  });
  const state = custom ? { label: "Custom", tone: "info" as const } : current ? { label: "Built-in", tone: "neutral" as const } : { label: "Not set", tone: "neutral" as const };

  return (
    <Card className={cn("gap-0 overflow-hidden py-0", className)}>
      <div
        className={cn(
          "relative flex h-56 items-center justify-center overflow-hidden border-b border-border",
          slot === "brandLogoDark" ? "bg-sidebar" : slot === "garageCover" ? "bg-info-subtle" : "bg-muted",
        )}
      >
        <StatusBadge tone={state.tone} className="absolute top-4 left-4 z-10">
          {state.label}
        </StatusBadge>
        <Preview slot={slot} src={current} />
      </div>
      <div className="flex flex-1 flex-col gap-2 border-b border-border p-6">
        <h3 className="text-lg font-medium">{card.title}</h3>
        <p className="text-sm text-muted-foreground">{card.description}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <span className="text-xs text-muted-foreground">{card.formats}</span>
        {canEdit ? (
          <span className="flex gap-2">
            <input ref={input} type="file" accept={card.types.join(",")} className="sr-only" aria-label={`Upload ${card.title}`} onChange={(e) => onPick(e.target.files?.[0])} tabIndex={-1} />
            {custom && (
              <Button type="button" variant="ghost" disabled={pending} onClick={onRemove}>
                <RotateCcw />
                Use Built-in
              </Button>
            )}
            <Button type="button" disabled={pending} onClick={() => input.current?.click()}>
              <Upload />
              {pending ? "Uploading…" : custom ? "Replace" : "Upload"}
            </Button>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">Only a Super Admin can change this.</span>
        )}
      </div>
    </Card>
  );
}

function Preview({ slot, src }: { slot: BrandAssetSlot; src: string | null }) {
  if (slot === "brandLogoDark") {
    // As the side menu shows it: "Powered by" over the logo.
    return (
      <div className="flex flex-col items-center gap-3">
        <span className="text-xs text-sidebar-foreground/70">Powered by</span>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- brand logo from storage or /public
          <img src={src} alt="Powered by logo" className="h-10 w-auto max-w-56 object-contain" />
        ) : (
          <span className="rounded-md border border-dashed border-sidebar-foreground/30 px-10 py-3 text-sm text-sidebar-foreground/70">No logo</span>
        )}
      </div>
    );
  }
  if (slot === "garageIcon") {
    return (
      <div className="flex size-36 items-center justify-center overflow-hidden rounded-xl border border-border bg-card p-4">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- brand image from storage or /public
          <img src={src} alt="Default garage profile picture" className="max-h-full max-w-full object-contain" />
        ) : (
          <ImagePlus className="size-8 text-muted-foreground" aria-hidden />
        )}
      </div>
    );
  }
  if (slot === "garageCover") {
    return src ? (
      // eslint-disable-next-line @next/next/no-img-element -- brand image from storage
      <img src={src} alt="Default garage cover" className="size-full object-cover" />
    ) : (
      <div className="flex flex-col items-center gap-3 text-primary">
        <ImagePlus className="size-8" aria-hidden />
        <span className="text-sm">Recommended 1600 × 400</span>
      </div>
    );
  }
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- brand logo from storage or /public
    <img src={src} alt="Logo on documents" className="h-12 w-auto max-w-64 object-contain" />
  ) : (
    <ImagePlus className="size-8 text-muted-foreground" aria-hidden />
  );
}
