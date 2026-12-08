import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";

const HEADING_LEVEL = "selects a heading by level; find it by its name instead";
const FIXED_WAIT =
  "waits a fixed time; wait for what the user sees or the event instead";
const SINGLE_FILE_CHOOSER =
  "waits for one file chooser; open it through FileChoosers instead";
const CLOCK_READ =
  "reads the clock directly; take the instant from the wallClock fixture";
const SKIPPED_DIRECTORIES = new Set([
  "node_modules",
  "playwright-report",
  "test-results",
]);

function calleeOf(call) {
  const { expression } = call;
  if (ts.isIdentifier(expression)) return expression;
  if (ts.isPropertyAccessExpression(expression)) return expression.name;
  return undefined;
}

function hasProperty(options, name) {
  return (
    options !== undefined &&
    ts.isObjectLiteralExpression(options) &&
    options.properties.some((property) => property.name?.getText() === name)
  );
}

function firstArgumentIs(call, text) {
  const [first] = call.arguments;

  return (
    first !== undefined && ts.isStringLiteralLike(first) && first.text === text
  );
}

function selectsHeadingByLevel(call, callee) {
  return (
    callee.text === "getByRole" &&
    firstArgumentIs(call, "heading") &&
    hasProperty(call.arguments[1], "level")
  );
}

function waitsForOneFileChooser(call, callee) {
  return callee.text === "waitForEvent" && firstArgumentIs(call, "filechooser");
}

function waitsFixedTime(call, callee) {
  const isGlobalSetTimeout =
    ts.isIdentifier(call.expression) && callee.text === "setTimeout";

  return callee.text === "waitForTimeout" || isGlobalSetTimeout;
}

function problemOf(call, callee) {
  if (selectsHeadingByLevel(call, callee)) return HEADING_LEVEL;
  if (waitsFixedTime(call, callee)) return FIXED_WAIT;
  if (waitsForOneFileChooser(call, callee)) return SINGLE_FILE_CHOOSER;
  return undefined;
}

function isJourney(fileName) {
  return fileName.split(/[\\/]/).includes("journeys");
}

function readsClockNow(node) {
  const { expression } = node;

  return (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "Date" &&
    expression.name.text === "now"
  );
}

function readsClock(node) {
  if (ts.isCallExpression(node)) return readsClockNow(node);

  return (
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "Date" &&
    (node.arguments?.length ?? 0) === 0
  );
}

export function auditFragileE2ePatternsInSource(fileName, text) {
  const source = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
  );
  const problems = [];
  const visit = (node) => {
    const callee = ts.isCallExpression(node) ? calleeOf(node) : undefined;
    const problem = callee && problemOf(node, callee);
    if (problem !== undefined) {
      const { line } = source.getLineAndCharacterOfPosition(callee.getStart());
      problems.push(`${fileName}:${line + 1}: ${problem}`);
    }
    if (isJourney(fileName) && readsClock(node)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      problems.push(`${fileName}:${line + 1}: ${CLOCK_READ}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return problems;
}

function typeScriptFilesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => !SKIPPED_DIRECTORIES.has(entry.name))
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return typeScriptFilesUnder(path);
      return entry.name.endsWith(".ts") ? [path] : [];
    });
}

export function auditFragileE2ePatterns(directory) {
  return typeScriptFilesUnder(directory)
    .sort()
    .flatMap((path) =>
      auditFragileE2ePatternsInSource(
        relative(directory, path),
        readFileSync(path, "utf8"),
      ),
    );
}
