#!/usr/bin/env node
/**
 * Combined #15 + #16 + #17 migration.
 *
 * For every app/api/**\/route.ts:
 *  - Replace `NextResponse.json({ error: "<literal>" }, { status: <int> })`
 *    with the matching shortcut from `@/lib/http/errors`:
 *      401 → unauthorized
 *      403 → forbidden
 *      404 → notFound
 *      400 → badRequest (or validationError if msg looks like validation)
 *      409 → conflict
 *      500 OUTSIDE catch → internalError
 *      500 INSIDE a top-level catch block → handleApiError(err, request, undefined, msg)
 *      503 → unavailable
 *      Other status / dynamic status → errorResponse(msg, status, "BAD_REQUEST")
 *
 *  - Add missing imports to the top of the file.
 *  - Skip non-literal errors and calls with extra fields beyond `error`+optional `details`.
 *  - Skip __tests__/ files. Skip lib/http/* themselves.
 *
 * SAFETY:
 *  - Writes a per-file `.bak` next to each modified file so we can recover.
 *  - DOES NOT touch git. Ever.
 *  - DOES NOT delete or move files.
 *  - Reports a summary at the end.
 */

const fs = require("node:fs");
const path = require("node:path");

const ROOT = process.cwd();
const APP_API = path.join(ROOT, "app", "api");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__" || e.name === "node_modules") continue;
      walk(p, out);
    } else if (e.isFile() && e.name === "route.ts") {
      out.push(p);
    }
  }
  return out;
}

/** Detect whether the body looks like a validation message (rough heuristic). */
function looksLikeValidation(msg) {
  return /(验证|格式|无效|必填|参数|长度|超过|至少|UUID|email)/.test(msg);
}

/** Get the request param name from a handler signature directly above. */
function detectRequestParam(src, pos) {
  // walk back to find the nearest `export async function METHOD(<param>...`
  const head = src.slice(0, pos);
  const m = head.match(/export\s+async\s+function\s+(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*\(\s*(\w+)/g);
  if (!m || !m.length) return null;
  const last = m[m.length - 1];
  const inner = last.match(/\(\s*(\w+)/);
  return inner ? inner[1] : null;
}

/**
 * Detect whether the call site at `pos` sits inside a catch block.
 * Simple heuristic: scan backwards for the nearest `} catch` vs `try {`.
 * If the latest is a catch and we haven't passed the matching closing `}`,
 * we are inside a catch.
 *
 * We use line-based scanning + brace depth.
 */
function isInsideCatch(src, callStart) {
  // Find all `} catch` occurrences before callStart with their position.
  const re = /\}\s*catch\b[^{]*\{/g;
  let lastCatch = null;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index >= callStart) break;
    lastCatch = { start: m.index, bodyStart: re.lastIndex };
  }
  if (!lastCatch) return false;
  // From bodyStart, track braces until we find the matching close.
  let depth = 1;
  let i = lastCatch.bodyStart;
  while (i < src.length && depth > 0) {
    const c = src[i];
    if (c === "{") depth++;
    else if (c === "}") depth--;
    if (depth === 0) break;
    if (i > callStart && depth >= 1) {
      // callStart is inside this catch (we haven't closed it yet by the time we
      // crossed callStart)
      return true;
    }
    i++;
  }
  // If callStart < i (we found the closing brace after callStart), it's inside.
  return callStart < i;
}

/** Find catch param name for the catch enclosing `callStart`. */
function catchParam(src, callStart) {
  const re = /\}\s*catch\s*(?:\(\s*([^)]*)\s*\))?\s*\{/g;
  let last = null;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index >= callStart) break;
    last = m;
  }
  if (!last) return null;
  const raw = (last[1] || "").trim();
  if (!raw) return null;
  // Strip type annotation `: unknown` if present
  return raw.split(":")[0].trim() || null;
}

/** Find the start of the catch block (the `} catch` token) enclosing callStart. */
function findCatchOpen(src, callStart) {
  const re = /\}\s*catch\b[^{]*\{/g;
  let last = null;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index >= callStart) break;
    last = m;
  }
  return last;
}

const HELPER_BY_STATUS = {
  400: "badRequest",
  401: "unauthorized",
  403: "forbidden",
  404: "notFound",
  409: "conflict",
  500: "internalError",
  503: "unavailable",
};

const DEFAULTS = {
  unauthorized: "未授权",
  forbidden: "无权操作",
  notFound: "资源不存在",
  badRequest: "请求无效",
  validationError: "参数验证失败",
  conflict: "资源冲突",
  internalError: "服务器内部错误",
  unavailable: "服务暂不可用",
};

function escapeForTemplate(s) {
  // Already a JS string literal value — caller passes the literal source.
  return s;
}

function migrateFile(filePath) {
  let src = fs.readFileSync(filePath, "utf8");
  const original = src;

  const usedHelpers = new Set();
  let usedHandleApiError = false;
  let usedErrorResponse = false;
  let migratedCount = 0;
  let skippedCount = 0;

  // Pattern: NextResponse.json(<obj>, { status: <number> })
  // We scan with a regex but parse the object manually to handle templates etc.
  const callRe = /NextResponse\.json\s*\(\s*\{([\s\S]*?)\}\s*,\s*\{\s*status\s*:\s*([^}]+?)\s*\}\s*\)/g;

  /** Mutations recorded as [start, end, replacement] then applied in reverse. */
  const edits = [];

  let m;
  while ((m = callRe.exec(src)) !== null) {
    const objBody = m[1].trim();
    const statusExpr = m[2].trim();
    const callStart = m.index;
    const callEnd = callRe.lastIndex;

    // Only handle objects that start with `error:` (could be string literal or template literal)
    // Skip when error value is non-literal expression
    // Allow optional `, details: <expr>` after the literal.

    // Cheap parse: look for `error: <stringLiteral>` and optional `, details: <expr>`
    // Reject if there are other keys.
    const errorMatch = objBody.match(/^error\s*:\s*("[^"]*"|'[^']*'|`[^`]*`)\s*(,\s*details\s*:\s*([\s\S]+?))?\s*$/);
    if (!errorMatch) {
      skippedCount++;
      continue;
    }

    const msgLiteral = errorMatch[1]; // raw quoted literal including quotes
    const detailsExpr = errorMatch[3] ? errorMatch[3].trim() : null;

    // Decode msg content roughly (only used for heuristic)
    const msgInner = msgLiteral.slice(1, -1);

    // Resolve status number (literal int only — dynamic exprs use errorResponse)
    let helper = null;
    let statusNum = null;
    if (/^\d+$/.test(statusExpr)) {
      statusNum = parseInt(statusExpr, 10);
      helper = HELPER_BY_STATUS[statusNum];
      if (statusNum === 400 && looksLikeValidation(msgInner)) {
        helper = "validationError";
      }
    }

    let replacement = null;
    if (helper) {
      // Special: 500 INSIDE a catch → handleApiError
      if (helper === "internalError" && isInsideCatch(src, callStart)) {
        const reqParam = detectRequestParam(src, callStart) || "request";
        const errParam = catchParam(src, callStart) || "_err";
        const userMsgArg =
          msgInner === DEFAULTS.internalError
            ? ""
            : `, undefined, ${msgLiteral}`;
        // If catch has no param name, we need to inject one.
        // We'll address that as a separate edit (rewrite the `} catch {` token).
        const catchOpen = findCatchOpen(src, callStart);
        if (catchOpen) {
          const catchToken = catchOpen[0];
          if (/catch\s*\{/.test(catchToken)) {
            // rewrite `} catch {` → `} catch (err) {`
            const newCatch = catchToken.replace(/catch\s*\{/, "catch (err) {");
            edits.push({
              start: catchOpen.index,
              end: catchOpen.index + catchToken.length,
              text: newCatch,
              kind: "catch-rewrite",
            });
          }
        }
        replacement = `handleApiError(${errParam === "_err" ? "err" : errParam}, ${reqParam}${userMsgArg})`;
        usedHandleApiError = true;
      } else {
        // Plain helper call
        const isDefault = msgInner === DEFAULTS[helper];
        const args = [];
        if (!isDefault) args.push(msgLiteral);
        if (detailsExpr && (helper === "badRequest" || helper === "validationError")) {
          if (args.length === 0) args.push(msgLiteral); // need to supply msg before details
          args.push(detailsExpr);
        } else if (detailsExpr) {
          // helper doesn't accept details — fall back to errorResponse to preserve them
          replacement = `errorResponse(${msgLiteral}, ${statusNum}, ${JSON.stringify(helperToCode(helper))}, ${detailsExpr})`;
          usedErrorResponse = true;
        }
        if (!replacement) {
          replacement = `${helper}(${args.join(", ")})`;
          usedHelpers.add(helper);
        }
      }
    } else {
      // Dynamic status or unknown — use errorResponse
      replacement = `errorResponse(${msgLiteral}, ${statusExpr}, "BAD_REQUEST"${detailsExpr ? `, ${detailsExpr}` : ""})`;
      usedErrorResponse = true;
    }

    edits.push({ start: callStart, end: callEnd, text: replacement, kind: "call" });
    migratedCount++;
  }

  if (migratedCount === 0) return { filePath, migrated: 0, skipped: skippedCount };

  // Dedupe and sort edits by start, descending, applying call-rewrites first.
  // Catch-rewrites and call-rewrites may overlap; apply call rewrites first because
  // they sit AFTER the catch token, and applying in reverse order preserves indices.
  edits.sort((a, b) => b.start - a.start);
  let out = src;
  // Dedupe catch-rewrites (same start)
  const seen = new Set();
  for (const e of edits) {
    const key = `${e.start}-${e.end}-${e.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }

  // Inject imports
  const importsToAdd = [];
  if (usedHelpers.size || usedErrorResponse) {
    const names = [];
    if (usedErrorResponse) names.push("errorResponse");
    for (const h of usedHelpers) names.push(h);
    // Don't import what's already imported
    const existingMatch = out.match(/import\s*\{([^}]*)\}\s*from\s*["']@\/lib\/http\/errors["']/);
    if (existingMatch) {
      const existing = existingMatch[1].split(",").map((s) => s.trim()).filter(Boolean);
      const merged = Array.from(new Set([...existing, ...names])).sort();
      const newImport = `import { ${merged.join(", ")} } from "@/lib/http/errors"`;
      out = out.replace(existingMatch[0], newImport);
    } else {
      importsToAdd.push(`import { ${names.sort().join(", ")} } from "@/lib/http/errors";`);
    }
  }
  if (usedHandleApiError) {
    if (!/from\s+["']@\/lib\/http\/handle-error["']/.test(out)) {
      importsToAdd.push(`import { handleApiError } from "@/lib/http/handle-error";`);
    }
  }
  if (importsToAdd.length) {
    // Insert after the last existing top-level import
    const importRe = /^import[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm;
    let lastImportEnd = 0;
    let im;
    while ((im = importRe.exec(out)) !== null) {
      lastImportEnd = importRe.lastIndex;
    }
    out = out.slice(0, lastImportEnd) + "\n" + importsToAdd.join("\n") + out.slice(lastImportEnd);
  }

  if (out !== original) {
    fs.writeFileSync(filePath + ".bak", original);
    fs.writeFileSync(filePath, out);
  }

  return { filePath, migrated: migratedCount, skipped: skippedCount };
}

function helperToCode(helper) {
  return {
    unauthorized: "UNAUTHORIZED",
    forbidden: "FORBIDDEN",
    notFound: "NOT_FOUND",
    badRequest: "BAD_REQUEST",
    validationError: "VALIDATION_ERROR",
    conflict: "CONFLICT",
    internalError: "INTERNAL_ERROR",
    unavailable: "UNAVAILABLE",
  }[helper] || "BAD_REQUEST";
}

// MAIN
const files = walk(APP_API);
let totalMigrated = 0;
let totalSkipped = 0;
const perFile = [];
for (const f of files) {
  try {
    const r = migrateFile(f);
    totalMigrated += r.migrated;
    totalSkipped += r.skipped;
    if (r.migrated > 0) perFile.push(r);
  } catch (e) {
    console.error("FAILED:", f, e.message);
  }
}

console.log(`\nMigrated calls: ${totalMigrated}`);
console.log(`Skipped (non-literal/extra fields): ${totalSkipped}`);
console.log(`Files touched: ${perFile.length}`);
