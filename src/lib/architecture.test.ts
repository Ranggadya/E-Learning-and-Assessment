import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, relative, resolve } from "node:path";
import test from "node:test";

const SRC_DIR = resolve("src");

function collectFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function toPosixRelative(filePath: string): string {
  return relative(SRC_DIR, filePath).replaceAll("\\", "/");
}

function stripCommentsAndBom(source: string): string {
  const withoutBom = source.replace(/^\uFEFF/, "");
  const tokenPattern =
    /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;
  return withoutBom.replace(tokenPattern, (match) => {
    if (match.startsWith("//")) {
      return "";
    }
    if (match.startsWith("/*")) {
      return " ";
    }
    return match;
  });
}

function extractImportSpecifiers(cleanedSource: string): string[] {
  const specifiers: string[] = [];
  const staticImportPattern =
    /^\s*(?:import|export)\s+(?:[\w*{},\s$\r\n]+?\s+from\s+)?["']([^"']+)["']/gm;
  for (const match of cleanedSource.matchAll(staticImportPattern)) {
    specifiers.push(match[1]);
  }
  const dynamicImportPattern = /\bimport\s*\(\s*["']([^"']+)["']\s*(?:,|\))/g;
  for (const match of cleanedSource.matchAll(dynamicImportPattern)) {
    specifiers.push(match[1]);
  }
  return specifiers;
}

function resolveToSrcRelative(relFile: string, specifier: string): string {
  if (specifier.startsWith("@/")) {
    return posix.normalize(specifier.slice(2));
  }
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return posix.normalize(posix.join(posix.dirname(relFile), specifier));
  }
  return specifier;
}

function isClientModule(relPath: string, cleanedSource: string): boolean {
  if (relPath.startsWith("lib/client/")) {
    return true;
  }
  return /^["']use client["'](?:\s*;|\s|$)/.test(cleanedSource.trimStart());
}

test("invariant 1: src/types/ only contains type/interface declarations without lib or component imports", () => {
  const typeFiles = collectFiles(join(SRC_DIR, "types")).filter((file) => file.endsWith(".ts"));
  assert.ok(typeFiles.length > 0, "Expected at least one file in src/types/");

  const runtimeExportPattern =
    /^\s*export\s+(?:default\s+)?(?:const|let|var|function|async\s+function|class|enum)\b/m;
  const forbiddenTargetPattern = /^(?:lib|components)(?:$|\/)/;

  const violations: string[] = [];
  for (const file of typeFiles) {
    const rel = toPosixRelative(file);
    const cleaned = stripCommentsAndBom(readFileSync(file, "utf8"));
    if (runtimeExportPattern.test(cleaned)) {
      violations.push(`${rel}: contains runtime export`);
    }
    for (const spec of extractImportSpecifiers(cleaned)) {
      const target = resolveToSrcRelative(rel, spec);
      if (forbiddenTargetPattern.test(target)) {
        violations.push(`${rel}: forbidden import "${spec}"`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

test("invariant 2: src/lib/ never imports from components or app", () => {
  const libFiles = collectFiles(join(SRC_DIR, "lib")).filter(
    (file) => file.endsWith(".ts") || file.endsWith(".tsx"),
  );
  const forbiddenTargetPattern = /^(?:components|app)(?:$|\/)/;

  const violations: string[] = [];
  for (const file of libFiles) {
    const rel = toPosixRelative(file);
    const cleaned = stripCommentsAndBom(readFileSync(file, "utf8"));
    for (const spec of extractImportSpecifiers(cleaned)) {
      const target = resolveToSrcRelative(rel, spec);
      if (forbiddenTargetPattern.test(target)) {
        violations.push(`${rel}: forbidden import "${spec}"`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

test("invariant 3: root src/components/ has zero .tsx files", () => {
  const rootEntries = readdirSync(join(SRC_DIR, "components"), { withFileTypes: true });
  const rootTsxFiles = rootEntries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
    .map((entry) => entry.name);

  assert.deepEqual(rootTsxFiles, []);
});

test("invariant 4: zero 0-byte files exist anywhere under src/", () => {
  const allFiles = collectFiles(SRC_DIR);
  const emptyFiles = allFiles
    .filter((file) => statSync(file).size === 0)
    .map((file) => toPosixRelative(file));

  assert.deepEqual(emptyFiles, []);
});

test("invariant 5: client modules never import server-only db, query, or admin modules", () => {
  const sourceFiles = collectFiles(SRC_DIR).filter(
    (file) => file.endsWith(".ts") || file.endsWith(".tsx"),
  );
  const forbiddenServerTargetPattern = new RegExp(
    "^(?:lib/db(?:$|/)|.*\\.queries(?:$|/|\\.)|lib/admin/(?:auth|audit-log|queries|pack-import|explanation-pack)(?:$|/|\\.))",
  );

  const violations: string[] = [];
  for (const file of sourceFiles) {
    const rel = toPosixRelative(file);
    const cleaned = stripCommentsAndBom(readFileSync(file, "utf8"));
    if (!isClientModule(rel, cleaned)) {
      continue;
    }
    for (const spec of extractImportSpecifiers(cleaned)) {
      const target = resolveToSrcRelative(rel, spec);
      if (forbiddenServerTargetPattern.test(target) || /\.queries(?:$|\/|\.)/.test(spec)) {
        violations.push(`${rel}: client module imports server-only "${spec}"`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

test("invariant 6: every learner API route enforces getCurrentLearner server auth", () => {
  const apiRouteFiles = collectFiles(join(SRC_DIR, "app", "api")).filter((file) =>
    file.endsWith("route.ts"),
  );
  const violations: string[] = [];

  for (const file of apiRouteFiles) {
    const rel = toPosixRelative(file);
    if (rel.startsWith("app/api/admin/") || rel.startsWith("app/api/auth/")) {
      continue;
    }
    const cleaned = stripCommentsAndBom(readFileSync(file, "utf8"));
    const specs = extractImportSpecifiers(cleaned).map((s) => resolveToSrcRelative(rel, s));
    if (!specs.includes("lib/auth/learner-auth") || !/\bgetCurrentLearner\s*\(/.test(cleaned)) {
      violations.push(`${rel}: learner API route missing getCurrentLearner() guard`);
    }
  }

  assert.deepEqual(violations, []);
});

test("invariant 7: auth boundary transitions reset client cache cleanly, runners avoid post-push refresh, and mutations report errors", () => {
  const violations: string[] = [];

  const authForm = stripCommentsAndBom(
    readFileSync(join(SRC_DIR, "components", "auth", "AuthFormClient.tsx"), "utf8"),
  );
  if (!authForm.includes("window.location.assign(")) {
    violations.push("AuthFormClient.tsx: must use window.location.assign for clean auth boundary navigation");
  }

  const shell = stripCommentsAndBom(
    readFileSync(join(SRC_DIR, "components", "layout", "LearnerShell.tsx"), "utf8"),
  );
  if (!shell.includes("window.location.assign(") || !/\bres\.ok\b/.test(shell)) {
    violations.push("LearnerShell.tsx: logout must verify res.ok and use window.location.assign");
  }

  for (const runner of ["TestRunner.tsx", "PersonalityRunner.tsx", "PauliRunner.tsx", "DrawingRunner.tsx"]) {
    const src = stripCommentsAndBom(readFileSync(join(SRC_DIR, "components", "test", runner), "utf8"));
    if (src.includes("router.refresh()")) {
      violations.push(`${runner}: must not call router.refresh() on /test/[subtestId] during result push`);
    }
  }

  for (const [sub, file] of [
    ["dashboard", "DashboardRightPanel.tsx"],
    ["dashboard", "HistoryProgressView.tsx"],
    ["belajar", "LessonInteractiveFooter.tsx"],
  ] as const) {
    const src = readFileSync(join(SRC_DIR, "components", sub, file), "utf8");
    if (!src.includes('role="alert"')) {
      violations.push(`${file}: missing role="alert" feedback on mutation failure`);
    }
  }

  assert.deepEqual(violations, []);
});
