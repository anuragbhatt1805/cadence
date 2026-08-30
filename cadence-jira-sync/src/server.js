const express = require('express');
const axios = require('axios');

// Optional Jira integration: under active development and may fail until tested against live Atlassian.
const app = express();
const port = process.env.PORT || 8001;
const internalSecret = process.env.INTERNAL_API_SECRET || '';

app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  if (req.path === '/health') return next();
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '');
  if (!internalSecret || token !== internalSecret) return res.status(401).json({ error: 'Unauthorized' });
  next();
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'cadence-jira-sync' }));

app.post('/validate', async (req, res) => {
  const { site_url, email, api_token } = req.body;
  if (!site_url || !email || !api_token) return res.status(400).json({ error: 'site_url, email, and api_token are required' });
  try {
    const response = await axios.get(`${site_url.replace(/\/$/, '')}/rest/api/3/myself`, {
      auth: { username: email, password: api_token },
      timeout: 10000,
    });
    res.json({ valid: true, account_id: response.data.accountId, display_name: response.data.displayName });
  } catch (error) {
    res.status(502).json({ valid: false, error: error.response?.data?.message || 'Jira connection failed' });
  }
});

async function jiraRequest({ site_url, email, api_token, path, params }) {
  return axios.get(`${site_url.replace(/\/$/, '')}${path}`, {
    auth: { username: email, password: api_token }, params, timeout: 20000,
    headers: { Accept: 'application/json' },
  });
}

function credentialsFrom(body) {
  const { site_url, email, api_token } = body;
  if (!site_url || !email || !api_token) return null;
  return { site_url, email, api_token };
}

function jiraError(error, fallback) {
  return error.response?.data?.errorMessages?.join(', ')
    || error.response?.data?.message
    || fallback;
}

function incrementalJql(jql, updatedSince) {
  if (!updatedSince) return jql;
  const clause = `updated >= "${String(updatedSince).replace(/"/g, '\\"')}"`;
  const orderBy = jql.match(/\s+ORDER\s+BY\s+/i);
  if (!orderBy) return `(${jql}) AND ${clause}`;
  const index = orderBy.index;
  return `(${jql.slice(0, index)}) AND ${clause}${jql.slice(index)}`;
}

async function fetchAllIssues({ site_url, email, api_token, jql, updated_since }) {
  const issues = [];
  const effectiveJql = incrementalJql(
    jql || 'assignee = currentUser() ORDER BY updated DESC',
    updated_since,
  );
  const fields = 'summary,description,duedate,status,project,updated,assignee,issuetype';
  let nextPageToken;
  let startAt = 0;
  const maxResults = 100;

  while (true) {
    const params = { jql: effectiveJql, maxResults, fields };
    if (nextPageToken) params.nextPageToken = nextPageToken;
    else if (startAt) params.startAt = startAt;

    const response = await jiraRequest({
      site_url, email, api_token, path: '/rest/api/3/search/jql', params,
    });
    const page = response.data.issues || [];
    issues.push(...page);

    if (response.data.nextPageToken) {
      nextPageToken = response.data.nextPageToken;
      continue;
    }

    const total = response.data.total;
    if (page.length === 0 || page.length < maxResults || (Number.isFinite(total) && issues.length >= total)) break;
    nextPageToken = undefined;
    startAt += page.length;
  }

  return { jql: effectiveJql, issues };
}

app.post('/projects', async (req, res) => {
  const { site_url, email, api_token } = req.body;
  if (!site_url || !email || !api_token) return res.status(400).json({ error: 'site_url, email, and api_token are required' });
  try {
    const response = await jiraRequest({ site_url, email, api_token, path: '/rest/api/3/project/search', params: { maxResults: 100 } });
    res.json({ projects: (response.data.values || []).map((project) => ({ id: project.id, key: project.key, name: project.name })) });
  } catch (error) {
    res.status(502).json({ error: error.response?.data?.errorMessages?.join(', ') || 'Could not fetch Jira projects' });
  }
});

app.post('/issues', async (req, res) => {
  const { site_url, email, api_token, jql = 'assignee = currentUser() ORDER BY updated DESC', start_at = 0, max_results = 50 } = req.body;
  if (!site_url || !email || !api_token) return res.status(400).json({ error: 'site_url, email, and api_token are required' });
  try {
    const response = await jiraRequest({ site_url, email, api_token, path: '/rest/api/3/search/jql', params: { jql, startAt: start_at, maxResults: max_results, fields: 'summary,description,duedate,status,project,updated' } });
    res.json({ total: response.data.total ?? response.data.issues?.length ?? 0, issues: response.data.issues || [] });
  } catch (error) {
    res.status(502).json({ error: error.response?.data?.errorMessages?.join(', ') || 'Could not fetch Jira issues' });
  }
});

app.post('/sync', (req, res) => {
  const credentials = credentialsFrom(req.body);
  if (!credentials) return res.status(400).json({ error: 'site_url, email, and api_token are required' });
  if (req.body.jql !== undefined && typeof req.body.jql !== 'string') {
    return res.status(400).json({ error: 'jql must be a string' });
  }
  if (req.body.updated_since !== undefined && typeof req.body.updated_since !== 'string') {
    return res.status(400).json({ error: 'updated_since must be a string' });
  }

  fetchAllIssues({ ...credentials, jql: req.body.jql, updated_since: req.body.updated_since })
    .then(({ jql, issues }) => res.json({ jql, total: issues.length, issues }))
    .catch((error) => res.status(502).json({ error: jiraError(error, 'Could not synchronize Jira issues') }));
});

app.post('/push-comment', async (req, res) => {
  const credentials = credentialsFrom(req.body);
  const issueKey = req.body.issue_key || req.body.issueKey;
  const comment = req.body.comment;
  if (!credentials) return res.status(400).json({ error: 'site_url, email, and api_token are required' });
  if (!issueKey || typeof issueKey !== 'string' || !comment || typeof comment !== 'string') {
    return res.status(400).json({ error: 'issue_key and comment are required' });
  }

  try {
    const response = await axios.post(
      `${credentials.site_url.replace(/\/$/, '')}/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`,
      {
        body: {
          type: 'doc',
          version: 1,
          content: [{ type: 'paragraph', content: [{ type: 'text', text: comment }] }],
        },
      },
      {
        auth: { username: credentials.email, password: credentials.api_token },
        timeout: 20000,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      },
    );
    res.status(201).json({ id: response.data.id, self: response.data.self });
  } catch (error) {
    res.status(502).json({ error: jiraError(error, 'Could not push Jira comment') });
  }
});

if (require.main === module) {
  app.listen(port, () => console.log(`[Jira] cadence-jira-sync listening on ${port}`));
}

module.exports = { app, fetchAllIssues, incrementalJql };
