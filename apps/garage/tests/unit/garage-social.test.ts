import { describe, expect, it } from "vitest";
import { garageProfileSchema, socialHandle } from "@/features/garage-profile/schemas";

const social = garageProfileSchema.shape.social;

describe("garage social links", () => {
  it("builds full links from usernames, @names and pasted profile links", () => {
    const v = social.parse({
      facebook: "shreeautocare",
      instagram: "@shree.auto",
      youtube: "https://www.youtube.com/@ShreeAuto/",
      x: "",
      linkedin: "linkedin.com/company/shree-auto-care",
      googleMaps: "maps.app.goo.gl/abc123",
    });
    expect(v).toMatchObject({
      facebook: "https://www.facebook.com/shreeautocare",
      instagram: "https://www.instagram.com/shree.auto",
      youtube: "https://www.youtube.com/@ShreeAuto",
      x: undefined,
      linkedin: "https://www.linkedin.com/company/shree-auto-care",
    });
    expect(v.googleMaps).toMatch(/maps\.app\.goo\.gl\/abc123$/);
  });

  it("refuses usernames with spaces or symbols", () => {
    expect(social.safeParse({ facebook: "shree auto" }).success).toBe(false);
    expect(social.safeParse({ instagram: "shree#1" }).success).toBe(false);
  });

  it("shows the username back from a saved link", () => {
    expect(socialHandle("https://www.facebook.com/", "https://www.facebook.com/shreeautocare")).toBe("shreeautocare");
    expect(socialHandle("https://www.youtube.com/@", "https://youtube.com/@ShreeAuto/")).toBe("ShreeAuto");
    expect(socialHandle("https://x.com/", "https://twitter.com/old")).toBe("https://twitter.com/old"); // unknown shape: kept whole
    expect(socialHandle(null, "https://maps.app.goo.gl/x")).toBe("https://maps.app.goo.gl/x");
  });
});
