import fs from "fs";
import path from "path";
import assert from "assert";

const FRONTEND_SRC = path.resolve(process.cwd(), "src");

// 1. Verify all active routes and redirects exist in App.jsx
const appJsx = fs.readFileSync(path.join(FRONTEND_SRC, "App.jsx"), "utf8");
const requiredRoutes = [
  "/dashboard",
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
];
for (const route of requiredRoutes) {
  assert(appJsx.includes(`path="${route}"`), `Missing route ${route} in App.jsx`);
}
for (const removed of ["/recall", "/privacy", "/practice", "/teacher"]) {
  assert(!appJsx.includes(`path="${removed}"`), `Removed route ${removed} still registered in App.jsx`);
}
for (const redir of [
  'path="/gaps" element={<Protected><Navigate to="/analytics?tab=gaps"',
  'path="/roadmaps" element={<Protected><Navigate to="/courses?view=roadmaps"',
]) {
  assert(appJsx.includes(redir), `Missing redirect route: ${redir}`);
}
console.log(`[PASS] All ${requiredRoutes.length} active routes & 2 legacy redirects verified in App.jsx`);

// 2. Verify Sidebar navigation links match consolidated suite
const sidebarJsx = fs.readFileSync(path.join(FRONTEND_SRC, "components", "Sidebar.jsx"), "utf8");
for (const route of ["/dashboard", "/tracker", "/pdf-lab", "/retention", "/planner", "/quizzes", "/analytics", "/courses", "/codelab", "/tutor", "/projects"]) {
  assert(sidebarJsx.includes(`to: "${route}"`), `Missing sidebar link ${route}`);
}
const trackerIdx = sidebarJsx.indexOf('to: "/tracker"');
const pdfLabIdx = sidebarJsx.indexOf('to: "/pdf-lab"');
const retentionIdx = sidebarJsx.indexOf('to: "/retention"');
assert(trackerIdx !== -1 && pdfLabIdx > trackerIdx && retentionIdx > pdfLabIdx, "PDF & Document Lab must sit between Study Tracker and Retention AI in Sidebar.jsx");
for (const removed of ["/recall", "/privacy", "/practice", "/gaps", "/roadmaps", "/teacher"]) {
  assert(!sidebarJsx.includes(`to: "${removed}"`), `Removed/merged sidebar link ${removed} still present`);
}
console.log("[PASS] Sidebar navigation verified");

// 3. Verify merged files deleted cleanly
for (const gone of ["DelayedRecallPage.jsx", "PrivacyTransparencyPage.jsx", "Practice.jsx", "LearningGapsPage.jsx", "Roadmaps.jsx", "PdfLab.jsx", "TeacherDashboard.jsx"]) {
  assert(!fs.existsSync(path.join(FRONTEND_SRC, "pages", gone)), `Unused page ${gone} should have been removed`);
}
console.log("[PASS] Unused page files removed cleanly");

// 3. Verify API client exposes active endpoints
const clientJs = fs.readFileSync(path.join(FRONTEND_SRC, "api", "client.js"), "utf8");
for (const fnName of [
  "predictRetention",
  "updateRetentionThresholds",
  "abTesting",
  "studyGaps",
  "analyzeStudyGaps",
  "submitHumanReview",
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
