import fs from "fs";
import path from "path";
import assert from "assert";

const FRONTEND_SRC = path.resolve(process.cwd(), "src");

// 1. Verify all required routes exist in App.jsx
const appJsx = fs.readFileSync(path.join(FRONTEND_SRC, "App.jsx"), "utf8");
const requiredRoutes = [
  "/dashboard",
  "/tracker",
  "/retention",
  "/planner",
  "/recall",
  "/gaps",
  "/quizzes",
  "/pdf-lab",
  "/analytics",
  "/privacy",
  "/tutor",
];
for (const route of requiredRoutes) {
  assert(appJsx.includes(`path="${route}"`), `Missing route ${route} in App.jsx`);
}
console.log(`[PASS] All ${requiredRoutes.length} routes registered in App.jsx`);

// 2. Verify Sidebar navigation links match core adaptive suite
const sidebarJsx = fs.readFileSync(path.join(FRONTEND_SRC, "components", "Sidebar.jsx"), "utf8");
for (const route of ["/dashboard", "/tracker", "/retention", "/planner", "/recall", "/gaps", "/quizzes", "/pdf-lab", "/analytics", "/privacy"]) {
  assert(sidebarJsx.includes(`to: "${route}"`), `Missing sidebar link ${route}`);
}
console.log("[PASS] Sidebar navigation verified");

// 3. Verify API client exposes all required endpoints
const clientJs = fs.readFileSync(path.join(FRONTEND_SRC, "api", "client.js"), "utf8");
for (const fnName of [
  "predictRetention",
  "updateRetentionThresholds",
  "recalls",
  "startRecall",
  "submitRecall",
  "abTesting",
  "studyGaps",
  "analyzeStudyGaps",
  "privacyStatus",
  "updateConsent",
  "exportMyData",
  "deleteMyAccount",
]) {
  assert(clientJs.includes(`${fnName}:`), `Missing api.${fnName} in client.js`);
}
console.log("[PASS] API client methods verified");

// 4. Verify zero secret API keys leaked in frontend source
for (const dirEntry of ["pages", "components", "api", "auth"]) {
  const fullDir = path.join(FRONTEND_SRC, dirEntry);
  for (const fname of fs.readdirSync(fullDir)) {
    const content = fs.readFileSync(path.join(fullDir, fname), "utf8");
    assert(!content.includes("GEMINI_API_KEY"), `Secret reference GEMINI_API_KEY found in ${fname}`);
    assert(!content.includes("GOOGLE_CLIENT_SECRET"), `Secret reference GOOGLE_CLIENT_SECRET found in ${fname}`);
  }
}
console.log("[PASS] Frontend secret-exposure audit passed");

// 5. Verify production dist bundle exists
assert(fs.existsSync(path.resolve(process.cwd(), "dist", "index.html")), "dist/index.html missing — run npm run build");
console.log("[PASS] Production dist/index.html verified");
