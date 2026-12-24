import assert from "node:assert/strict";
import { test } from "node:test";

import { renderProjects, replaceFeaturedProjects, selectFeaturedRepos } from "./update-featured-projects.mjs";

function repo(fullName, overrides = {}) {
  const [owner, name] = fullName.split("/");
  return {
    full_name: fullName,
    name,
    owner: { login: owner },
    description: `${name} description`,
    html_url: `https://github.com/${fullName}`,
    license: { spdx_id: "MIT" },
    stargazers_count: 0,
    pushed_at: new Date().toISOString(),
    fork: false,
    archived: false,
    private: false,
    ...overrides,
  };
}

const names = (repos) => repos.map((r) => r.full_name);

test("excludes .github repos for every owner, in any case", () => {
  const selected = selectFeaturedRepos([
    repo("forjd/.github"),
    repo("danjdewhurst/.GitHub"),
    repo("forjd/agenthint"),
  ]);

  assert.deepEqual(names(selected), ["forjd/agenthint"]);
});

test("excludes the profile repo, in any case", () => {
  const selected = selectFeaturedRepos([
    repo("DanJDewhurst/DanJDewhurst"),
    repo("danjdewhurst/notes"),
  ]);

  assert.deepEqual(names(selected), ["danjdewhurst/notes"]);
});

test("excludes forks, private repos and unknown licences", () => {
  const selected = selectFeaturedRepos([
    repo("forjd/fork", { fork: true }),
    repo("forjd/private", { private: true }),
    repo("forjd/unlicensed", { license: null }),
    repo("forjd/custom", { license: { spdx_id: "NOASSERTION" } }),
    repo("forjd/kept", { description: null }),
  ]);
  assert.deepEqual(names(selected), ["forjd/kept"]);
});

test("excludes archives and requires a push strictly within three calendar months", () => {
  const now = new Date("2026-01-10T12:00:00Z");
  const selected = selectFeaturedRepos([
    repo("forjd/archived", { archived: true, pushed_at: now.toISOString() }),
    repo("forjd/old", { pushed_at: "2025-10-09T12:00:00Z", updated_at: now.toISOString() }),
    repo("forjd/boundary", { pushed_at: "2025-10-10T12:00:00Z" }),
    repo("forjd/recent", { pushed_at: "2025-10-10T12:00:01Z" }),
    repo("forjd/empty", { pushed_at: null }),
  ], now);
  assert.deepEqual(names(selected), ["forjd/recent"]);
});

test("clamps the cutoff to the last day of February in a leap year", () => {
  const selected = selectFeaturedRepos([
    repo("forjd/boundary", { pushed_at: "2024-02-29T12:00:00Z" }),
    repo("forjd/recent", { pushed_at: "2024-02-29T12:00:01Z" }),
  ], new Date("2024-05-31T12:00:00Z"));
  assert.deepEqual(names(selected), ["forjd/recent"]);
});

test("clears the table when all projects age out", () => {
  assert.equal(renderProjects([]), "No projects updated in the past three months.");
});

test("ranks both owners by stars, breaking ties by name", () => {
  const selected = selectFeaturedRepos([
    repo("danjdewhurst/story-skills"),
    ...Array.from({ length: 8 }, (_, i) => repo(`forjd/tool-${i}`, { stargazers_count: 8 - i })),
    repo("danjdewhurst/top", { stargazers_count: 9 }),
    repo("danjdewhurst/b", { stargazers_count: 8 }),
    repo("danjdewhurst/a", { stargazers_count: 8 }),
  ]);
  assert.equal(selected.length, 10);
  assert.deepEqual(names(selected.slice(0, 4)), [
    "danjdewhurst/top", "danjdewhurst/a", "danjdewhurst/b", "forjd/tool-0",
  ]);
  assert.equal(selected.at(-1).name, "tool-6");
});

test("refreshes only the project table and keeps each description in one cell", () => {
  const start = "Intro\n\n<!-- featured-projects:start -->";
  const end = "<!-- featured-projects:end -->\n\nLinks";
  const table = renderProjects([repo("forjd/tool", { description: "CLI | GUI\nfor photos" })]);
  const updated = replaceFeaturedProjects(`${start}\n- old\n${end}`, table);

  assert.equal(updated, [
    start,
    "",
    "| Project | What it does | Stars |",
    "| --- | --- | ---: |",
    "| [**tool**](https://github.com/forjd/tool) | CLI \\| GUI for photos | 0 |",
    "",
    end,
  ].join("\n"));
  assert.equal(replaceFeaturedProjects(updated, table), updated);
});

test("qualifies duplicate names, escapes underscores and handles pipes in descriptions", () => {
  const table = renderProjects([
    repo("forjd/Notes"),
    repo("danjdewhurst/notes"),
    repo("forjd/_tools_", { description: "CLI — a \\| b" }),
  ]);
  assert.ok(table.includes("[**forjd/Notes**]"));
  assert.ok(table.includes("[**danjdewhurst/notes**]"));
  assert.ok(table.includes(String.raw`[**\_tools\_**](https://github.com/forjd/_tools_) | CLI - a \\\| b |`));
});

test("preserves backslashes in inline code paths", () => {
  const description = "Reads `C:\\tools\\cfg` files";
  assert.ok(renderProjects([repo("forjd/config", { description })]).includes(description));
});
