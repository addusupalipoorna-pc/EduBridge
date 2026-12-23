import { test, expect } from "@playwright/test";

test.describe("EduBridge AI Live Browser E2E Suite", () => {
  test("Complete end-to-end adaptive retention workflow & account cleanup on Desktop", async ({ page }) => {
    test.setTimeout(90000);
    const uniq = Date.now();
    const email = `e2e_${uniq}@test.local`;
    let authToken = null;

    try {
      // 1. Signup isolated test learner
      await page.goto("/signup");
      await page.getByPlaceholder("Enter your full name").fill("E2E Browser Student");
      await page.getByPlaceholder("you@example.com").fill(email);
      await page.getByPlaceholder("Enter your password").fill("Password123!");
      await page.getByRole("button", { name: "Create Account →" }).click();

      await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 15000 });
      authToken = await page.evaluate(() => localStorage.getItem("edubridge_token"));

      if (page.url().includes("/onboarding")) {
        await page.getByRole("button", { name: "Continue" }).click();
        await page.getByRole("button", { name: "Continue" }).click();
        await page.getByRole("button", { name: "Build my roadmap" }).click();
      }
      await page.waitForURL(/\/dashboard/, { timeout: 15000 });
      await expect(page.getByText(/No topics tracked yet/i)).toBeVisible({ timeout: 10000 });

      // 2. Profile persistence check via ProfileModal
      await page.getByTitle("Open User Profile Settings").click();
      await page.getByRole("button", { name: /Profile & Learning Goals/i }).click();
      await page.locator("#profile-display-name").fill("E2E Verified Scholar");
      await page.locator("#profile-daily-minutes").fill("55");
      await page.getByRole("button", { name: /Save Changes/i }).click();
      await expect(page.getByText("E2E Verified Scholar").first()).toBeVisible({ timeout: 10000 });
      await page.waitForTimeout(1000);
      await page.reload();
      await expect(page.getByText("E2E Verified Scholar").first()).toBeVisible({ timeout: 10000 });

      // 3. Study Tracker: Create Subject + Topic
      await page.goto("/tracker");
      await page.getByPlaceholder("e.g., Operating Systems").fill("E2E Systems");
      await page.getByRole("button", { name: /Create Subject/i }).click();
      await expect(page.getByText("E2E Systems").first()).toBeVisible({ timeout: 10000 });

      await page.getByPlaceholder(/Topic title/i).fill("E2E Virtual Memory");
      await page.getByPlaceholder(/Learning notes/i).fill("Still confused about TLB misses vs page faults?");
      await page.getByRole("button", { name: /Save Topic & Initial Session/i }).click();
      await expect(page.getByRole("heading", { name: "E2E Virtual Memory" })).toBeVisible({ timeout: 10000 });

      // 4. Retention Predictor (live FastAPI ML + XAI + Notes NLP cues)
      await page.goto("/retention");
      await expect(page.getByText(/EXPERIMENTAL/i).first()).toBeVisible({ timeout: 20000 });
      await expect(page.getByRole("heading", { name: "E2E Virtual Memory", exact: true })).toBeVisible({ timeout: 20000 });
      await expect(page.getByText(/Notes NLP Cues/i).first()).toBeVisible({ timeout: 10000 });

      // 5. Quiz Studio: Generate short-answer quiz (1 question for fast live LLM E2E) & submit
      await page.goto("/quizzes");
      await page.getByRole("button", { name: /Short Answer/i }).click();
      await page.getByRole("button", { name: /^MCQ/ }).click();
      await page.locator('input[type="number"][max="15"]').fill("1");
      await page.getByRole("button", { name: /Generate AI Quiz/i }).click();
      const openAns = page.getByPlaceholder(/Write your explanation/i).first();
      await expect(openAns).toBeVisible({ timeout: 25000 });
      await openAns.fill("Virtual memory maps virtual pages to physical frames using page tables and a TLB cache.");
      await page.getByRole("button", { name: /Submit Quiz & View Score Analysis/i }).click();
      await expect(page.getByText(/Estimate/i).first()).toBeVisible({ timeout: 25000 });

      // 6. Delayed Recall page + Cohort Milestone counter
      await page.goto("/recall");
      await expect(page.getByText(/ML Data:/i)).toBeVisible({ timeout: 10000 });

      // 7. Code Lab honest sandbox disabled notice
      await page.goto("/codelab");
      await expect(page.getByText(/Sandbox Disabled \(Host Mode\)/i)).toBeVisible({ timeout: 10000 });

      // 8. TopBar Global Search navigation to Privacy & clean account deletion
      const search = page.getByPlaceholder(/Search tracker, retention AI/i);
      await search.click();
      await search.fill("Privacy");
      await search.press("Enter");
      await page.waitForURL(/\/privacy/, { timeout: 10000 });
      await expect(page.getByText("NOT CONNECTED").first()).toBeVisible({ timeout: 10000 });

      await page.getByPlaceholder(/Type "DELETE"/i).fill("DELETE");
      await page.getByRole("button", { name: /Delete Account/i }).click();
      await page.waitForURL(/\/$/, { timeout: 10000 });
      authToken = null;
    } finally {
      if (authToken) {
        await page.request
          .delete("http://localhost:4000/api/privacy/account", {
            headers: { Authorization: `Bearer ${authToken}` },
            data: { confirm: "DELETE" },
          })
          .catch(() => {});
      }
    }
  });

  test("Responsive layout check on Tablet (768x1024) and Mobile (390x844)", async ({ page }) => {
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.getByText(/EduBridge AI/i).first()).toBeVisible({ timeout: 15000 });
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(hasOverflow).toBeFalsy();

      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await expect(page.getByPlaceholder("you@example.com")).toBeVisible({ timeout: 15000 });
      const loginOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(loginOverflow).toBeFalsy();
    }
  });
});
