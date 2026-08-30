const fs = require('node:fs');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const path = require('node:path');

const root = __dirname;
const infra = path.join(root, '..', 'cadence-infra');
const statePath = path.join(root, '.state.json');
const envText = fs.readFileSync(path.join(infra, '.env'), 'utf8');
const env = Object.fromEntries(envText.split('\n').filter((line) => line && !line.startsWith('#') && line.includes('=')).map((line) => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1).trim()]; }));
const sql = (value) => `'${String(value).replaceAll("'", "''")}'`;
function psql(statement) { return cp.execFileSync('docker', ['exec', '-i', 'cadence-postgres', 'psql', '-q', '-U', env.POSTGRES_USER || 'cadence_user', '-d', env.POSTGRES_DB || 'cadence_db', '-tA', '-F', '\t', '-c', statement], { encoding: 'utf8' }).trim().split('\n')[0]; }
function jwt(userId) { const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'); const payload = Buffer.from(JSON.stringify({ id: userId, telegram_username: 'benchmark' })).toString('base64url'); const body = `${header}.${payload}`; return `${body}.${crypto.createHmac('sha256', env.JWT_SECRET || 'jwt_secret_key_123').update(body).digest('base64url')}`; }

if (process.argv.includes('--teardown')) { if (fs.existsSync(statePath)) { const state = JSON.parse(fs.readFileSync(statePath)); psql(`DELETE FROM users WHERE id = ${sql(state.userId)};`); fs.rmSync(statePath); console.log('Tore down benchmark user.'); } else console.log('No benchmark state found.'); process.exit(0); }
if (process.argv.includes('--reset') && fs.existsSync(statePath)) { const state = JSON.parse(fs.readFileSync(statePath)); psql(`DELETE FROM users WHERE id = ${sql(state.userId)};`); fs.rmSync(statePath); }
const runId = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
const userId = psql(`INSERT INTO users (telegram_chat_id, telegram_username, display_name, timezone) VALUES (${Date.now()}, ${sql(`benchmark_user_${runId}`)}, 'Benchmark User', 'UTC') RETURNING id;`);
const categoryIds = {}; for (const name of ['Office', 'Engineering', 'Marketing', 'Research']) categoryIds[name] = psql(`INSERT INTO categories (user_id, name) VALUES (${sql(userId)}, ${sql(name)}) RETURNING id;`);
const projectIds = {}; for (const [i, name] of ['Apollo', 'Beacon', 'Comet', 'Delta'].entries()) projectIds[name] = psql(`INSERT INTO projects (user_id, category_id, name) VALUES (${sql(userId)}, ${sql(categoryIds[['Office', 'Engineering', 'Marketing', 'Research'][i]])}, ${sql(name)}) RETURNING id;`);
const taskIds = {}; for (let i = 0; i < 20; i += 1) taskIds[`Seed task ${['Apollo', 'Beacon', 'Comet', 'Delta'][i % 4]} ${i % 12}`] = psql(`INSERT INTO tasks (user_id, category_id, project_id, title, source) VALUES (${sql(userId)}, ${sql(categoryIds.Office)}, ${sql(projectIds.Apollo)}, ${sql(`Seed task ${['Apollo', 'Beacon', 'Comet', 'Delta'][i % 4]} ${i % 12}`)}, 'manual') RETURNING id;`);
const state = { runId, userId, token: jwt(userId), categoryIds, projectIds, taskIds, textStart: 0, entryStart: 0 };
fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
console.log(`Seeded benchmark user ${runId}.`);
