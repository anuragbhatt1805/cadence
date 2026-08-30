const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const fixtures = path.join(root, 'fixtures');
const categories = ['Office', 'Engineering', 'Marketing', 'Research'];
const projects = ['Apollo', 'Beacon', 'Comet', 'Delta'];
const dates = ['2026-08-24', '2026-08-25', '2026-08-26', '2026-08-27', '2026-08-28'];
const durations = [180, 150, 90, 30, 45, 75];
const templates = [
  ['create_task', 'Create the {project} {category} task: {title}, due {date}, priority {priority}.', 'create_task'],
  ['log_time', 'Log {duration} minutes on {task} for {category} in {project} on {date}.', 'log_time'],
  ['create_task', 'Please add a {priority} task called {title} for the {project} project due on {date}.', 'create_task'],
  ['multi', 'Create task {title} for {project} due {date}, and log {duration} minutes on {task} today.', 'create_task,log_time'],
  ['complete', 'Mark {task} complete.', 'complete_task'],
  ['edge', 'I need to think about {title} next week.', 'create_task'],
  ['multi', 'For {project}, create {title} due {date} and log {duration} minutes for {task}.', 'create_task,log_time'],
  ['edge', 'Log some time on {task} for {category}; I forgot the duration.', 'log_time'],
];

function pick(list, n) { return list[n % list.length]; }
function textCase(i) {
  const [kind, template, types] = pick(templates, i);
  const project = pick(projects, i * 3 + 1);
  const category = pick(categories, i * 5 + 2);
  const title = `Benchmark task ${String(i + 1).padStart(4, '0')}`;
  const task = i % 9 === 0 ? `No such task ${i}` : `Seed task ${pick(projects, i)} ${i % 12}`;
  const date = pick(dates, i * 7);
  const duration = pick(durations, i * 11);
  const priority = pick(['low', 'medium', 'high'], i * 13);
  const input = template.replace('{project}', project).replace('{category}', category)
    .replace('{title}', title).replace('{task}', task).replace('{date}', date)
    .replace('{duration}', duration).replace('{priority}', priority);
  const intents = types.split(',').map((type) => ({
    type,
    ...(type === 'create_task' ? { title, due_date: kind === 'edge' ? null : `${date}T17:00:00.000Z`, category, project, priority } : {}),
    ...(type === 'log_time' ? { title: task, date: kind === 'edge' ? null : date, minutes: kind === 'edge' ? null : duration, category, project, task_ref: task, task_ref_disposition: task.startsWith('No such') ? 'no-match' : 'ask' } : {}),
    ...(type === 'complete_task' ? { task_ref: task, task_ref_disposition: 'ask' } : {}),
  }));
  return { id: `text-${String(i + 1).padStart(4, '0')}`, input, expected: { intents, bucket_date: kind === 'edge' ? 'vague' : 'absolute', bucket_duration: typeIncludes(intents, 'log_time') ? (kind === 'edge' ? 'none' : 'minutes') : 'none' } };
}
function typeIncludes(intents, type) { return intents.some((intent) => intent.type === type); }

const text = Array.from({ length: 1000 }, (_, i) => textCase(i));
const forms = [];
for (let i = 0; i < 500; i += 1) {
  const valid = i % 10 !== 0;
  forms.push({ id: `task-${String(i + 1).padStart(4, '0')}`, kind: 'task', input: { title: `Form task ${i + 1}`, content: `Form detail ${i + 1}`, due_date: valid ? `${pick(dates, i)}T17:00:00.000Z` : 'not-a-date', priority: pick(['low', 'medium', 'high'], i), category: pick(categories, i), project: pick(projects, i) }, expected: { valid, category: pick(categories, i), project: pick(projects, i) } });
}
for (let i = 0; i < 500; i += 1) {
  const valid = i % 10 !== 0;
  const minutes = valid ? pick(durations, i) : (i % 20 === 0 ? 0 : 1560);
  forms.push({ id: `entry-${String(i + 1).padStart(4, '0')}`, kind: 'entry', input: { title: `Form entry ${i + 1}`, description: `Form description ${i + 1}`, entry_date: pick(dates, i + 2), minutes, category: pick(categories, i + 1), project: pick(projects, i + 2) }, expected: { valid: valid && minutes > 0, minutes: valid ? Math.max(15, Math.round(minutes / 15) * 15) : null, category: pick(categories, i + 1), project: pick(projects, i + 2) } });
}

const exportFixtures = dates.slice(0, 3).map((date, i) => ({ month: date.slice(0, 7), categories: i === 2 ? ['Office', 'Engineering'] : categories.slice(0, i + 2), expected: { detail_rows: 0, total_minutes: 0 } }));
fs.mkdirSync(fixtures, { recursive: true });
fs.writeFileSync(path.join(fixtures, 'text.json'), JSON.stringify(text, null, 2) + '\n');
fs.writeFileSync(path.join(fixtures, 'forms.json'), JSON.stringify(forms, null, 2) + '\n');
fs.writeFileSync(path.join(fixtures, 'exports.json'), JSON.stringify(exportFixtures, null, 2) + '\n');
console.log(`Generated ${text.length} text, ${forms.length} form, and ${exportFixtures.length} export fixtures with seed 42.`);
