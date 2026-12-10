import { describe, expect, it } from "vitest";
import { garageProfileSchema, socialHandle } from "@bms-carvolf/core/features/garage-profile/schemas";

const social = garageProfileSchema.shape.social;

describe("garage social links", () => {
  it("builds the link from a username, and keeps a pasted link as it is", () => {
    const v = social.parse({
      facebook: "shreeautocare",
      instagram: "@shree.auto",
      youtube: "https://www.youtube.com/@ShreeAuto",
      x: "",
      linkedin: "linkedin.com/in/rakesh-agarwal",
      googleMaps: "maps.app.goo.gl/abc123",
    });
    expect(v).toEqual({
      facebook: "https://www.facebook.com/shreeautocare",
      instagram: "https://www.instagram.com/shree.auto",
      youtube: "https://www.youtube.com/@ShreeAuto",
      x: undefined,
      linkedin: "https://linkedin.com/in/rakesh-agarwal", // a personal profile stays a personal profile
      googleMaps: "https://maps.app.goo.gl/abc123",
    });
    expect(social.parse({ facebook: "https://www.facebook.com/profile.php?id=10009" }).facebook).toBe("https://www.facebook.com/profile.php?id=10009");
  });

  it("refuses a link to another site, and usernames with spaces", () => {
    expect(social.safeParse({ instagram: "https://www.facebook.com/shree" }).success).toBe(false);
    expect(social.safeParse({ facebook: "shree auto" }).success).toBe(false);
    expect(social.safeParse({ googleMaps: "shreeauto" }).success).toBe(false); // Maps needs a link
  });

  it("shows the username back when the link was built from one", () => {
    expect(socialHandle("https://www.facebook.com/", "https://www.facebook.com/shreeautocare")).toBe("shreeautocare");
    expect(socialHandle("https://www.youtube.com/@", "https://www.youtube.com/@ShreeAuto")).toBe("ShreeAuto");
    expect(socialHandle("https://www.facebook.com/", "https://www.facebook.com/profile.php?id=10009")).toBe("https://www.facebook.com/profile.php?id=10009");
    expect(socialHandle(null, "https://maps.app.goo.gl/x")).toBe("https://maps.app.goo.gl/x");
  });
});
