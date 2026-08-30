const assert = require('node:assert/strict');

const baseUrl = process.env.TEST_BASE_URL || 'http://localhost:3001';
const serviceUrls = {
  backend: `${baseUrl}/health`,
  frontend: process.env.TEST_FRONTEND_URL || 'http://localhost:3000/',
  landing: process.env.TEST_LANDING_URL || 'http://localhost:3002/',
};

async function expectStatus(name, url, expected) {
  const response = await fetch(url);
  assert.equal(response.status, expected, `${name} returned ${response.status}`);
  return response;
}

async function main() {
  for (const [name, url] of Object.entries(serviceUrls)) await expectStatus(name, url, 200);
  await expectStatus('protected categories endpoint', `${baseUrl}/api/categories`, 401);
  await expectStatus('protected timesheet endpoint', `${baseUrl}/api/timesheet/summary?month=2026-08`, 401);
  console.log('Live smoke tests passed:', Object.keys(serviceUrls).join(', '));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
