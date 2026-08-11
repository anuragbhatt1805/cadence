import { APP_CONFIG } from '../config/appConfig';

export const docsSections = [
  {
    id: "overview",
    title: "Introduction & Overview",
    badge: "Getting Started",
    summary: "Welcome to Cadence — the voice-first intelligent task orchestration engine.",
    content: `
### What is Cadence?

Cadence is a voice-first, intelligent task management platform designed to help you capture work effortlessly whether you're on the go using Telegram voice notes, working from your web dashboard, or interacting with an AI assistant.

### Key Capabilities

- **🎙️ Voice Note Processing**: Record spoken audio on Telegram or the web; Cadence automatically transcribes speech and extracts task titles, details, priorities, and due dates.
- **🔒 100% Offline AI Option**: Run fully self-hosted AI models via Faster-Whisper and Ollama with zero external cloud dependencies or telemetry.
- **⚡ Real-Time 2-Way Sync**: Any task created, updated, or completed on Telegram immediately reflects on your web dashboard via Server-Sent Events (SSE).
- **🔄 Priority Cascade**: Dynamic workload balancing that prevents high-priority task overload by intelligently rebalancing priorities.
- **⏰ Smart Milestone Notifications**: Automated reminders dispatched to Telegram at key intervals before task deadlines.
`
  },
  {
    id: "local-setup",
    title: "Local Installation Guide",
    badge: "Step-by-Step",
    summary: "Complete guide to spinning up Cadence locally using Docker Compose.",
    content: `
### Step 1: Clone the Repository

\`\`\`bash
git clone ${APP_CONFIG.githubOrg}.git
cd cadence/cadence-infra
\`\`\`

### Step 2: Set Environment Variables

Create your local \`.env\` file from the template:

\`\`\`bash
cp .env.example .env
\`\`\`

Open \`.env\` and add your Telegram bot token (obtained from @BotFather on Telegram):

\`\`\`env
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
STT_PROVIDER=local
WHISPER_MODEL=base
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3
\`\`\`

### Step 3: Launch Docker Stack

\`\`\`bash
docker-compose up --build
\`\`\`

### Step 4: Access Applications

- **Web SPA Dashboard**: \`${APP_CONFIG.webAppUrl}\` (or \`http://localhost:3000\`)
- **Landing & Docs Hub**: \`http://localhost:3002\`
- **Backend API**: \`http://localhost:3001/health\`
- **RabbitMQ Dashboard**: \`http://localhost:15672\` (\`cadence_mq\` / \`cadence_mq_password\`)
`
  },
  {
    id: "local-llm-setup",
    title: "Local LLM & Offline Setup",
    badge: "100% Offline",
    summary: "Running 100% offline self-hosted AI using Faster-Whisper and Ollama.",
    content: `
### Step 1: Install & Start Ollama

Install Ollama from [ollama.com](https://ollama.com) on your host machine:

\`\`\`bash
# Start Ollama service
ollama serve

# Pull your preferred model
ollama pull llama3.2:1b
# or
ollama pull qwen2.5:3b
# or
ollama pull llama3
\`\`\`

### Step 2: Configure Environment

In \`cadence-infra/.env\`:

\`\`\`env
# 100% Offline STT (Faster-Whisper)
STT_PROVIDER=local
WHISPER_MODEL=base   # Pre-downloaded during Docker image build

# 100% Offline LLM (Ollama)
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2:1b
\`\`\`

### Smart Startup Fallback

Cadence includes automatic verification:

1. Validates connection to Ollama on service boot.
2. If the configured model isn't downloaded yet, Cadence automatically detects installed models and falls back smoothly so your system never crashes.
`
  },
  {
    id: "openai-setup",
    title: "OpenAI Cloud AI Setup",
    badge: "Cloud AI",
    summary: "Configuring Cadence with OpenAI Whisper API and GPT-4o models.",
    content: `
### Configuring OpenAI Provider

If you prefer using cloud AI APIs instead of local models, configure \`cadence-infra/.env\`:

\`\`\`env
# Speech-to-Text via OpenAI Whisper API
STT_PROVIDER=openai

# LLM Extraction via OpenAI GPT Models
LLM_PROVIDER=openai
OPENAI_MODEL=gpt-4o-mini   # Options: gpt-4o-mini | gpt-4o | gpt-4-turbo

# API Credentials
OPENAI_API_KEY=sk-proj-your_openai_api_key_here
\`\`\`

### Restart Services

\`\`\`bash
docker-compose up -d cadence-llm-client
\`\`\`
`
  },
  {
    id: "hybrid-setup",
    title: "Hybrid Environment Setup",
    badge: "Flexible",
    summary: "Mixing local privacy-first STT with cloud LLMs or vice-versa.",
    content: `
### Option A: Local Whisper STT + Cloud Claude 3.5 Sonnet

Keep audio processing local for maximum privacy, but utilize Anthropic Claude for text extraction:

\`\`\`env
STT_PROVIDER=local
WHISPER_MODEL=base

LLM_PROVIDER=anthropic
ANTHROPIC_MODEL=claude-3-5-sonnet-20240620
ANTHROPIC_API_KEY=sk-ant-your_key
\`\`\`

### Option B: Cloud Whisper STT + Local Ollama LLM

Use Cloud Whisper API for rapid speech transcription, but keep LLM task extraction local:

\`\`\`env
STT_PROVIDER=openai
OPENAI_API_KEY=sk-proj-your_key

LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:3b
\`\`\`
`
  },
  {
    id: "cloud-setup",
    title: "Cloud VM Deployment",
    badge: "Cloud VM",
    summary: "Deploying Cadence to AWS EC2, DigitalOcean, or GCP Compute Engine.",
    content: `
### Step 1: Provision Server Instance

- Provision an **AWS EC2** (Ubuntu 22.04 LTS, t3.medium) or **DigitalOcean Droplet** (2 vCPU / 4GB RAM).
- Ensure Security Groups open ports: \`80\` (HTTP), \`443\` (HTTPS), \`3000\` (Web SPA), \`3002\` (Docs SPA).

### Step 2: Install Docker & Git

\`\`\`bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose git
sudo systemctl enable --now docker
\`\`\`

### Step 3: Deploy via Compose

\`\`\`bash
git clone ${APP_CONFIG.githubOrg}.git
cd cadence/cadence-infra
cp .env.example .env
# Edit .env with your Telegram bot token and secrets
docker-compose up -d --build
\`\`\`
`
  },
  {
    id: "k8s-setup",
    title: "Kubernetes (K8s) Setup",
    badge: "Enterprise",
    summary: "Production Kubernetes manifests, Secret templates, and Ingress routing.",
    content: `
### K8s Deployment Architecture

Deploy Cadence to any CNCF-compliant Kubernetes cluster (EKS, GKE, AKS, or k3s).

#### Secret Manifest (\`cadence-secrets.yaml\`)

\`\`\`yaml
apiVersion: v1
kind: Secret
metadata:
  name: cadence-secrets
type: Opaque
stringData:
  TELEGRAM_BOT_TOKEN: "your_bot_token_here"
  POSTGRES_PASSWORD: "secure_postgres_password"
  JWT_SECRET: "secure_jwt_secret"
\`\`\`

#### Backend Deployment (\`cadence-backend-deployment.yaml\`)

\`\`\`yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: cadence-backend
spec:
  replicas: 2
  selector:
    matchLabels:
      app: cadence-backend
  template:
    metadata:
      labels:
        app: cadence-backend
    spec:
      containers:
      - name: backend
        image: cadence/cadence-backend:latest
        ports:
        - containerPort: 3001
        envFrom:
        - secretRef:
            name: cadence-secrets
        readinessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 5
          periodSeconds: 10
\`\`\`
`
  },
  {
    id: "user-manual",
    title: "User Manual & Usage Guide",
    badge: "User Manual",
    summary: "How to create, edit, filter, and manage tasks across Telegram and Web.",
    content: `
### 🎙️ Creating Tasks via Telegram Voice Memos

1. Open Telegram and search for \`${APP_CONFIG.telegramBot}\`.
2. Send \`/start\` to register your user account.
3. Tap & hold the mic button in Telegram and send a voice memo:
   > *"Remind me to publish Cadence release notes tomorrow at 5pm high priority"*
4. Cadence automatically transcribes the audio, extracts the title, priority, due date, and details, and creates the task!

### 📝 Creating Tasks via Telegram Guided Form

1. Send \`/new\` in Telegram and select **Guided Form**.
2. Complete the 4-step wizard:
   - **Step 1/4**: Enter Task Title (e.g. *"Publish Cadence release notes"*)
   - **Step 2/4**: Enter Content / Details (or type \`/skip\` to leave blank)
   - **Step 3/4**: Enter Due Date (e.g. *"today 5pm"*, *"tomorrow 10am"*, or \`/skip\`)
   - **Step 4/4**: Tap Priority button (**High**, **Medium**, or **Low**)

### 💻 Web Dashboard SPA Login & Real-Time Sync

1. Open \`${APP_CONFIG.webAppUrl}\` in your browser.
2. Enter your Telegram username or chat ID.
3. Check Telegram — your bot sends a 6-digit verification OTP.
4. Enter the 6-digit OTP code on the web dashboard to log in!
5. Any task action on Telegram immediately syncs to your web browser in real-time!
`
  }
];
