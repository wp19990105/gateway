#!/usr/bin/env node

import { readFileSync, existsSync } from "fs";
import { resolve, dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

// ============================================================
// CLI
// ============================================================
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { format: "terminal", threshold: null, module: null };
  for (const arg of args) {
    if (arg === "--format=json") opts.format = "json";
    else if (arg.startsWith("--threshold=")) opts.threshold = parseInt(arg.split("=")[1], 10);
    else if (arg.startsWith("--module=")) opts.module = arg.split("=")[1];
  }
  return opts;
}

// ============================================================
// Manifest
// ============================================================
function loadManifest() {
  const path = join(ROOT, "docs", "test-specs", "manifest.json");
  if (!existsSync(path)) {
    console.error("ERROR: manifest.json not found at docs/test-specs/manifest.json");
    process.exit(2);
  }
  return JSON.parse(readFileSync(path, "utf-8")).modules;
}

// ============================================================
// Spec parsing
// ============================================================
function extractApiCaseIds(content) {
  // Match TC-* IDs from table rows: | TC-U001 | ...
  // Also match edge cases: | TC-U-E01 | ...
  const ids = new Map();
  const regex = /^\|\s*(TC-\w+(?:-E\d+)?(?:,\s*TC-\w+(?:-E\d+)?)*)\s*\|/gm;
  let match;
  while ((match = regex.exec(content)) !== null) {
    // Could be multiple IDs separated by comma
    const idList = match[1].split(/\s*,\s*/);
    for (const id of idList) {
      if (!ids.has(id)) {
        // Try to extract description from the same row
        const rowStart = match.index;
        const rowEnd = content.indexOf("\n", rowStart);
        const row = content.slice(rowStart, rowEnd === -1 ? undefined : rowEnd);
        const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
        const desc = cells.length >= 2 ? cells[1] : "";
        ids.set(id, { id, description: desc, type: "api" });
      }
    }
  }
  return ids;
}

function extractE2eCaseIds(content) {
  // Match E2E-* IDs from headers: ### 3.1 title [E2E-UPSTREAM-001]
  const ids = new Map();
  const regex = /^###\s+\d+\.\d+\s+.+?\s*\[(E2E-\w+-\d+)\]/gm;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const id = match[1];
    // Extract title (everything before the [ID])
    const title = match[0].replace(/\s*\[E2E-\w+-\d+\]\s*$/, "").replace(/^###\s+\d+\.\d+\s+/, "").trim();
    ids.set(id, { id, description: title, type: "e2e" });
  }
  return ids;
}

function loadSpecCases(module) {
  const docPath = join(ROOT, "docs", "test-specs", module.doc);
  if (!existsSync(docPath)) {
    console.error(`WARNING: spec doc not found: ${module.doc}`);
    return new Map();
  }
  const content = readFileSync(docPath, "utf-8");

  if (module.id_prefix.startsWith("E2E-")) {
    return extractE2eCaseIds(content);
  }
  return extractApiCaseIds(content);
}

// ============================================================
// Test file scanning
// ============================================================
function scanTestFiles(testDirs, idPrefix) {
  const found = new Map(); // id -> { id, locations: string[] }

  for (const relPath of testDirs) {
    const fullPath = join(ROOT, relPath);
    if (!existsSync(fullPath)) {
      console.error(`WARNING: test file not found: ${relPath}`);
      continue;
    }
    const content = readFileSync(fullPath, "utf-8");
    const lines = content.split("\n");

    // Match any [tag1,tag2] content in test names
    // Unified approach: find all [...] brackets and extract TC-* / E2E-* IDs
    const bracketRegex = /\[([^\]]+)\]/g;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;

      let bracketMatch;
      while ((bracketMatch = bracketRegex.exec(line)) !== null) {
        // Split by comma and check each ID
        const ids = bracketMatch[1].split(/\s*,\s*/);
        for (const rawId of ids) {
          const id = rawId.trim();
          // Only process TC-* and E2E-* IDs
          if (!/^(TC-|E2E-)/.test(id)) continue;
          if (!id.startsWith(idPrefix)) continue;
          if (!found.has(id)) found.set(id, { id, locations: [] });
          found.get(id).locations.push(`${relPath}:${lineNum}`);
        }
      }
    }
  }

  return found;
}

// ============================================================
// Coverage computation
// ============================================================
function computeCoverage(specCases, foundInTests) {
  const covered = [];
  const missing = [];

  for (const [id, spec] of specCases) {
    if (foundInTests.has(id)) {
      covered.push({ ...spec, locations: foundInTests.get(id).locations });
    } else {
      missing.push(spec);
    }
  }

  const total = specCases.size;
  const coveredCount = covered.length;
  const pct = total === 0 ? 100 : Math.round((coveredCount / total) * 100);

  return { total, coveredCount, missingCount: missing.length, pct, coveredCases: covered, missingCases: missing };
}

// ============================================================
// Report generation
// ============================================================
function terminalReport(allResults, globalThreshold) {
  const lines = [];
  const w = 60;

  lines.push("═".repeat(w));
  lines.push("  测试规范覆盖率报告");
  lines.push("═".repeat(w));
  lines.push("");

  let totalSpec = 0;
  let totalCovered = 0;

  for (const { module, coverage } of allResults) {
    const passed = coverage.pct >= module.threshold;
    const icon = passed ? "✅" : "❌";
    const name = module.id.padEnd(24);
    const nums = `${String(coverage.coveredCount).padStart(2)}/${String(coverage.total).padStart(2)}`;
    const pctStr = `${String(coverage.pct).padStart(3)}%`;
    lines.push(`  ${name} ${nums}  ${pctStr}  ${icon}`);
    totalSpec += coverage.total;
    totalCovered += coverage.coveredCount;
  }

  lines.push("");
  lines.push("─".repeat(w));

  const globalPct = totalSpec === 0 ? 100 : Math.round((totalCovered / totalSpec) * 100);
  const threshold = globalThreshold || 80;
  const globalPassed = globalPct >= threshold;
  const globalIcon = globalPassed ? "✅" : "❌";
  lines.push(`  总计: ${totalCovered}/${totalSpec}  ${globalPct}%  阈值: ${threshold}%  ${globalIcon}`);

  // Missing cases
  const allMissing = allResults.flatMap((r) =>
    r.coverage.missingCases.map((m) => ({ module: r.module, ...m }))
  );

  if (allMissing.length > 0) {
    lines.push("");
    lines.push("  缺失用例:");
    lines.push("");
    for (const m of allMissing) {
      const id = m.id.padEnd(18);
      const desc = (m.description || "").slice(0, 36).padEnd(38);
      const mod = m.module.id;
      lines.push(`  ${id} ${desc} → ${mod}`);
    }
  }

  lines.push("");
  lines.push("═".repeat(w));

  return { text: lines.join("\n"), allPassed: globalPassed };
}

function jsonReport(allResults, globalThreshold) {
  const modules = allResults.map(({ module, coverage }) => ({
    id: module.id,
    doc: module.doc,
    prefix: module.id_prefix,
    threshold: module.threshold,
    coverage_pct: coverage.pct,
    passed: coverage.pct >= module.threshold,
    total: coverage.total,
    covered: coverage.coveredCount,
    missing: coverage.missingCount,
    cases_covered: coverage.coveredCases.map((c) => ({
      id: c.id,
      description: c.description,
      locations: c.locations,
    })),
    cases_missing: coverage.missingCases.map((c) => ({
      id: c.id,
      description: c.description,
    })),
  }));

  let totalSpec = 0;
  let totalCovered = 0;
  for (const m of modules) {
    totalSpec += m.total;
    totalCovered += m.covered;
  }

  const globalPct = totalSpec === 0 ? 100 : Math.round((totalCovered / totalSpec) * 100);
  const threshold = globalThreshold || 80;

  return {
    summary: {
      total_cases: totalSpec,
      covered: totalCovered,
      missing: totalSpec - totalCovered,
      coverage_pct: globalPct,
      threshold,
      passed: globalPct >= threshold,
    },
    modules,
  };
}

// ============================================================
// Main
// ============================================================
function main() {
  const opts = parseArgs();
  const allModules = loadManifest();

  // Filter by module if specified
  const modules = opts.module
    ? allModules.filter((m) => m.id === opts.module)
    : allModules;

  if (opts.module && modules.length === 0) {
    console.error(`ERROR: module not found: ${opts.module}`);
    console.error(`Available: ${allModules.map((m) => m.id).join(", ")}`);
    process.exit(2);
  }

  const allResults = [];

  for (const module of modules) {
    const specCases = loadSpecCases(module);
    const foundInTests = scanTestFiles(module.test_dirs, module.id_prefix);
    const coverage = computeCoverage(specCases, foundInTests);
    allResults.push({ module, coverage });
  }

  if (opts.format === "json") {
    const report = jsonReport(allResults, opts.threshold);
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.summary.passed ? 0 : 1);
  }

  const { text, allPassed } = terminalReport(allResults, opts.threshold);
  console.log(text);
  process.exit(allPassed ? 0 : 1);
}

main();
