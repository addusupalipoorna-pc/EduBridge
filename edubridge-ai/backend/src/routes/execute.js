import { Router } from "express";
import { exec } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { requireAuth } from "../middleware/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = Router();

// Helper to safely execute code in Python or Node
function executeScript(language, code, input = "") {
  return new Promise((resolve) => {
    const tempDir = path.join(__dirname, "..", "..", "temp");
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const ext = language === "javascript" || language === "js" || language === "node" ? "js" : "py";
    const filename = `run_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const tempFile = path.join(tempDir, filename);

    fs.writeFile(tempFile, code, (writeErr) => {
      if (writeErr) {
        return resolve({
          stdout: "",
          stderr: "FileSystemError: Failed to write code file.",
          time_ms: 0,
          exit_code: 1,
        });
      }

      const command = ext === "js" ? `node "${tempFile}"` : `python "${tempFile}"`;
      const startTime = Date.now();

      const child = exec(command, { timeout: 6000 }, (execErr, stdout, stderr) => {
        const time_ms = Date.now() - startTime;

        // Clean up temp file
        fs.unlink(tempFile, () => {});

        if (execErr && execErr.killed) {
          return resolve({
            stdout: stdout || "",
            stderr: "TimeoutError: Execution exceeded 6 seconds time limit.",
            time_ms,
            exit_code: 124,
          });
        }

        resolve({
          stdout: (stdout || "").trimEnd(),
          stderr: (stderr || (execErr ? execErr.message : "")).trimEnd(),
          time_ms,
          exit_code: execErr ? (execErr.code ?? 1) : 0,
        });
      });

      if (input && child.stdin) {
        try {
          child.stdin.write(input);
          child.stdin.end();
        } catch (e) {
          // Ignore pipe errors
        }
      }
    });
  });
}

// POST /api/execute
// Accepts: { code: string, language?: string, test_cases?: Array<{ name, input, expected, invocation }> }
router.post("/", requireAuth, async (req, res) => {
  const { code, language = "python", test_cases } = req.body;

  if (typeof code !== "string") {
    return res.status(400).json({ error: "Code must be a string." });
  }

  // If no test cases, just execute the raw code
  if (!Array.isArray(test_cases) || test_cases.length === 0) {
    const result = await executeScript(language, code);
    return res.json(result);
  }

  // If test cases provided, run each test case and check outputs
  const testResults = [];
  let allPassed = true;
  let totalTime = 0;

  for (let i = 0; i < test_cases.length; i++) {
    const tc = test_cases[i];
    let testCode = code;

    // If invocation code is provided (e.g. print(solution(5))), append it
    if (tc.invocation) {
      if (language === "javascript" || language === "js" || language === "node") {
        testCode = `${code}\nconsole.log(${tc.invocation});`;
      } else {
        testCode = `${code}\nprint(${tc.invocation})`;
      }
    }

    const execResult = await executeScript(language, testCode, tc.input || "");
    totalTime += execResult.time_ms;

    const actual = execResult.stdout.trim();
    const expected = (tc.expected || "").toString().trim();
    const passed = !execResult.stderr && actual === expected;

    if (!passed) {
      allPassed = false;
    }

    testResults.push({
      name: tc.name || `Test Case ${i + 1}`,
      input: tc.input || tc.invocation || "",
      expected: expected,
      actual: actual,
      error: execResult.stderr || null,
      passed: passed,
      time_ms: execResult.time_ms,
    });
  }

  res.json({
    all_passed: allPassed,
    passed_count: testResults.filter((t) => t.passed).length,
    total_count: testResults.length,
    total_time_ms: totalTime,
    test_cases_results: testResults,
  });
});

export default router;
