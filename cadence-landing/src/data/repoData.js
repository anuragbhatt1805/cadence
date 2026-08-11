import { APP_CONFIG } from '../config/appConfig';

export const subProjects = [
  {
    id: "backend",
    name: "cadence-backend",
    title: "Node.js Backend Orchestrator",
    role: "REST API & Queue Orchestration",
    description: "Central Express REST API managing task persistence, PostgreSQL pool, Redis SSE pub/sub, RabbitMQ consumers, and due-date milestone notifications.",
    githubUrl: APP_CONFIG.repos.backend,
    issuesUrl: `${APP_CONFIG.githubOrg}/issues`,
    badge: "API Server",
    tech: ["Node.js", "Express", "PostgreSQL", "Redis", "RabbitMQ"]
  },
  {
    id: "bot",
    name: "cadence-bot",
    title: "Python Telegram Bot Service",
    role: "Telegram Client & Async Worker",
    description: "Python Telegram service featuring instant voice memo intake, guided creation wizards, interactive inline actions, and real-time alerts.",
    githubUrl: APP_CONFIG.repos.bot,
    issuesUrl: `${APP_CONFIG.githubOrg}/issues`,
    badge: "Telegram Worker",
    tech: ["Python 3.11", "python-telegram-bot", "pika", "AsyncIO"]
  },
  {
    id: "frontend",
    name: "cadence-frontend",
    title: "React Web Dashboard SPA",
    role: "Web Dashboard & SSE Feed",
    description: "Modern React application featuring passwordless Telegram OTP login, real-time Server-Sent Events (SSE) updates, priority filters, and task management.",
    githubUrl: APP_CONFIG.repos.frontend,
    issuesUrl: `${APP_CONFIG.githubOrg}/issues`,
    badge: "Web SPA",
    tech: ["React 18", "Vite", "Telegram Blue Theme", "SSE Sync"]
  },
  {
    id: "llm-client",
    name: "cadence-llm-client",
    title: "FastAPI Speech & LLM Gateway",
    role: "Whisper STT & LLM Router",
    description: "High-performance FastAPI service executing local faster-whisper STT and flexible LLM extraction via Ollama (100% offline), OpenAI, or Anthropic.",
    githubUrl: APP_CONFIG.repos.llmClient,
    issuesUrl: `${APP_CONFIG.githubOrg}/issues`,
    badge: "AI Gateway",
    tech: ["FastAPI", "Faster-Whisper", "Ollama", "OpenAI", "Anthropic"]
  },
  {
    id: "infra",
    name: "cadence-infra",
    title: "Docker Infra & Compose Stack",
    role: "Container Deployment & Networking",
    description: "Complete Docker Compose stack orchestrating PostgreSQL 16, Redis 7, RabbitMQ 3, service healthchecks, network bridges, and environment defaults.",
    githubUrl: APP_CONFIG.repos.infra,
    issuesUrl: `${APP_CONFIG.githubOrg}/issues`,
    badge: "Infrastructure",
    tech: ["Docker", "Docker Compose", "Postgres 16", "Redis 7", "RabbitMQ 3"]
  }
];
