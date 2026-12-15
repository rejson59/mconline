#!/usr/bin/env node
/**
 * 4.47: Static TypeScript AST & React Rules of Hooks linter.
 *
 * Uses the repository's installed `typescript` compiler API directly so CI gets
 * deterministic AST verification with zero extra transitive dependencies:
 *  1. React Rules of Hooks — `use*` calls must occur only at the top level of
 *     a React component (PascalCase) or custom hook (`use*`), never inside
 *     conditionals, loops, switch branches, ternaries, logical short-circuits,
 *     or nested callbacks.
 *  2. Security hygiene — forbids `eval()`, `new Function()`, `document.write()`,
 *     `dangerouslySetInnerHTML`, and stray `debugger` statements in `src/`.
 *  3. Duplicate object-literal keys in `src/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');

/** @typedef {{ file: string; line: number; col: number; rule: string; message: string }} Finding */

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  /** @type {string[]} */
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

/** @param {string} name */
function isHookName(name) {
  return /^use[A-Z0-9_]/.test(name);
}

/** @param {string} name */
function isComponentOrHookName(name) {
  return /^[A-Z]/.test(name) || isHookName(name);
}

/**
 * Determine the declared name of a function-like node (declaration, variable initializer,
 * property assignment, or React.forwardRef/memo callback).
 * @param {ts.Node} fn
 * @returns {string | null}
 */
function functionName(fn) {
  if ((ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn)) && fn.name) {
    return fn.name.text;
  }
  const p = fn.parent;
  if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) {
    return p.name.text;
  }
  if (p && ts.isCallExpression(p)) {
    // e.g. const Foo = React.memo(function(...) {}) or forwardRef(...)
    const gp = p.parent;
    if (gp && ts.isVariableDeclaration(gp) && ts.isIdentifier(gp.name)) {
      const callee = p.expression.getText();
      if (/(memo|forwardRef)$/.test(callee)) return gp.name.text;
    }
  }
  if (p && ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)) {
    return p.name.text;
  }
  if (ts.isMethodDeclaration(fn) && ts.isIdentifier(fn.name)) {
    return fn.name.text;
  }
  return null;
}

/**
 * @param {ts.SourceFile} sf
 * @param {string} relPath
 * @returns {Finding[]}
 */
function lintFile(sf, relPath) {
  /** @type {Finding[]} */
  const findings = [];
  const isReactFile = relPath.endsWith('.tsx');

  /** @param {ts.Node} node @param {string} rule @param {string} message */
  const report = (node, rule, message) => {
    const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    findings.push({ file: relPath, line: pos.line + 1, col: pos.character + 1, rule, message });
  };

  /**
   * @param {ts.Node} node
   * @param {{ fnName: string | null; isComponentOrHook: boolean; conditionalDepth: number; fnDepth: number }} ctx
   */
  const visit = (node, ctx) => {
    if (ts.isDebuggerStatement(node)) {
      report(node, 'no-debugger', 'Unexpected debugger statement.');
    }

    // Security hygiene
    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === 'eval') {
        report(node, 'no-eval', 'Direct eval() is forbidden.');
      }
      if (
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === 'document' &&
        node.expression.name.text === 'write'
      ) {
        report(node, 'no-document-write', 'document.write() is forbidden.');
      }

      // React Rules of Hooks (in TSX files and any file importing react)
      let calleeName = null;
      if (ts.isIdentifier(node.expression)) {
        calleeName = node.expression.text;
      } else if (
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === 'React'
      ) {
        calleeName = node.expression.name.text;
      }
      if (isReactFile && calleeName && isHookName(calleeName)) {
        if (!ctx.isComponentOrHook) {
          report(
            node,
            'react-hooks/rules-of-hooks',
            `Hook "${calleeName}" called outside a React component or custom hook${ctx.fnName ? ` (inside "${ctx.fnName}")` : ''}.`,
          );
        } else if (ctx.conditionalDepth > 0) {
          report(
            node,
            'react-hooks/rules-of-hooks',
            `Hook "${calleeName}" called conditionally or inside a loop/branch.`,
          );
        }
      }
    }

    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Function') {
      report(node, 'no-new-func', 'new Function() is forbidden.');
    }

    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.name.text === 'dangerouslySetInnerHTML') {
      report(node, 'no-danger', 'dangerouslySetInnerHTML is forbidden.');
    }

    // Duplicate keys in object literals
    if (ts.isObjectLiteralExpression(node)) {
      const seen = new Set();
      for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop) || ts.isMethodDeclaration(prop)) {
          let key = null;
          if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) || ts.isNumericLiteral(prop.name)) {
            key = prop.name.text;
          }
          if (key !== null) {
            if (seen.has(key)) {
              report(prop.name, 'no-dupe-keys', `Duplicate property "${key}" in object literal.`);
            } else {
              seen.add(key);
            }
          }
        }
      }
    }

    // Function boundary transitions
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node) ||
      ts.isMethodDeclaration(node)
    ) {
      const name = functionName(node);
      const isTopComponentOrHook = ctx.fnDepth === 0 && !!name && isComponentOrHookName(name);
      const nextCtx = {
        fnName: name,
        isComponentOrHook: isTopComponentOrHook,
        conditionalDepth: 0,
        fnDepth: ctx.fnDepth + 1,
      };
      ts.forEachChild(node, (child) => visit(child, nextCtx));
      return;
    }

    // Conditional / loop / branch boundaries inside components & hooks
    if (
      ts.isIfStatement(node) ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isSwitchStatement(node) ||
      ts.isConditionalExpression(node)
    ) {
      const branchCtx = { ...ctx, conditionalDepth: ctx.conditionalDepth + 1 };
      ts.forEachChild(node, (child) => visit(child, branchCtx));
      return;
    }

    if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      visit(node.left, ctx);
      visit(node.right, { ...ctx, conditionalDepth: ctx.conditionalDepth + 1 });
      return;
    }

    // Early return before a hook inside a component/hook body
    ts.forEachChild(node, (child) => visit(child, ctx));
  };

  // Also check for hooks called after an early top-level `return` inside component/hook block bodies
  /** @param {ts.Node} node */
  const checkEarlyReturnHooks = (node) => {
    if (
      isReactFile &&
      (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node)) &&
      node.body &&
      ts.isBlock(node.body)
    ) {
      const name = functionName(node);
      if (name && isComponentOrHookName(name)) {
        let sawConditionalReturn = false;
        const containsReturn = (n) => {
          if (ts.isFunctionLike(n)) return false;
          if (ts.isReturnStatement(n)) return true;
          let found = false;
          ts.forEachChild(n, (c) => {
            if (!found && containsReturn(c)) found = true;
          });
          return found;
        };
        const findDirectHook = (n) => {
          if (ts.isFunctionLike(n)) return null;
          if (ts.isCallExpression(n)) {
            const cname = ts.isIdentifier(n.expression)
              ? n.expression.text
              : ts.isPropertyAccessExpression(n.expression) &&
                  ts.isIdentifier(n.expression.expression) &&
                  n.expression.expression.text === 'React'
                ? n.expression.name.text
                : null;
            if (cname && isHookName(cname)) return { node: n, name: cname };
          }
          let found = null;
          ts.forEachChild(n, (c) => {
            if (!found) found = findDirectHook(c);
          });
          return found;
        };
        for (const stmt of node.body.statements) {
          if (sawConditionalReturn) {
            const hook = findDirectHook(stmt);
            if (hook) {
              report(
                hook.node,
                'react-hooks/rules-of-hooks',
                `Hook "${hook.name}" is called after a conditional return in "${name}".`,
              );
            }
          }
          if (!ts.isReturnStatement(stmt) && containsReturn(stmt)) {
            sawConditionalReturn = true;
          }
        }
      }
    }
    ts.forEachChild(node, checkEarlyReturnHooks);
  };

  visit(sf, { fnName: null, isComponentOrHook: false, conditionalDepth: 0, fnDepth: 0 });
  checkEarlyReturnHooks(sf);
  return findings;
}

const files = walk(SRC_DIR);
/** @type {Finding[]} */
const allFindings = [];
for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  allFindings.push(...lintFile(sf, rel));
}

if (allFindings.length > 0) {
  for (const f of allFindings) {
    console.error(`${f.file}:${f.line}:${f.col}  error  ${f.message}  (${f.rule})`);
  }
  console.error(`\nLint failed: ${allFindings.length} issue(s) across ${files.length} files.`);
  process.exit(1);
}

console.log(`Lint passed: ${files.length} TypeScript/TSX files checked (0 issues).`);
