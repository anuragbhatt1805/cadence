const developmentDefaults = {
  JWT_SECRET: 'jwt_secret_key_123',
  INTERNAL_API_SECRET: 'internal_secret_key_123',
  MCP_BEARER_TOKEN: 'mcp_secret_token_123',
};

function validateSecrets() {
  if (process.env.NODE_ENV !== 'production') return;
  const invalid = ['JWT_SECRET', 'INTERNAL_API_SECRET', 'MCP_BEARER_TOKEN', 'ENCRYPTION_KEY'].filter((name) => {
    const value = process.env[name];
    if (!value || developmentDefaults[name] === value) return true;
    return name === 'ENCRYPTION_KEY' && !/^[a-f0-9]{64}$/i.test(value);
  });
  if (invalid.length) throw new Error(`Missing or insecure production secrets: ${invalid.join(', ')}`);
}

module.exports = { validateSecrets };
