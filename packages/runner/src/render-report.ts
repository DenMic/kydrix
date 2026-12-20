import type { Report, TestReport, TestResult } from "@kydrix/core";

const LABELS: Readonly<Record<TestResult, string>> = {
  green: "Green",
  red: "Red",
  "missing-element": "Missing element",
  invalid: "Invalid test",
  flaky: "Flaky",
};

const STYLE = `
  :root { color-scheme: light dark; --line: light-dark(#d9dde3, #3a4048); --soft: light-dark(#5a6472, #a3adba); }
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 60rem; margin: 2rem auto; padding: 0 1rem; }
  h1 { margin-bottom: 0; } h2 { margin-top: 2.5rem; } .soft { color: var(--soft); }
  .scroll { overflow-x: auto; } table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; vertical-align: top; padding: .5rem .75rem; border-bottom: 1px solid var(--line); }
  details { border: 1px solid var(--line); border-radius: .5rem; padding: .75rem 1rem; margin: .75rem 0; }
  td a { white-space: nowrap; } summary { cursor: pointer; } img { max-width: 100%; border: 1px solid var(--line); }
  .result { font-weight: 600; white-space: nowrap; }
  .green { color: light-dark(#17692f, #6fd58b); } .flaky { color: light-dark(#8a5300, #f0b35a); }
  .red, .missing-element, .invalid { color: light-dark(#b3231d, #ff8f88); }
  .failure { border-left: 3px solid currentColor; padding-left: .75rem; overflow-wrap: anywhere; }
`;

const ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
const escape = (text: string): string => text.replace(/[&<>"]/g, (char) => ENTITIES[char] ?? char);

const badge = (result: TestResult | undefined): string =>
  result === undefined
    ? '<span class="result soft">Not run</span>'
    : `<span class="result ${result}">${LABELS[result]}</span>`;

function renderCoverage({ requirements }: Report): string {
  const rows = requirements.flatMap(({ id, title, criteria }) =>
    criteria.map(({ number, text, tests, result }) => {
      const links = tests.map((test) => `<a href="#${test}">${test}</a>`).join(", ");
      const requirement = `<strong>${id}</strong><br>${escape(title)}`;
      return `<tr><td>${requirement}</td><td>${String(number)}. ${escape(text)}</td><td>${links}</td><td>${badge(result)}</td></tr>`;
    }),
  );
  return `<div class="scroll"><table>
<thead><tr><th>Requirement</th><th>Criterion</th><th>Tests</th><th>Result</th></tr></thead>
<tbody>
${rows.join("\n")}
</tbody></table></div>`;
}

function renderRun(run: TestReport["runs"][number]): string {
  const { browser, attempts, steps, failure } = run;
  const items = steps.map(
    ({ text, result, durationMs }) =>
      `<li>${escape(text)} ${badge(result)} <span class="soft">${String(durationMs)} ms</span></li>`,
  );
  const image = failure?.screenshot?.replace(/^.*\//, "");
  const details =
    failure === undefined
      ? ""
      : `<div class="failure red"><p>Step ${String(failure.step)}: ${escape(failure.message)}</p>
<p>Found instead: ${escape(failure.found)}</p></div>
${image === undefined ? "" : `<img src="${encodeURIComponent(image)}" alt="The page when step ${String(failure.step)} failed">`}`;
  const times = attempts === 1 ? "1 attempt" : `${String(attempts)} attempts`;
  return `<h3>${escape(browser)} <span class="soft">${times}</span></h3>
<ol>${items.join("\n")}</ol>${details}`;
}

function renderTest({ id, title, file, line, result, runs }: TestReport): string {
  const body =
    runs.length === 0 ? "<p>The test did not reach the browser.</p>" : runs.map(renderRun);
  return `<details id="${id}"${result === "green" ? "" : " open"}>
<summary><strong>${id}</strong> ${escape(title)} ${badge(result)}</summary>
<p class="soft">${escape(file)}:${String(line)}</p>
${[body].flat().join("\n")}
</details>`;
}

/** The report as one page without scripts, which opens from the disk. */
export function renderReport(name: string, report: Report): string {
  const green = report.tests.filter(({ result }) => result === "green").length;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)}: lexical tests</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${escape(name)}</h1>
<p>${String(green)} of ${String(report.tests.length)} tests are green. <span class="soft">${report.at}</span></p>
<h2>Coverage</h2>
${renderCoverage(report)}
<h2>Tests</h2>
${report.tests.map(renderTest).join("\n")}
</body>
</html>
`;
}
