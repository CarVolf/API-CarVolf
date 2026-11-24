"use client";

import { ImageSlot } from "@/components/forms/image-slot";
import { IMAGE_TYPES, UPLOAD_MAX_BYTES } from "@/lib/images";
import { removeGarageImage, uploadGarageImage } from "./image-actions";

/** Garage Profile → icon and cover. Without its own, the garage shows CarVolf's defaults. */
export function GarageImagesPanel({
  icon,
  cover,
  defaults,
  canEdit,
}: {
  icon: string | null;
  cover: string | null;
  defaults: { icon: string | null; cover: string | null };
  canEdit: boolean;
}) {
  return (
    <div className="grid gap-6 md:grid-cols-[176px_minmax(0,1fr)]">
      <ImageSlot
        title="Garage Icon"
        hint="Printed at the top of invoices, job cards and other documents. PNG, JPG or WebP up to 3 MB."
        current={icon ?? defaults.icon}
        custom={Boolean(icon)}
        shape="icon"
        types={IMAGE_TYPES}
        maxBytes={UPLOAD_MAX_BYTES}
        canEdit={canEdit}
        upload={(form) => {
          form.set("kind", "icon");
          return uploadGarageImage(form);
        }}
        remove={() => removeGarageImage("icon")}
      />
      <ImageSlot
        title="Cover Image"
        hint="A wide photo of the workshop. PNG, JPG or WebP up to 3 MB."
        current={cover ?? defaults.cover}
        custom={Boolean(cover)}
        shape="cover"
        types={IMAGE_TYPES}
        maxBytes={UPLOAD_MAX_BYTES}
        canEdit={canEdit}
        upload={(form) => {
          form.set("kind", "cover");
          return uploadGarageImage(form);
        }}
        remove={() => removeGarageImage("cover")}
      />
    </div>
  );
}
