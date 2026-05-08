# Railway Backend Deployment

Use this when Render is serving the wrong backend service.

## Create Backend Service

1. Open Railway and create a new project from GitHub.
2. Select `kranthi-06/tradeai`.
3. Railway will read `railway.json`.
4. Confirm the service uses:

```text
Builder: Dockerfile
Dockerfile Path: Dockerfile.backend
Healthcheck Path: /api/v1/live
```

## Add Redis

Add a Redis database/service in the same Railway project. Copy its public/internal Redis connection string into the backend service as:

```env
REDIS_URL=YOUR_RAILWAY_REDIS_URL
```

## Backend Variables

Add these to the Railway backend service variables:

```env
ENVIRONMENT=production
DEBUG=false
LOG_LEVEL=INFO
LOG_JSON=true
APP_NAME=NeuroTrade AI
APP_VERSION=2.0.0

MONGODB_URI=YOUR_MONGODB_URI
MONGODB_DB_NAME=neurotrade
GROQ_API_KEY=YOUR_GROQ_API_KEY
NEWS_API_KEY=YOUR_NEWS_API_KEY
JWT_SECRET=YOUR_LONG_RANDOM_SECRET
REDIS_URL=YOUR_RAILWAY_REDIS_URL

CORS_ORIGINS=https://tradeai-tau.vercel.app,http://localhost:5173
WEBSOCKET_URL=wss://YOUR_RAILWAY_BACKEND_DOMAIN
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
MODEL_DIR=./models
YOLO_MODEL_PATH=../best.pt
SENTRY_DSN=
```

## After Deploy

Railway gives a domain like:

```text
https://tradeai-backend-production.up.railway.app
```

Test:

```text
https://YOUR_RAILWAY_BACKEND_DOMAIN/api/v1/live
https://YOUR_RAILWAY_BACKEND_DOMAIN/api/v1/status
```

Then update Vercel frontend variables:

```env
VITE_API_URL=https://YOUR_RAILWAY_BACKEND_DOMAIN/api/v1
VITE_WS_URL=wss://YOUR_RAILWAY_BACKEND_DOMAIN
```
