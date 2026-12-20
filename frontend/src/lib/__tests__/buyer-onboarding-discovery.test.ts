import { describe, expect, it } from "vitest";
import { getBuyerCopy } from "../buyer-i18n";
import { resolveSubModeForRoleSwitch } from "../invite-onboarding-i18n";

describe("Buyer Independent Onboarding & Storefront Discovery Copy", () => {
  it("never places buyer into invite-code mode and keeps create_shg/invite role-scoped", () => {
    expect(resolveSubModeForRoleSwitch("member", "buyer", "invite")).toBe("direct");
    expect(resolveSubModeForRoleSwitch("checker", "buyer", "invite")).toBe("direct");
    expect(resolveSubModeForRoleSwitch("leader", "buyer", "create_shg")).toBe("direct");
    expect(resolveSubModeForRoleSwitch("buyer", "buyer", "create_buyer")).toBe("create_buyer");
    expect(resolveSubModeForRoleSwitch("buyer", "buyer", "invite")).toBe("direct");

    expect(resolveSubModeForRoleSwitch("buyer", "leader", "create_buyer")).toBe("direct");
    expect(resolveSubModeForRoleSwitch("leader", "leader", "create_shg")).toBe("create_shg");
    expect(resolveSubModeForRoleSwitch("buyer", "member", "create_buyer")).toBe("direct");
    expect(resolveSubModeForRoleSwitch("member", "member", "invite")).toBe("invite");
    expect(resolveSubModeForRoleSwitch("checker", "checker", "invite")).toBe("invite");
  });

  it("provides localized Buyer signup and recommendation badges across EN, MR, HI, and KN", () => {
    for (const locale of ["en", "mr", "hi", "kn"] as const) {
      const copy = getBuyerCopy(locale);
      expect(copy.buyerAuth.signInTab.length).toBeGreaterThan(0);
      expect(copy.buyerAuth.createAccountTab.length).toBeGreaterThan(0);
      expect(copy.buyerAuth.submitBtn.length).toBeGreaterThan(0);
      expect(copy.browse.nearYouBadge.length).toBeGreaterThan(0);
      expect(copy.browse.matchesNeedsBadge.length).toBeGreaterThan(0);
      expect(copy.browse.recommendedHeading.length).toBeGreaterThan(0);
    }
  });

  it("contains zero leftover UNNATI or उन्नती branding copy in i18n dictionaries", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const i18nText = fs.readFileSync(
      path.resolve(__dirname, "../i18n.ts"),
      "utf-8"
    );
    const buyerI18nText = fs.readFileSync(
      path.resolve(__dirname, "../buyer-i18n.ts"),
      "utf-8"
    );
    expect(i18nText).not.toContain("UNNATI");
    expect(i18nText).not.toContain("उन्नती");
    expect(buyerI18nText).not.toContain("UNNATI");
    expect(buyerI18nText).not.toContain("उन्नती");
  });
});
