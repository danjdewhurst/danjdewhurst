import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const README_PATH = new URL("../README.md", import.meta.url);
const START = "<!-- featured-projects:start -->";
const END = "<!-- featured-projects:end -->";
const OWNERS = ["forjd", "danjdewhurst"];
const MAX_PROJECTS = 6;
// Set entries are lowercased so that comparisons are case-insensitive.
const lowercaseSet = (values) => new Set(values.map((value) => value.toLowerCase()));
const EXCLUDED_REPOS = lowercaseSet(["danjdewhurst/danjdewhurst"]);
// Repo names to skip for every owner, such as org profile and community health repos.
const EXCLUDED_REPO_NAMES = lowercaseSet([".github"]);
// Repos that always get a featured slot, ahead of the scored ordering.
const PINNED_REPOS = lowercaseSet(["danjdewhurst/story-skills"]);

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

  return github(path);
}

function repoScore(repo) {
  const updatedAt = new Date(repo.updated_at).getTime();
  const daysSinceUpdate = Math.max(1, (Date.now() - updatedAt) / 86_400_000);
  const recencyScore = 100 / daysSinceUpdate;
  const starScore = repo.stargazers_count * 5;
  const orgBoost = repo.owner.login.toLowerCase() === "forjd" ? 25 : 0;

  return orgBoost + recencyScore + starScore;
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
  const rows = repos.map((repo) => {
    const duplicate = repos.some((other) =>
      other !== repo && other.name.toLowerCase() === repo.name.toLowerCase()
    );
    const label = (duplicate ? repo.full_name : repo.name).replace(/_/g, "\\_");
    return `| [**${label}**](${repo.html_url}) | ${cleanDescription(repo.description)} |`;
  });
  return ["| Project | What it does |", "| --- | --- |", ...rows].join("\n");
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

export function selectFeaturedRepos(repos) {
  const candidateRepos = repos
    .filter((repo) => !repo.fork)
    .filter((repo) => !repo.archived)
    .filter((repo) => !repo.private)
    .filter((repo) => !EXCLUDED_REPOS.has(repo.full_name.toLowerCase()))
    .filter((repo) => !EXCLUDED_REPO_NAMES.has(repo.name.toLowerCase()))
    .filter((repo) => repo.description);

  const isPinned = (repo) => PINNED_REPOS.has(repo.full_name.toLowerCase());

  const pinnedRepos = candidateRepos.filter(isPinned);
  const unpinnedRepos = candidateRepos.filter((repo) => !isPinned(repo));

  const forjdRepos = unpinnedRepos
    .filter((repo) => repo.owner.login.toLowerCase() === "forjd")
    .sort((a, b) => repoScore(b) - repoScore(a));

  const personalRepos = unpinnedRepos
    .filter((repo) => repo.owner.login.toLowerCase() !== "forjd")
    .sort((a, b) => repoScore(b) - repoScore(a));

  return [...pinnedRepos, ...forjdRepos, ...personalRepos].slice(0, MAX_PROJECTS);
}

async function main() {
  const ownerRepos = await Promise.all(OWNERS.map(fetchRepos));
  const featuredRepos = selectFeaturedRepos(ownerRepos.flat());

  if (featuredRepos.length === 0) {
    throw new Error("No featured repositories found");
  }

  const readme = await readFile(README_PATH, "utf8");
  const nextReadme = replaceFeaturedProjects(readme, renderProjects(featuredRepos));

  if (nextReadme !== readme) {
    await writeFile(README_PATH, nextReadme);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
