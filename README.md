# Twitch Chat Mining

Real-time Twitch chat analysis with sentiment + toxicity detection, live dashboards, and user analytics.

## Features

- **Live chat monitoring** via Twitch IRC (connect/disconnect from the UI)
- **Sentiment analysis** (Twitter-RoBERTa) and **toxicity detection** (Detoxify)
- **Live dashboard** with charts, filters, and chat feed
- **Latency analysis** page with performance breakdowns
- **User analytics** (leaderboards, profiles, repeat offenders, watchlist)
- **SQLite storage** for historical analysis
- **WebSocket updates** for real-time chat

## Architecture

- **Backend:** FastAPI + SQLAlchemy (async) + SQLite
- **Frontend:** React + Vite + Recharts
- **Models:**
  - Sentiment: local `twitter-roberta/` (Twitter-RoBERTa)
  - Toxicity: Detoxify (downloads on first run)

## Prerequisites

- Python 3.9+
- Node.js 16+
- Twitch OAuth token (for chat connection)

## Setup

### 1) Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
pip install -r requirements.txt
```

Create a `backend/.env` file:

```env
TWITCH_OAUTH_TOKEN=oauth:your_token_here
TWITCH_USERNAME=your_bot_username
TWITCH_CLIENT_ID=your_client_id_here
TWITCH_CHANNELS=channel1,channel2
DATABASE_URL=sqlite+aiosqlite:///./twitch_chat.db
BACKEND_PORT=8000
```

Notes:

- `TWITCH_CLIENT_ID` and `TWITCH_CHANNELS` are only needed for **emote fetching**.
- The app connects to Twitch **only when you click Connect in the UI**.

#### Optional: Fetch Twitch emotes

Emotes are used to clean messages before NLP. This step is optional but recommended.

```bash
python app/get_emotes.py
```

This pulls:

- Global emotes
- Channel emotes for channels listed in `TWITCH_CHANNELS`

### 2) Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend URL: `http://localhost:5173`

If you run the backend on a different port, set:

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000/ws
```

## Usage

1. Start backend and frontend
2. Open `http://localhost:5173`
3. Connect to Twitch channels from the UI
4. Explore:
   - Dashboard (live stats + chat)
   - Latency Analysis
   - User Analytics

## API Endpoints (Highlights)

**Core**

- `GET /api/health`
- `GET /api/messages`
- `GET /api/statistics`
- `GET /api/trends`

**Connection**

- `GET /api/connection/status`
- `POST /api/connection/connect`
- `POST /api/connection/disconnect`

**Latency**

- `GET /api/latency/stats`
- `GET /api/latency/history`
- `GET /api/latency/distribution`
- `POST /api/latency/export`

**Charts**

- `GET /api/charts/message-volume`
- `GET /api/charts/toxicity-categories`
- `GET /api/charts/current-sentiment`

**Users**

- `GET /api/users/search`
- `GET /api/users/leaderboard`
- `GET /api/users/{username}/profile`
- `GET /api/users/{username}/messages`
- `GET /api/users/{username}/trends`
- `GET /api/users/compare`
- `GET /api/users/repeat-offenders`

**WebSocket**

- `WS /ws`

## Project Structure

```
Proiect/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/
│   │   ├── latency_tracker.py
│   │   ├── twitch_client.py
│   │   ├── emote_processor.py
│   │   └── get_emotes.py
│   ├── emotes/
│   ├── logs/
│   ├── requirements.txt
│   └── twitch_chat.db
├── frontend/
│   ├── src/
│   └── package.json
├── twitter-roberta/
├── README.md
└── RUN_INSTRUCTIONS.md
```

## Notes

- First model load can take a minute (especially on CPU).
- Database file is created automatically on first run.
- WebSocket reconnects automatically if the backend restarts.

You can download the 'twitter-roberta' model [here](https://drive.google.com/drive/folders/1j55K9WU6MZCMBmAAfypproWYYjZobC5r?usp=sharing), and it should be placed directly in the project forlder together with the 'backend' and 'frontend' folders.

## License

Educational/research project.
