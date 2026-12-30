#!/usr/bin/env node
// 静的チェック（MQ-149）。動かす前に分かる確実な誤りを、PR の自動チェックと手元の両方で同じように調べる。
//   node scripts/static-check/run.mjs
// 道具（ESLint）は版を固定して、リポジトリの外の一時フォルダに入れる。リポジトリには何も残さない。
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createConfig, crossFileGlobals, htmlFiles, knownFindings, scriptPatterns, toolVersions } from "./config.mjs";
import windowGlobalsPlugin from "./window-globals-rule.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function installedVersion(dir, name) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, "node_modules", name, "package.json"), "utf8")).version; }
  catch { return null; }
}

function prepareTools() {
  const label = Object.entries(toolVersions).map(([name, version]) => `${name}-${version}`).join("_");
  const dir = process.env.MQ_STATIC_CHECK_TOOLS || path.join(os.tmpdir(), "mq-static-check", label);
  if (Object.entries(toolVersions).some(([name, version]) => installedVersion(dir, name) !== version)) {
    fs.mkdirSync(dir, { recursive: true });
    const specs = Object.entries(toolVersions).map(([name, version]) => `${name}@${version}`);
    console.log(`道具を用意します: ${specs.join(" ")} → ${dir}`);
    execFileSync("npm", ["install", "--prefix", dir, "--no-save", "--no-package-lock", "--no-audit", "--no-fund", "--ignore-scripts", ...specs],
      { stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" });
  }
  const require = createRequire(path.join(dir, "noop.js"));
  return { ESLint: require("eslint").ESLint, globals: require("globals") };
}

function listScripts() {
  const out = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...scriptPatterns], { cwd: repo, encoding: "utf8" });
  return [...new Set(out.split("\0").filter(Boolean))].filter(file => fs.existsSync(path.join(repo, file))).sort();
}

// HTML のインラインスクリプトを取り出す。行番号が HTML と同じになるよう、前を空行で埋める。
export function inlineScripts(html) {
  const blocks = [];
  const pattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  for (let match; (match = pattern.exec(html));) {
    const [, attributes, body] = match;
    if (/\bsrc\s*=/i.test(attributes) || !body.trim()) continue;
    const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1].toLowerCase();
    if (type && !["module", "text/javascript", "application/javascript"].includes(type)) continue;
    const bodyStart = match.index + match[0].indexOf(">") + 1;
    const linesBefore = html.slice(0, bodyStart).split("\n").length - 1;
    blocks.push({ text: "\n".repeat(linesBefore) + body, module: type === "module" });
  }
  return blocks;
}

// config.mjs の一覧にあるのに、どこでも定義されていない名前を探す。
function undefinedCrossFileGlobals(sources) {
  const defined = new Set();
  for (const text of sources) {
    for (const match of text.matchAll(/\b(?:window|globalThis|self|root)\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) defined.add(match[1]);
  }
  return crossFileGlobals.filter(name => !defined.has(name));
}

async function main() {
  const { ESLint, globals } = prepareTools();
  const eslint = new ESLint({
    cwd: repo,
    overrideConfigFile: true,
    overrideConfig: createConfig({ globals, windowGlobalsPlugin }),
    ignore: false,
    errorOnUnmatchedPattern: true,
  });

  const scripts = listScripts();
  const results = await eslint.lintFiles(scripts);
  const distSources = scripts.filter(file => file.startsWith("dist/")).map(file => fs.readFileSync(path.join(repo, file), "utf8"));
  let inlineCount = 0;
  for (const file of htmlFiles) {
    const html = fs.readFileSync(path.join(repo, file), "utf8");
    const blocks = inlineScripts(html);
    if (!blocks.length) throw new Error(`${file} からインラインスクリプトを取り出せませんでした。`);
    if (file.startsWith("dist/")) distSources.push(html);
    for (const [index, block] of blocks.entries()) {
      inlineCount++;
      results.push(...await eslint.lintText(block.text, { filePath: path.join(repo, file, `inline-${index + 1}.js`) }));
    }
  }
  if (!scripts.includes("dist/app.js")) throw new Error("dist/app.js が対象に入っていません。");

  const findings = [];
  for (const result of results) {
    const relative = path.relative(repo, result.filePath).split(path.sep).join("/");
    // インラインスクリプトは、元の HTML の名前で報告する。
    const file = relative.replace(/\/inline-\d+\.js$/, "");
    const lines = (result.source ?? (fs.existsSync(result.filePath) ? fs.readFileSync(result.filePath, "utf8") : "")).split("\n");
    for (const message of result.messages) {
      findings.push({
        file,
        line: message.line,
        column: message.column,
        // ルール名が無いものは、構文エラーなど「調べられなかった」ことを表す。
        rule: message.ruleId || "syntax",
        message: message.message,
        excerpt: (lines[message.line - 1] || "").trim().slice(0, 160),
      });
    }
  }

  const problems = [];
  const known = [];
  const remaining = new Set(findings);
  for (const entry of knownFindings) {
    const matched = findings.filter(finding => finding.file === entry.file && finding.rule === entry.rule);
    if (matched.length === entry.count) {
      for (const finding of matched) { remaining.delete(finding); known.push({ ...finding, reason: entry.reason }); }
    } else if (matched.length < entry.count) {
      for (const finding of matched) remaining.delete(finding);
      problems.push(`既知の指摘が減りました: ${entry.file} の ${entry.rule} は ${entry.count} 件のはずが ${matched.length} 件です。scripts/static-check/config.mjs の knownFindings を実際の件数に合わせてください（0 件なら消す）。`);
    } else {
      problems.push(`${entry.file} の ${entry.rule} が ${entry.count} 件から ${matched.length} 件に増えました。下の一覧のうち、新しく入った分を直してください。`);
    }
  }
  const format = finding => `${finding.file}:${finding.line}:${finding.column}  ${finding.rule}  ${finding.message}\n    ${finding.excerpt}`;
  for (const finding of remaining) problems.push(format(finding));
  for (const name of undefinedCrossFileGlobals(distSources)) {
    problems.push(`scripts/static-check/config.mjs の crossFileGlobals にある '${name}' は、dist/ のどこでも定義されていません。一覧から消すか、名前を確かめてください。`);
  }

  if (known.length) {
    console.log(`既知の指摘（${known.length} 件。scripts/static-check/config.mjs の knownFindings）:`);
    for (const finding of known) console.log(`  ${format(finding)}\n    理由: ${finding.reason}`);
  }
  console.log(`静的チェック: スクリプト ${scripts.length} 本、インラインスクリプト ${inlineCount} 個を調べました。`);
  if (problems.length) {
    console.error(`\n失敗: ${problems.length} 件\n`);
    for (const problem of problems) console.error(problem + "\n");
    process.exitCode = 1;
  } else {
    console.log("成功: 新しい指摘はありません。");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 2; });
}
