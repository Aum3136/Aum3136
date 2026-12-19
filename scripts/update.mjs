import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWorkCards } from './build_sections.mjs';
import { sanitizeText } from './lib/svg_text.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const GRAPHQL_URL = 'https://api.github.com/graphql';

/**
 * Load STATS_TOKEN from .env if not already set in process.env.
 */
async function loadEnvToken() {
  if (process.env.STATS_TOKEN) return process.env.STATS_TOKEN.trim();
  try {
    const raw = await fs.readFile(path.join(ROOT, '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key === 'STATS_TOKEN' && val) return val;
    }
  } catch {
    // .env is optional
  }
  return '';
}

async function graphql(query, variables, token) {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Aum3136-profile-updater',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new Error(`GitHub API HTTP ${res.status} ${res.statusText}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${json.errors[0].message}`);
  }
  return json.data;
}

function computeStreaks(weeks) {
  const days = weeks
    .flatMap((w) => w.contributionDays || [])
    .sort((a, b) => a.date.localeCompare(b.date));

  let longest = 0;
  let running = 0;
  for (const day of days) {
    if (day.contributionCount > 0) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 0;
    }
  }

  let current = 0;
  if (days.length > 0) {
    // If today has 0 contributions so far, start counting from yesterday.
    let idx = days.length - 1;
    if (days[idx].contributionCount === 0 && idx > 0) {
      idx -= 1;
    }
    while (idx >= 0 && days[idx].contributionCount > 0) {
      current += 1;
      idx -= 1;
    }
  }

  return { current, longest };
}

async function fetchStatsAndProjects(login, projects, token) {
  const repoAliases = projects
    .map((p, i) => {
      const safeRepo = String(p.repo).replace(/[^a-zA-Z0-9._-]/g, '');
      return `repo${i}: repository(owner: $login, name: "${safeRepo}") {
        name
        url
        stargazerCount
        primaryLanguage { name }
      }`;
    })
    .join('\n      ');

  const query = `
    query ProfileStats($login: String!, $cursor: String) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
        repositories(
          first: 100
          after: $cursor
          ownerAffiliations: OWNER
          isFork: false
          privacy: PUBLIC
        ) {
          totalCount
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            stargazerCount
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node {
                  name
                }
              }
            }
          }
        }
      }
      ${repoAliases}
    }
  `;

  const firstPage = await graphql(query, { login, cursor: null }, token);
  const user = firstPage.user;
  if (!user) throw new Error(`User "${login}" not found.`);

  const allRepoNodes = [...(user.repositories.nodes || [])];
  let hasNext = user.repositories.pageInfo?.hasNextPage;
  let cursor = user.repositories.pageInfo?.endCursor;

  const pageQuery = `
    query MoreRepos($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(
          first: 100
          after: $cursor
          ownerAffiliations: OWNER
          isFork: false
          privacy: PUBLIC
        ) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            stargazerCount
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node {
                  name
                }
              }
            }
          }
        }
      }
    }
  `;

  while (hasNext && cursor) {
    const nextPage = await graphql(pageQuery, { login, cursor }, token);
    const repos = nextPage.user?.repositories;
    if (!repos) break;
    allRepoNodes.push(...(repos.nodes || []));
    hasNext = repos.pageInfo?.hasNextPage;
    cursor = repos.pageInfo?.endCursor;
  }

  const calendar = user.contributionsCollection.contributionCalendar;
  const { current, longest } = computeStreaks(calendar.weeks || []);

  let totalStars = 0;
  const langBytes = new Map();

  for (const repo of allRepoNodes) {
    totalStars += repo.stargazerCount || 0;
    for (const edge of repo.languages?.edges || []) {
      const name = sanitizeText(edge.node?.name || '');
      if (!name) continue;
      langBytes.set(name, (langBytes.get(name) || 0) + (edge.size || 0));
    }
  }

  const totalBytes = [...langBytes.values()].reduce((acc, v) => acc + v, 0);
  const topLanguages = [...langBytes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, bytes]) => ({
      name,
      pct: totalBytes > 0 ? ((bytes / totalBytes) * 100).toFixed(1) : '0.0',
    }));

  const projectDetails = projects.map((proj, i) => {
    const live = firstPage[`repo${i}`];
    return {
      ...proj,
      liveLanguage: sanitizeText(live?.primaryLanguage?.name || '') || 'Code',
      liveStars: typeof live?.stargazerCount === 'number' ? live.stargazerCount : 0,
      url: `https://github.com/${login}/${proj.repo}`,
    };
  });

  return {
    stats: {
      contributions: calendar.totalContributions ?? 0,
      currentStreak: current,
      longestStreak: longest,
      stars: totalStars,
      repositories: user.repositories.totalCount ?? allRepoNodes.length,
      topLanguages,
    },
    projects: projectDetails,
  };
}

function renderWorkSection(projects) {
  const rows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const cells = [0, 1].map((offset) => {
      const p = projects[i + offset];
      if (!p) return '    <td width="50%"></td>';
      const num = String(i + offset + 1).padStart(2, '0');
      const title = sanitizeText(p.title || p.repo, 80);
      const desc = sanitizeText(p.description || '', 180);
      return `    <td width="50%"><a href="${p.url}"><img src="assets/work-${num}.svg" alt="${title}: ${desc}" width="100%"/></a></td>`;
    });
    rows.push(`  <tr>\n${cells.join('\n')}\n  </tr>`);
  }
  return `<table cellspacing="0" cellpadding="0" border="0" width="100%">\n${rows.join('\n')}\n</table>`;
}

function renderStatsSection(stats) {
  const topLangLine = stats.topLanguages.length
    ? stats.topLanguages.map((l) => `${l.name} ${l.pct}%`).join(' · ')
    : 'No language data yet';

  return [
    '| Metric | Value |',
    '| :--- | ---: |',
    `| Contributions (last year) | ${stats.contributions.toLocaleString('en-US')} |`,
    `| Current streak | ${stats.currentStreak} days |`,
    `| Longest streak | ${stats.longestStreak} days |`,
    `| Stars | ${stats.stars.toLocaleString('en-US')} |`,
    `| Repositories | ${stats.repositories.toLocaleString('en-US')} |`,
    '',
    `**Top languages:** ${topLangLine}`,
  ].join('\n');
}

function replaceMarkerBlock(content, marker, replacement) {
  const startTag = `<!--${marker}:START-->`;
  const endTag = `<!--${marker}:END-->`;
  const pattern = new RegExp(`${startTag}[\\s\\S]*?${endTag}`);
  if (!pattern.test(content)) {
    throw new Error(`Missing ${startTag} ... ${endTag} markers in README.md`);
  }
  return content.replace(pattern, `${startTag}\n${replacement}\n${endTag}`);
}

async function main() {
  const token = await loadEnvToken();
  if (!token) {
    console.warn('WARN: STATS_TOKEN is not set; keeping existing README.md content.');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
  const projects = JSON.parse(await fs.readFile(path.join(ROOT, 'projects.json'), 'utf8'));
  const login = config.handle || 'Aum3136';

  let data;
  try {
    data = await fetchStatsAndProjects(login, projects, token);
  } catch (err) {
    console.warn(`WARN: Failed to fetch GitHub stats (${err.message}); keeping existing README.md content.`);
    process.exit(0);
  }

  await buildWorkCards(data.projects);

  const readmePath = path.join(ROOT, 'README.md');
  const existing = await fs.readFile(readmePath, 'utf8');

  let updated = replaceMarkerBlock(existing, 'WORK', renderWorkSection(data.projects));
  updated = replaceMarkerBlock(updated, 'STATS', renderStatsSection(data.stats));

  if (updated !== existing) {
    await fs.writeFile(readmePath, updated, 'utf8');
    console.log('README.md updated successfully.');
  } else {
    console.log('README.md is already up to date.');
  }
}

main().catch((err) => {
  console.warn(`WARN: Unexpected error (${err.message}); keeping existing README.md content.`);
  process.exit(0);
});
