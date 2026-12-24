// Source checks for the interface package, run by `source.test.ts` (UI-M4, UI-M6).
// They read source text with the TypeScript parser; nothing here ships.
//
// 1. No visible text in code: text between tags, a string in a text-bearing attribute, a
//    string or template with letters or digits rendered as a child, or any Cyrillic string.
// 2. Every text key written in code exists in the Russian catalogue.
// 3. Imports stay inside the allowed set.

import ts from "typescript";

export interface Finding {
  readonly file: string;
  readonly line: number;
  readonly rule: "literal-text" | "unknown-key" | "import";
  readonly detail: string;
}

/** Attributes whose value the player reads or hears. */
const TEXT_ATTRIBUTES = new Set([
  "title", "alt", "placeholder", "label", "aria-label", "aria-description", "aria-placeholder",
  "aria-roledescription", "aria-valuetext",
]);

const WORDLIKE = /[\p{L}\p{N}]/u;
const CYRILLIC = /[\u0400-\u04FF]/;
const KEY_SHAPE = /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/;
const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken,
]);

/** Module specifiers the interface must not import (UI-M4, REN-X6), with the reason. */
const FORBIDDEN_IMPORTS: readonly (readonly [RegExp, string])[] = [
  [/^@babylonjs(\/|$)/, "the engine"],
  [/^@rc\/(render-babylon|save|audio|map-tools|asset-kit|game)(\/|$)/, "a package the interface must not know"],
  [/^@rc\/[^/]+\/.+/, "a package's internals; use its entry point"],
  [/^node:/, "a Node API"],
];

function parse(file: string, text: string): ts.SourceFile {
  return ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

const literalText = (node: ts.Node): string | null => {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((span) => span.literal.text).join("");
  return null;
};

/** Literals with letters or digits that a rendered expression can evaluate to. */
function renderedLiterals(expression: ts.Node, found: ts.Node[]): void {
  const text = literalText(expression);
  if (text !== null) {
    if (WORDLIKE.test(text)) found.push(expression);
    return;
  }
  if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression) || ts.isNonNullExpression(expression)) {
    renderedLiterals(expression.expression, found);
  } else if (ts.isConditionalExpression(expression)) {
    renderedLiterals(expression.whenTrue, found);
    renderedLiterals(expression.whenFalse, found);
  } else if (ts.isBinaryExpression(expression) && !COMPARISONS.has(expression.operatorToken.kind)) {
    renderedLiterals(expression.left, found);
    renderedLiterals(expression.right, found);
  } else if (ts.isArrayLiteralExpression(expression)) {
    for (const element of expression.elements) renderedLiterals(element, found);
  }
  // Calls (`t("key")`), names and nested tags are not literals; tags are visited on their own.
}

export function scanSource(file: string, text: string, catalogue: Readonly<Record<string, string>>): Finding[] {
  const source = parse(file, text);
  const findings: Finding[] = [];
  const namespaces = new Set(Object.keys(catalogue).map((key) => key.split(".")[0] ?? ""));
  const add = (node: ts.Node, rule: Finding["rule"], detail: string): void => {
    findings.push({ file, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, rule, detail });
  };
  const knownKey = (key: string): boolean => Object.hasOwn(catalogue, key) || Object.hasOwn(catalogue, `${key}.other`);

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const from = node.moduleSpecifier.text;
      for (const [pattern, reason] of FORBIDDEN_IMPORTS) {
        if (pattern.test(from)) add(node, "import", `"${from}" is ${reason}`);
      }
      if (from === "@rc/sim-core" && node.importClause?.isTypeOnly !== true) {
        add(node, "import", "the interface takes only types from @rc/sim-core; it acts through the bridge");
      }
      return;
    }
    if (ts.isJsxText(node)) {
      if (node.text.trim() !== "") add(node, "literal-text", `text between tags: "${node.text.trim()}"`);
    } else if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.has(node.name.getText(source)) && node.initializer !== undefined) {
      const found: ts.Node[] = [];
      if (ts.isStringLiteral(node.initializer)) found.push(node.initializer);
      else if (ts.isJsxExpression(node.initializer) && node.initializer.expression !== undefined) renderedLiterals(node.initializer.expression, found);
      for (const literal of found) add(literal, "literal-text", `text in attribute ${node.name.getText(source)}: ${literal.getText(source)}`);
    } else if (ts.isJsxExpression(node) && node.expression !== undefined && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      const found: ts.Node[] = [];
      renderedLiterals(node.expression, found);
      for (const literal of found) add(literal, "literal-text", `text rendered from code: ${literal.getText(source)}`);
    }

    const text = literalText(node);
    if (text !== null && CYRILLIC.test(text)) add(node, "literal-text", `Russian text in code: ${node.getText(source)}`);
    if (ts.isStringLiteral(node) && KEY_SHAPE.test(node.text) && namespaces.has(node.text.split(".")[0] ?? "") && !knownKey(node.text)) {
      add(node, "unknown-key", `"${node.text}" is not in ru.json`);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && (node.expression.text === "t" || node.expression.text === "tp")) {
      const first = node.arguments[0];
      if (first !== undefined && ts.isStringLiteral(first)) {
        const wanted = node.expression.text === "tp" ? `${first.text}.other` : first.text;
        if (!Object.hasOwn(catalogue, wanted)) add(first, "unknown-key", `"${wanted}" is not in ru.json`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return findings;
}
