const assert = require('node:assert/strict');
const { test, after } = require('node:test');

process.env.INTERNAL_API_SECRET = 'test-secret';
const axios = require('axios');
const { app } = require('../src/server');

let server;
let baseUrl;
const originalGet = axios.get;
const originalPost = axios.post;

async function request(path, body, authenticated = true) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authenticated ? { Authorization: 'Bearer test-secret' } : {}),
    },
    body: JSON.stringify(body),
  });
}

test('sync is authenticated and fetches every Jira page', async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const calls = [];
  axios.get = async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) return { data: { issues: [{ key: 'CAD-1' }], nextPageToken: 'page-2' } };
    return { data: { issues: [{ key: 'CAD-2' }] } };
  };

  const unauthorized = await request('/sync', {}, false);
  assert.equal(unauthorized.status, 401);

  const response = await request('/sync', {
    site_url: 'https://example.atlassian.net',
    email: 'user@example.com',
    api_token: 'secret',
    jql: 'project = CAD ORDER BY updated DESC',
    updated_since: '2026-08-01T00:00:00.000Z',
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).issues.map((issue) => issue.key), ['CAD-1', 'CAD-2']);
  assert.equal(calls.length, 2);
  assert.match(calls[0].options.params.jql, /updated >= "2026-08-01T00:00:00.000Z"/);
  assert.equal(calls[1].options.params.nextPageToken, 'page-2');
});

test('push-comment sends Jira REST v3 ADF', async () => {
  let requestDetails;
  axios.post = async (url, body, options) => {
    requestDetails = { url, body, options };
    return { data: { id: '10001', self: 'https://example.atlassian.net/rest/api/3/issue/CAD-1/comment/10001' } };
  };

  const response = await request('/push-comment', {
    site_url: 'https://example.atlassian.net/',
    email: 'user@example.com',
    api_token: 'secret',
    issue_key: 'CAD-1',
    comment: 'Synced from Cadence',
  });
  assert.equal(response.status, 201);
  assert.equal(requestDetails.url, 'https://example.atlassian.net/rest/api/3/issue/CAD-1/comment');
  assert.deepEqual(requestDetails.body.body.content[0].content[0], {
    type: 'text',
    text: 'Synced from Cadence',
  });
});

after(() => {
  axios.get = originalGet;
  axios.post = originalPost;
  if (server) server.close();
});
