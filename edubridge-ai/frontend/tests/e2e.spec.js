import { test, expect } from "@playwright/test";

test.describe("EduBridge AI Live Browser E2E Suite", () => {
  test("Complete end-to-end adaptive retention workflow & account cleanup on Desktop", async ({ page }) => {
    test.setTimeout(180000);
    const uniq = Date.now();
    const email = `e2e_${uniq}@test.local`;
    let authToken = null;
    const runtimeErrors = [];
    page.on("pageerror", (err) => runtimeErrors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        const loc = msg.location()?.url || "";
        if (txt.includes("[GSI_LOGGER]") || loc.includes("accounts.google.com")) return;
        if (txt === "Failed to load resource: the server responded with a status of 403 ()") return;
        if (txt.includes("net::ERR_NAME_NOT_RESOLVED") && !loc.includes("localhost")) return;
        if (txt.includes("net::ERR_CONNECTION_CLOSED") && !loc.includes("localhost")) return;
        runtimeErrors.push(`console.error: ${txt}`);
      }
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && res.url().startsWith("http://localhost") && !res.url().includes("favicon")) {
        runtimeErrors.push(`HTTP ${res.status()} ${res.url()}`);
      }
    });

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

      // 2b. Verify Logout & Email/Password Re-Login works cleanly
      await page.getByRole("button", { name: /Log out/i }).click();
      await page.waitForURL(/\/login/, { timeout: 10000 });
      await page.getByPlaceholder("you@example.com").fill(email);
      await page.getByPlaceholder("Enter your password").fill("Password123!");
      await page.getByRole("button", { name: "Sign In →" }).click();
      await page.waitForURL(/\/dashboard/, { timeout: 15000 });
      authToken = await page.evaluate(() => localStorage.getItem("edubridge_token"));

      // 3. Study Tracker: Course topics, Weak Topic Pending Recall, and Recall Now
      await page.goto("/tracker");
      await page.getByPlaceholder("e.g., Operating Systems").fill("Machine Learning");
      await page.getByRole("button", { name: /Create Subject/i }).click();
      await expect(page.getByText(/All Subjects \(1\)/i)).toBeVisible({ timeout: 10000 });

      // Pick suggested course topic & mark weak for pending recall
      await page.getByRole("button", { name: "Gradient Descent" }).click();
      await page.getByRole("button", { name: /Mark as Weak Topic/i }).click();
      await page.getByRole("button", { name: /Save Topic & Initial Session/i }).click();
      await expect(page.getByRole("heading", { name: "Gradient Descent" })).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole("button", { name: /Weak & Pending Recall \(1\)/i })).toBeVisible({ timeout: 10000 });

      // Recall pending weak topic directly
      await page.getByRole("button", { name: /Recall Now \(\+25m\)/i }).first().click();
      await expect(page.getByRole("button", { name: /Weak & Pending Recall \(0\)/i })).toBeVisible({ timeout: 10000 });

      // Also track E2E Virtual Memory for ML + XAI + Notes NLP cues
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
      await expect(openAns).toBeVisible({ timeout: 45000 });
      await openAns.fill("Virtual memory maps virtual pages to physical frames using page tables and a TLB cache.");
      await page.getByRole("button", { name: /Submit Quiz & View Score Analysis/i }).click();
      await expect(page.getByText(/Estimate/i).first()).toBeVisible({ timeout: 30000 });

      // 5b. Quiz History & Past Attempts: click attempt to inspect all answered/wrong questions
      await page.getByRole("button", { name: /Quiz History \(1\)/i }).click();
      await expect(page.getByText(/Quiz History & Past Attempts/i)).toBeVisible({ timeout: 5000 });
      await page.getByText(/View Answers →/i).first().click();
      await expect(page.getByText(/Your Answer/i).first()).toBeVisible({ timeout: 5000 });
      await expect(page.getByText(/Correct Answer/i).first()).toBeVisible({ timeout: 5000 });
      await expect(page.getByRole("button", { name: /^Wrong \(/i }).last()).toBeVisible({ timeout: 5000 });

      // 6. Verify Header XP & Streak match Dashboard, and unwanted legacy widgets/Teacher View are removed
      await page.goto("/dashboard");
      await expect(page.getByText(/total XP/i).first()).toBeVisible({ timeout: 10000 });
      const headerText = await page.locator("header").innerText();
      const dashCardXpText = await page.getByText(/\d+\s+total XP/i).first().innerText();
      const headerXp = Number((headerText.match(/(\d+)\s*XP/i) || [])[1] || -1);
      const dashXp = Number((dashCardXpText.match(/(\d+)\s+total XP/i) || [])[1] || -2);
      expect(headerXp).toBeGreaterThanOrEqual(0);
      expect(headerXp).toBe(dashXp);

      const headerStreak = Number((headerText.match(/(\d+)d\b/i) || [])[1] || -1);
      expect(headerStreak).toBeGreaterThanOrEqual(1);
      await expect(page.getByText("Learning Streak").locator("..").locator("..")).toContainText(`${headerStreak}d`);
      await expect(page.getByText("Teacher View")).toHaveCount(0);
      await expect(page.getByText("IDE SANDBOX")).toHaveCount(0);
      await expect(page.getByText(/Interactive Practice & AI Quizzes/i)).toHaveCount(0);
      await expect(page.getByText(/roadmap nodes/i)).toHaveCount(0);

      // 7. Verify Fixed Sidebar + Fixed TopBar while ONLY <main> scrolls
      await page.goto("/courses");
      await expect(page.getByText("C Programming").first()).toBeVisible({ timeout: 10000 });
      const beforeScroll = await page.evaluate(() => {
        const aside = document.querySelector("aside");
        const header = document.querySelector("header");
        const main = document.querySelector("main");
        return {
          asideTop: aside ? aside.getBoundingClientRect().top : -1,
          headerTop: header ? header.getBoundingClientRect().top : -1,
          scrollH: main ? main.scrollHeight : 0,
          clientH: main ? main.clientHeight : 0,
        };
      });
      await page.evaluate(() => {
        const main = document.querySelector("main");
        if (main) main.scrollTo({ top: 320, behavior: "instant" });
      });
      const afterScroll = await page.evaluate(() => {
        const aside = document.querySelector("aside");
        const header = document.querySelector("header");
        const main = document.querySelector("main");
        return {
          asideTop: aside ? aside.getBoundingClientRect().top : -1,
          headerTop: header ? header.getBoundingClientRect().top : -1,
          mainScrollTop: main ? main.scrollTop : 0,
          winScrollY: window.scrollY,
        };
      });
      expect(Math.abs(beforeScroll.asideTop)).toBeLessThan(2);
      expect(Math.abs(afterScroll.asideTop)).toBeLessThan(2);
      expect(Math.abs(afterScroll.headerTop)).toBeLessThan(2);
      expect(afterScroll.winScrollY).toBe(0);
      if (beforeScroll.scrollH > beforeScroll.clientH + 10) {
        expect(afterScroll.mainScrollTop).toBeGreaterThan(0);
      }

      // 8. Crawl EVERY remaining active route & legacy redirect, checking zero console/runtime errors
      for (const route of [
        "/tracker",
        "/pdf-lab",
        "/retention",
        "/planner",
        "/quizzes",
        "/analytics",
        "/courses",
        "/codelab",
        "/tutor",
        "/projects",
        "/learn/python-functions",
      ]) {
        await page.goto(route, { waitUntil: "load", timeout: 20000 });
        await expect(page.locator("main")).toBeVisible({ timeout: 10000 });
        await expect(page.getByText(/gemini-2\.5-flash|GEMINI_API_KEY|No Gemini API Key/i)).toHaveCount(0);
        await page.waitForLoadState("networkidle", { timeout: route === "/analytics" ? 8000 : 3500 }).catch(() => {});
      }
      await page.goto("/codelab", { waitUntil: "load", timeout: 15000 });
      await expect(page.getByText(/Sandbox Disabled \(Host Mode\)/i)).toBeVisible({ timeout: 10000 });

      // 8b. Projects: Field selector -> respective long real-world problem statement
      await page.goto("/projects", { waitUntil: "load", timeout: 15000 });
      await expect(page.getByText(/Which field would you like to build a real-world project in/i)).toBeVisible({ timeout: 10000 });
      await page.getByRole("button", { name: /Systems & Operating Systems/i }).click();
      await expect(page.getByRole("heading", { name: /Deadlock-Safe Multi-Threaded Task Scheduler/i }).first()).toBeVisible({ timeout: 5000 });
      await expect(page.getByText(/Background & Real-World Context:/i)).toBeVisible({ timeout: 5000 });
      await page.goto("/gaps", { waitUntil: "load", timeout: 15000 });
      await page.waitForURL(/\/analytics\?tab=gaps/, { timeout: 10000 });
      await page.goto("/roadmaps", { waitUntil: "load", timeout: 15000 });
      await page.waitForURL(/\/courses\?view=roadmaps/, { timeout: 10000 });
      await page.goto("/pdf-lab", { waitUntil: "load", timeout: 15000 });
      await expect(page.getByRole("heading", { name: /PDF & Document Lab/i })).toBeVisible({ timeout: 10000 });
      await page.goto("/tutor", { waitUntil: "load", timeout: 15000 });
      await expect(page.getByRole("heading", { name: /Interactive AI Tutor/i })).toBeVisible({ timeout: 10000 });
      await expect(page.locator("main").getByRole("button", { name: /PDF & Document Lab/i })).toHaveCount(0);
      await page.goto("/planner", { waitUntil: "load", timeout: 15000 });
      await expect(page.getByRole("button", { name: /Today/i })).toBeVisible({ timeout: 10000 });

      // 9. TopBar Global Search navigation to Analytics
      const search = page.getByPlaceholder(/Search tracker, retention AI/i);
      await search.click();
      await search.fill("Analytics");
      await search.press("Enter");
      await page.waitForURL(/\/analytics/, { timeout: 10000 });
      await expect(page.getByText(/AI Knowledge Graph/i)).toBeVisible({ timeout: 10000 });
      await page.getByRole("button", { name: /Machine Learning/i }).first().click();
      await expect(page.getByText(/What To Learn Next in Machine Learning/i)).toBeVisible({ timeout: 5000 });
      await expect(page.getByText("Linear Regression").first()).toBeVisible({ timeout: 5000 });
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});

      // 10. Mobile viewport (390x844) sidebar drawer & zero horizontal overflow check on Dashboard
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard", { waitUntil: "load", timeout: 15000 });
      await expect(page.locator("main")).toBeVisible({ timeout: 10000 });
      await page.getByLabel("Open navigation menu").click();
      await expect(page.getByLabel("Close navigation menu")).toBeVisible({ timeout: 5000 });
      const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(mobileOverflow).toBeFalsy();
      await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});

      expect(runtimeErrors).toEqual([]);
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

  test("Landing real-world problem copy & Responsive layout check on Tablet (768x1024) and Mobile (390x844)", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Students learn it once, then forget it.")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Most learning platforms track what students complete, not what they remember/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/EduBridge AI estimates what each student is likely to forget/i)).toBeVisible({ timeout: 10000 });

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
      await expect(page.getByText(/Bridging Intelligence/i)).toBeVisible({ timeout: 15000 });
      await expect(page.getByPlaceholder("you@example.com")).toBeVisible({ timeout: 15000 });
      await expect(page.getByText(/Teacher/i)).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Continue with Google$/i })).toHaveCount(1);

      const emailBox = await page.getByPlaceholder("you@example.com").boundingBox();
      const googleBox = await page.getByRole("button", { name: /^Continue with Google$/i }).boundingBox();
      expect(emailBox && googleBox && emailBox.y < googleBox.y).toBeTruthy();

      const themeBtn = page.locator("#theme-toggle");
      if (await themeBtn.isVisible()) {
        await themeBtn.click(); // switch to Light theme
        const lightVisuals = await page.evaluate(() => {
          const aside = document.querySelector(".auth-brand-panel");
          const gh = Array.from(document.querySelectorAll("button")).find((b) =>
            b.textContent?.includes("Continue with GitHub")
          );
          const asideStyle = aside ? getComputedStyle(aside) : null;
          const ghStyle = gh ? getComputedStyle(gh) : null;
          return {
            asideBg: asideStyle?.backgroundImage || asideStyle?.backgroundColor || "",
            ghBg: ghStyle?.backgroundColor || "",
            ghColor: ghStyle?.color || "",
          };
        });
        expect(lightVisuals.asideBg).toContain("linear-gradient");
        expect(lightVisuals.ghBg).not.toBe("rgb(241, 245, 249)");
        expect(lightVisuals.ghBg).not.toBe("rgb(255, 255, 255)");
        expect(lightVisuals.ghColor).toBe("rgb(255, 255, 255)");
        await themeBtn.click(); // toggle back
      }
      const loginOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
      expect(loginOverflow).toBeFalsy();
    }
  });
});
