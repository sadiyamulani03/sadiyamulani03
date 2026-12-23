import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const GITHUB_TOKEN = process.env.GH_TOKEN;
const USERNAME = 'sadiyamulani03';

if (!GITHUB_TOKEN) {
  throw new Error('GH_TOKEN is required to query the GitHub GraphQL API.');
}

const QUERY = `
query($user: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $user) {
    contributionsCollection(from: $from, to: $to) {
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
  }
}`;

async function fetchData() {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 364);

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: QUERY,
      variables: {
        user: USERNAME,
        from: from.toISOString(),
        to: to.toISOString(),
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub GraphQL request failed: ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${payload.errors.map((error) => error.message).join('; ')}`);
  }

  const user = payload.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${USERNAME}" was not returned by GraphQL.`);
  }

  return user;
}

function activitySVG(data) {
  const calendar = data.contributionsCollection?.contributionCalendar;
  if (!calendar?.weeks?.length) {
    throw new Error('GitHub returned an empty contribution calendar.');
  }

  const weeks = calendar.weeks;
  const maxCount = Math.max(
    ...weeks.flatMap((week) => week.contributionDays.map((day) => day.contributionCount)),
    1,
  );

  const cellSize = 12;
  const gap = 2;
  const margin = 30;
  const labelWidth = 30;
  const svgWidth = margin + labelWidth + weeks.length * (cellSize + gap);
  const svgHeight = margin * 2 + 7 * (cellSize + gap);
  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const rectangles = weeks.map((week, weekIndex) =>
    week.contributionDays.map((day, dayIndex) => {
      const x = margin + labelWidth + weekIndex * (cellSize + gap);
      const y = margin + dayIndex * (cellSize + gap);
      const intensity = day.contributionCount / maxCount;
      const fill = day.contributionCount === 0
        ? '#161b22'
        : `rgb(${Math.round(157 + intensity * 98)},${Math.round(80 + intensity * 17)},255)`;

      return `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2" fill="${fill}" data-date="${day.date}" data-count="${day.contributionCount}"/>`;
    }).join(''),
  ).join('');

  const labels = dayLabels.map((label, index) =>
    `<text x="${margin - 5}" y="${margin + index * (cellSize + gap) + cellSize / 2 + 4}" text-anchor="end" font-size="9" fill="#8b949e">${label}</text>`,
  ).join('');

  return `<svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="GitHub contribution activity over the last 365 days">
    <rect width="100%" height="100%" fill="#0d1117"/>
    ${labels}
    ${rectangles}
    <text x="${svgWidth / 2}" y="18" text-anchor="middle" font-size="14" font-weight="bold" fill="#9D50FF">Contribution Activity · Last 365 Days</text>
  </svg>`;
}

async function main() {
  const user = await fetchData();
  const svg = activitySVG(user);
  const outputDirectory = join(process.cwd(), 'dist');
  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(join(outputDirectory, 'activity-graph.svg'), svg, 'utf8');
  console.log('dist/activity-graph.svg generated successfully.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
