import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { previewTabName, writePreviewTabName } from "./preview-tab-name.mjs";
import { versionAppFiles } from "./version-app-files.mjs";

// The last release of the former GitHub Pages version series.
// Count only first-parent mainline commits after this fixed anchor.
// Unlike a mutable latest-tag lookup, this gives a stable version to each main commit.
const baselineTag = "mq-prod-v0.3.61";
const baselineVersion = [0, 3, 61];
// The main commit that first added this file is 0.4.0. Finding it from history
// keeps the number right even if other PRs are merged before that one.
const seriesFile = ".github/release-series/0.4.md";
const seriesVersion = [0, 4, 0];
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const commit = (process.env.CF_PAGES_COMMIT_SHA || git("rev-parse", "HEAD")).trim();
const branch = (process.env.CF_PAGES_BRANCH || git("branch", "--show-current")).trim();
if (!/^[a-f0-9]{40}$/.test(commit)) throw Error("A full Git commit SHA is required");
if (!branch) throw Error("Cannot determine deployment branch");
const environment = branch === "main" ? "production" : "preview";
// Cloudflare Git clones can be shallow. Fetch main history and the pinned release
// anchor so the version is calculated from real ancestry rather than guesswork.
try { git("rev-parse", "--is-shallow-repository") === "true" && git("fetch", "--unshallow", "origin"); } catch { /* full-history clone */ }
git("fetch", "--no-tags", "origin", "main");
git("fetch", "--no-tags", "origin", "tag", baselineTag);
const anchor = git("rev-parse", baselineTag);
const main = git("rev-parse", "refs/remotes/origin/main");
const releaseCommit = environment === "production" ? commit : main;
git("merge-base", "--is-ancestor", anchor, releaseCommit);
if (environment === "production") {
  // Do not accidentally version another branch as a production release.
  git("merge-base", "--is-ancestor", releaseCommit, main);
}
const seriesStart = git("log", "--first-parent", "--diff-merges=first-parent", "--no-renames", "--diff-filter=A",
  "--reverse", "--format=%H", `${anchor}..${releaseCommit}`, "--", seriesFile).split("\n")[0];
const [base, start] = seriesStart ? [seriesVersion, seriesStart] : [baselineVersion, anchor];
const offset = Number(git("rev-list", "--first-parent", "--count", `${start}..${releaseCommit}`));
if (!Number.isSafeInteger(offset) || offset < 0) throw Error("Invalid release ancestry count");
const version = [base[0], base[1], base[2] + offset].join(".");
const meta = { schemaVersion: 1, environment, version, commit, branch, releaseCommit,
  versionSource: seriesStart ? "first-parent-main-since-0.4.0" : "first-parent-main-since-mq-prod-v0.3.61" };
writeFileSync("dist/release-meta.json", JSON.stringify(meta, null, 2) + "\n");
console.log("Cloudflare release metadata:", JSON.stringify(meta));
console.log("Versioned app file references:", versionAppFiles("dist"));
if (environment === "preview") {
  try {
    const name = previewTabName(git("log", "--no-merges", "--format=%B%x00", `${main}..${commit}`).split("\0").filter((message) => message.trim()));
    if (name) writePreviewTabName("dist", name);
    console.log("Preview tab name:", name);
  } catch (error) { console.log("Preview tab name was not set:", error.message); } // A name must never stop the deployment.
}
