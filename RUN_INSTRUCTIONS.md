# How to Run the Twitch Chat Mining App

## Quick Start

### 1) Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
pip install -r requirements.txt
```

Create `backend/.env`:

```env
TWITCH_OAUTH_TOKEN=oauth:your_token_here
TWITCH_USERNAME=your_bot_username
TWITCH_CLIENT_ID=your_client_id_here
TWITCH_CHANNELS=channel1,channel2
DATABASE_URL=sqlite+aiosqlite:///./twitch_chat.db
BACKEND_PORT=8000
```

Notes:
- `TWITCH_CLIENT_ID` and `TWITCH_CHANNELS` are only required for the **emote fetcher**.
- The backend does **not** auto-connect to Twitch. Use the UI Connect button.

Optional (recommended): fetch emotes

```bash
python app/get_emotes.py
```

Start backend:

```bash
uvicorn app.main:app --reload --port 8000
```

### 2) Frontend (new terminal)

```bash
cd frontend
npm install
npm run dev
```

Frontend URL: `http://localhost:5173`

If you changed the backend port, set:

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000/ws
```

### 3) Use the App

1. Open `http://localhost:5173`
2. Click **Connect** and enter channels
3. Explore Dashboard, Latency Analysis, and User Analytics

## Troubleshooting

**Backend**
- Models take ~30-90s to load on first run (CPU)
- If token issues: verify `TWITCH_OAUTH_TOKEN` + `TWITCH_USERNAME`
- Port in use: change `BACKEND_PORT` or stop the other process

**Frontend**
- Cannot connect: confirm backend is running on `http://localhost:8000`
- WebSocket fails: check `VITE_WS_URL`
- `npm install` fails: ensure Node.js 16+

## Running Both Servers

You need **two terminals**:
- **Terminal 1:** backend (uvicorn)
- **Terminal 2:** frontend (vite)
