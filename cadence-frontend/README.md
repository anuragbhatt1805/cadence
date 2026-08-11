# Cadence Web Dashboard SPA (`cadence-frontend`)

The **cadence-frontend** microservice is a modern React Single Page Application (SPA) providing real-time task management, Glassmorphism UI components, Telegram OTP authentication, and live Server-Sent Events (SSE) notification streams.

---

## 🏗️ Component Architecture

```
┌───────────────────────┐           ┌───────────────────────┐           ┌───────────────────────┐
│     React Web SPA     │◄───REST──►│    Express Backend    │◄───SSE────│    Redis Pub/Sub      │
│  (cadence-frontend)   │   Auth/API│   (cadence-backend)   │ Events/Buf│  (sse_buffer:user_id) │
└───────────────────────┘           └───────────────────────┘           └───────────────────────┘
```

---

## 🚀 Key Features

- **💎 Glassmorphism Design System**: Modern dark aesthetics built with Vanilla CSS tokens, custom gradients, responsive flexbox/grid layouts, and Lucide React icons.
- **🔑 Telegram OTP Login**: Simple passwordless login requesting a 6-digit OTP code sent directly to the user's Telegram chat.
- **⚡ Real-Time SSE Feed (`NotificationFeed.jsx`)**: Connected to `/api/sse` with automatic task list auto-refresh whenever task events occur on Telegram or Web.
- **📊 Interactive Task Dashboard (`TaskDashboard.jsx`)**: Filtering by Status (Pending, Completed, All) and Priority (High, Medium, Low) with inline task completion toggles and modal editing.

---

## 🛠️ Configuration & Nginx Proxy

In production, `cadence-frontend` is served via Nginx on port `3000`. The `nginx.conf` includes a dedicated unbuffered route for Server-Sent Events:

```nginx
location /api/sse {
    proxy_pass http://cadence-backend:3001/api/sse;
    proxy_http_version 1.1;
    proxy_set_header Connection '';
    proxy_set_header Cache-Control 'no-cache';
    proxy_set_header X-Accel-Buffering 'no';
    proxy_buffering off;
    proxy_read_timeout 3600s;
}
```

---

## 🔧 Local Development

```bash
# Install dependencies
npm install

# Start dev server (Vite on http://localhost:3000)
npm run dev

# Build for production
npm run build
```

---

## 🐛 Issues & Contributions

Found a bug or issue specific to the Web Frontend? Submit an issue at:  
👉 **[cadence-frontend Issues Tracker](https://github.com/your-org/cadence-frontend/issues)**

---

## 📄 License
This microservice is open-source software licensed under the [MIT License](LICENSE).
