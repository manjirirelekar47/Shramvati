import { describe, expect, it } from "vitest";
import { canRoleAccessPath } from "../role-access";
import {
  BUYER_JOURNEY_STRIP,
  clampTourStepIndex,
  getAccessibleTourRolesForRole,
  getResumeStepIndex,
  getTourProgressStorageKey,
  getTourStepsForRole,
  getTourWelcomeHeroImage,
  getWelcomeSeenStorageKey,
  LOGIN_SPOTLIGHT_STEPS,
  LOGIN_TOUR_HELP_COPY,
  LOGIN_TOUR_SEEN_STORAGE_KEY,
  ORDER_JOURNEY_STRIP,
  PRELOGIN_INTRO_COPY,
  ROLE_DIRECTORY_CARDS,
  TOUR_BUYER_HERO_IMAGE,
  TOUR_CHROME_COPY,
  TOUR_ROLE_PORTRAIT,
  TOUR_WELCOME_HERO_IMAGE,
} from "../tour-data";
import { TOUR_PAGE_COPY } from "../tour-page-i18n";

describe("SHRAMVATI Guided Tour & /tour Visual Journey", () => {
  it("allows /tour access for leader, member, quality_checker, and buyer while keeping /quality excluded for leader", () => {
    expect(canRoleAccessPath("leader", "/tour")).toBe(true);
    expect(canRoleAccessPath("member", "/tour")).toBe(true);
    expect(canRoleAccessPath("quality_checker", "/tour")).toBe(true);
    expect(canRoleAccessPath("checker", "/tour")).toBe(true);
    expect(canRoleAccessPath("buyer", "/tour")).toBe(true);

    expect(canRoleAccessPath("leader", "/quality")).toBe(false);
  });

  it("covers all allowed tabs per role (17 Leader, 10 Member, 10 Checker, 5 Buyer) cleanly with zero forbidden routes", () => {
    const leaderSteps = getTourStepsForRole("leader");
    const memberSteps = getTourStepsForRole("member");
    const checkerSteps = getTourStepsForRole("quality_checker");
    const buyerSteps = getTourStepsForRole("buyer");

    expect(leaderSteps).toHaveLength(17);
    expect(memberSteps).toHaveLength(10);
    expect(checkerSteps).toHaveLength(10);
    expect(buyerSteps).toHaveLength(5);
    expect(buyerSteps.map((s) => s.route)).toEqual([
      "/profile",
      "/buyer",
      "/buyer/place-order",
      "/buyer/orders",
      "/buyer/payments",
    ]);

    expect(leaderSteps.map((s) => s.route)).toEqual([
      "/profile",
      "/",
      "/orders",
      "/incoming-requests",
      "/buyer/receivables",
      "/storefront/manage",
      "/costing",
      "/proposals",
      "/allocation",
      "/allocation",
      "/approvals",
      "/evidence",
      "/payouts",
      "/announcements",
      "/agents",
      "/agents",
      "/agents",
    ]);
    expect(memberSteps.map((s) => s.route)).toEqual([
      "/profile",
      "/",
      "/work-offers",
      "/work-log",
      "/approvals",
      "/payouts",
      "/announcements",
      "/agents",
      "/agents",
      "/agents",
    ]);
    expect(checkerSteps.map((s) => s.route)).toEqual([
      "/profile",
      "/",
      "/orders",
      "/quality",
      "/evidence",
      "/payouts",
      "/announcements",
      "/agents",
      "/agents",
      "/agents",
    ]);

    // Leader /agents step must match its navbar location inside More menu
    const leaderAgentsStep = leaderSteps.find((s) => s.id === "leader-agents");
    expect(leaderAgentsStep?.copy.en.areaLabel).toBe("More Menu");

    for (const step of leaderSteps) {
      expect(canRoleAccessPath("leader", step.route)).toBe(true);
    }
    for (const step of memberSteps) {
      expect(canRoleAccessPath("member", step.route)).toBe(true);
    }
    for (const step of checkerSteps) {
      expect(canRoleAccessPath("quality_checker", step.route)).toBe(true);
    }
    for (const step of buyerSteps) {
      expect(canRoleAccessPath("buyer", step.route)).toBe(true);
    }

    expect(ROLE_DIRECTORY_CARDS.leader).toHaveLength(17);
    expect(new Set(ROLE_DIRECTORY_CARDS.leader.map((c) => c.id)).size).toBe(17);
    expect(ROLE_DIRECTORY_CARDS.member).toHaveLength(10);
    expect(ROLE_DIRECTORY_CARDS.checker).toHaveLength(10);
    expect(ROLE_DIRECTORY_CARDS.buyer).toHaveLength(5);
  });

  it("enforces strict role scoping for Guide tabs, Buyer journey strip, and cross-role isolation", () => {
    expect(getAccessibleTourRolesForRole("buyer")).toEqual(["buyer"]);
    expect(getAccessibleTourRolesForRole("member")).toEqual(["member"]);
    expect(getAccessibleTourRolesForRole("quality_checker")).toEqual(["checker"]);
    expect(getAccessibleTourRolesForRole("leader")).toEqual(["leader"]);

    expect(BUYER_JOURNEY_STRIP).toHaveLength(4);
    for (const stage of BUYER_JOURNEY_STRIP) {
      expect(stage.role).toBe("buyer");
      expect(canRoleAccessPath("buyer", stage.route)).toBe(true);
    }

    // No internal SHG routes in Buyer tour
    const buyerRoutes = getTourStepsForRole("buyer").map((s) => s.route);
    for (const forbidden of [
      "/costing",
      "/allocation",
      "/approvals",
      "/incoming-requests",
      "/buyer/receivables",
      "/storefront/manage",
      "/payouts",
      "/quality",
    ]) {
      expect(buyerRoutes).not.toContain(forbidden);
      expect(canRoleAccessPath("buyer", forbidden)).toBe(false);
    }

    // No Buyer routes in Member or Checker tours
    for (const role of ["member", "checker"] as const) {
      const routes = getTourStepsForRole(role).map((s) => s.route);
      expect(routes.some((r) => r.startsWith("/buyer"))).toBe(false);
      expect(routes).not.toContain("/incoming-requests");
      expect(routes).not.toContain("/storefront/manage");
    }
  });

  it("handles step clamping, resume index accuracy, and unique storage keys across all 4 roles", () => {
    const buyerSteps = getTourStepsForRole("buyer");

    expect(clampTourStepIndex(-3, buyerSteps.length)).toBe(0);
    expect(clampTourStepIndex(0, buyerSteps.length)).toBe(0);
    expect(clampTourStepIndex(2.8, buyerSteps.length)).toBe(2);
    expect(clampTourStepIndex(99, buyerSteps.length)).toBe(buyerSteps.length - 1);
    expect(clampTourStepIndex(Number.NaN, buyerSteps.length)).toBe(0);
    expect(clampTourStepIndex(2, 0)).toBe(0);

    // Jumping to and completing step 3 out of order still resumes at first incomplete step (0)
    expect(getResumeStepIndex(buyerSteps, [buyerSteps[3].id])).toBe(0);
    expect(getResumeStepIndex(buyerSteps, [buyerSteps[0].id, buyerSteps[1].id])).toBe(2);
    expect(getResumeStepIndex(buyerSteps, buyerSteps.map((s) => s.id))).toBe(0);

    const welcomeKeys = ["leader", "member", "checker", "buyer"].map((r) =>
      getWelcomeSeenStorageKey(r)
    );
    const progressKeys = ["leader", "member", "checker", "buyer"].map((r) =>
      getTourProgressStorageKey(r)
    );
    expect(new Set(welcomeKeys).size).toBe(4);
    expect(new Set(progressKeys).size).toBe(4);
    expect(getWelcomeSeenStorageKey("buyer")).toBe("shramvati_tour_welcome_buyer_v1");
    expect(getTourProgressStorageKey("buyer")).toBe("shramvati_tour_progress_buyer_v1");
  });

  it("defines the 4-step interactive /login spotlight and localized EN, MR, and HI copy with Buyer included", () => {
    expect(LOGIN_TOUR_SEEN_STORAGE_KEY).toBe("shramvati_login_tour_seen_v1");
    expect(LOGIN_SPOTLIGHT_STEPS).toHaveLength(4);
    expect(LOGIN_SPOTLIGHT_STEPS.map((s) => s.id)).toEqual([
      "login-role-group",
      "login-open-workspace",
      "login-create-shg",
      "login-enter-continue",
    ]);
    expect(LOGIN_SPOTLIGHT_STEPS[0].copy.en.description).toContain("Buyer");
    expect(LOGIN_SPOTLIGHT_STEPS[0].copy.mr.description).toContain("खरेदीदार");
    expect(LOGIN_SPOTLIGHT_STEPS[0].copy.hi.description).toContain("खरीदार");

    expect(TOUR_WELCOME_HERO_IMAGE).toBe("/images/tour/welcome-hero.webp");
    expect(TOUR_BUYER_HERO_IMAGE).toBe("/images/buyer-tour-banner.png");
    expect(getTourWelcomeHeroImage("buyer")).toBe("/images/buyer-tour-banner.png");
    expect(getTourWelcomeHeroImage("leader")).toBe("/images/tour/welcome-hero.webp");
    expect(getTourWelcomeHeroImage("member")).toBe("/images/tour/welcome-hero.webp");
    expect(getTourWelcomeHeroImage("checker")).toBe("/images/tour/welcome-hero.webp");
    expect(TOUR_ROLE_PORTRAIT.leader).toBe("/images/tour/role-leader.webp");
    expect(TOUR_ROLE_PORTRAIT.member).toBe("/images/tour/role-member.webp");
    expect(TOUR_ROLE_PORTRAIT.checker).toBe("/images/tour/role-qc.webp");
    expect(TOUR_ROLE_PORTRAIT.buyer).toBeNull();
    expect(ORDER_JOURNEY_STRIP).toHaveLength(7);

    for (const locale of ["en", "mr", "hi"] as const) {
      expect(PRELOGIN_INTRO_COPY[locale].slides).toHaveLength(3);
      expect(PRELOGIN_INTRO_COPY[locale].getStarted.length).toBeGreaterThan(0);
      expect(LOGIN_TOUR_HELP_COPY[locale].howToLoginBtn.length).toBeGreaterThan(0);
      expect(LOGIN_TOUR_HELP_COPY[locale].guidePill.length).toBeGreaterThan(0);
      expect(TOUR_CHROME_COPY[locale].welcomeStartBtn.length).toBeGreaterThan(0);
      expect(TOUR_CHROME_COPY[locale].roleLabels.buyer.length).toBeGreaterThan(0);
      expect(TOUR_PAGE_COPY[locale].practiceModeBadge.length).toBeGreaterThan(0);
      expect(TOUR_PAGE_COPY[locale].buyerJourneyHeading.length).toBeGreaterThan(0);
      expect(TOUR_PAGE_COPY[locale].buyerPageSubtitle.length).toBeGreaterThan(0);
      expect(TOUR_PAGE_COPY[locale].startFromStepBtn.length).toBeGreaterThan(0);

      for (const role of ["leader", "member", "checker", "buyer"] as const) {
        for (const step of getTourStepsForRole(role)) {
          expect(step.copy[locale].title.length).toBeGreaterThan(0);
          expect(step.copy[locale].description.length).toBeGreaterThan(0);
          expect(step.copy[locale].pageLabel.length).toBeGreaterThan(0);
          expect(step.copy[locale].title.toLowerCase()).not.toContain("unnati");
          expect(step.copy[locale].description.toLowerCase()).not.toContain("unnati");
        }
      }
    }
  });
});
