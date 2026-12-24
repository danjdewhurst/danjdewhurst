import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const README_PATH = new URL("../README.md", import.meta.url);
const START = "<!-- featured-projects:start -->";
const END = "<!-- featured-projects:end -->";
const OWNERS = ["forjd", "danjdewhurst"];
const MAX_PROJECTS = 10;
// Set entries are lowercased so that comparisons are case-insensitive.
const lowercaseSet = (values) => new Set(values.map((value) => value.toLowerCase()));
const EXCLUDED_REPOS = lowercaseSet(["danjdewhurst/danjdewhurst"]);
// Repo names to skip for every owner, such as org profile and community health repos.
const EXCLUDED_REPO_NAMES = lowercaseSet([".github"]);
const summaries = new Map([
  ["danjdewhurst/story-skills", "Tools for planning stories and checking continuity in Markdown."],
  ["forjd/better-writing", "A prose editing skill, now replaced by [Blue Pencil](https://github.com/danjdewhurst/blue-pencil)."],
  ["forjd/agenthint", "Detects which AI agent is running a command so the CLI can adapt its output."],
  ["danjdewhurst/blue-pencil", "An editing skill that preserves the writer’s voice."],
  ["danjdewhurst/simwren", "A TypeScript engine for building browser games with AI agents."],
  ["danjdewhurst/bugsweep", "Uses a laptop to check for radio signals from nearby devices."],
  ["danjdewhurst/config-template", "Shared shell settings and AI agent instructions for macOS and Linux."],
  ["forjd/licenses-cli", "Generates licence files from the command line."],
  ["forjd/trending-repos", "Tracks how many days each project trends on GitHub."],
  ["danjdewhurst/emberstead", "A two-player woodland survival game built with Simwren."],
]);

const token = process.env.GITHUB_TOKEN;

async function github(path) {
  const response = await fetch(`https://api.github.com/${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed: ${response.status} ${response.statusText} for ${path}`);
  }

  return response.json();
}

async function fetchRepos(owner) {
  const isOrg = owner === "forjd";
  const path = isOrg
    ? `orgs/${owner}/repos?type=public&sort=updated&per_page=100`
    : `users/${owner}/repos?type=public&sort=updated&per_page=100`;

  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await github(`${path}&page=${page}`);
    repos.push(...batch);
    if (batch.length < 100) return repos;
  }
}

function cleanDescription(description) {
  return (description || "Open source project")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\\+(?=\|)/g, (slashes) => slashes.repeat(2))
    .replace(/\|/g, "\\|");
}

export function renderProjects(repos) {
  if (!repos.length) return "No projects updated in the past three months.";

  const rows = repos.map((repo) => {
    const duplicate = repos.some((other) =>
      other !== repo && other.name.toLowerCase() === repo.name.toLowerCase()
    );
    const label = (duplicate ? repo.full_name : repo.name).replace(/_/g, "\\_");
    const description = summaries.get(repo.full_name) ?? repo.description;
    return `| [**${label}**](${repo.html_url}) | ${cleanDescription(description)} | ${repo.stargazers_count} |`;
  });
  return ["| Project | What it does | Stars |", "| --- | --- | ---: |", ...rows].join("\n");
}

export function replaceFeaturedProjects(readme, projectsMarkdown) {
  const startIndex = readme.indexOf(START);
  const endIndex = readme.indexOf(END);

  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    throw new Error(`README.md must contain ${START} and ${END} markers`);
  }

  return [
    readme.slice(0, startIndex + START.length),
    "\n\n",
    projectsMarkdown,
    "\n\n",
    readme.slice(endIndex),
  ].join("");
}

export function selectFeaturedRepos(repos, now = new Date()) {
  // Clamp the day to the last day of the target month, e.g. 31 May to 28 February.
  const cutoff = new Date(now);
  cutoff.setUTCMonth(now.getUTCMonth() - 2, 0);
  cutoff.setUTCDate(Math.min(now.getUTCDate(), cutoff.getUTCDate()));


  return repos
    .filter((repo) => !repo.fork && !repo.private && !repo.archived)
    .filter((repo) => Date.parse(repo.pushed_at) > cutoff.getTime())
    .filter((repo) => !EXCLUDED_REPOS.has(repo.full_name.toLowerCase()))
    .filter((repo) => !EXCLUDED_REPO_NAMES.has(repo.name.toLowerCase()))
    .filter((repo) => repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION")
    .sort((a, b) => b.stargazers_count - a.stargazers_count ||
      a.full_name.localeCompare(b.full_name))
    .slice(0, MAX_PROJECTS);
}

async function main() {
  const ownerRepos = await Promise.all(OWNERS.map(fetchRepos));
  const featuredRepos = selectFeaturedRepos(ownerRepos.flat());

  const readme = await readFile(README_PATH, "utf8");
  const nextReadme = replaceFeaturedProjects(readme, renderProjects(featuredRepos));

  if (nextReadme !== readme) {
    await writeFile(README_PATH, nextReadme);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
