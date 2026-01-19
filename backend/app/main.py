import asyncio
import logging
import os
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from app.models import Base
from app.nlp_processor import NLPProcessor
from app.twitch_client import TwitchChatClient
from app.websocket_manager import manager
from app.database import init_db, get_session
from app.api import routes, websocket
from app.latency_tracker import latency_tracker

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# Global instances
nlp_processor = None
twitch_client = None
background_task = None
connection_status = {
    "is_connected": False,
    "channels": [],
    "message_count": 0
}


async def process_twitch_message(message_data: dict):
    """Process incoming Twitch message through NLP and store in database"""
    global connection_status
    
    # Start latency measurement
    measurement = latency_tracker.create_measurement()
    
    try:
        from app.models import ChatMessage
        from datetime import datetime
        
        # Preprocessing stage
        measurement.preprocessing_start = time.time()
        preprocessed_text = nlp_processor.preprocess_text(message_data["message"])
        measurement.preprocessing_end = time.time()
        
        # Sentiment inference stage
        measurement.sentiment_start = time.time()
        sentiment_label, sentiment_score = nlp_processor.predict_sentiment(message_data["message"])
        measurement.sentiment_end = time.time()
        
        # Toxicity inference stage
        measurement.toxicity_start = time.time()
        is_toxic, toxicity_scores = nlp_processor.predict_toxicity(message_data["message"])
        measurement.toxicity_end = time.time()

        # Database stage
        measurement.db_start = time.time()
        
        db_message = ChatMessage(
            timestamp=message_data.get("timestamp", datetime.utcnow()),
            channel=message_data["channel"],
            username=message_data["username"],
            message_text=message_data["message"],
            sentiment_label=sentiment_label,
            sentiment_score=sentiment_score,
            is_toxic=is_toxic,
            toxicity_scores=toxicity_scores,
        )

        session = get_session()
        async with session:
            session.add(db_message)
            await session.commit()
            await session.refresh(db_message)
        
        measurement.db_end = time.time()
        measurement.message_id = db_message.id

        # Update message count
        connection_status["message_count"] += 1

        # Broadcast to WebSocket clients
        message_response = {
            "id": db_message.id,
            "timestamp": db_message.timestamp.isoformat() + "Z",  # Add Z to indicate UTC
            "channel": db_message.channel,
            "username": db_message.username,
            "message_text": db_message.message_text,
            "sentiment_label": db_message.sentiment_label,
            "sentiment_score": db_message.sentiment_score,
            "is_toxic": db_message.is_toxic,
            "toxicity_scores": db_message.toxicity_scores,
        }

        await manager.broadcast({"type": "new_message", "data": message_response})
        
        # Record final timestamp and log measurement
        measurement.broadcast_end = time.time()
        latency_tracker.record_measurement(measurement)

        logger.debug(
            f"Processed message from {message_data['username']}: {sentiment_label}, toxic: {is_toxic}, latency: {measurement.total_ms:.2f}ms"
        )

    except Exception as e:
        logger.error(f"Error processing message: {e}")


async def start_twitch_client(channels: list):
    """Start the Twitch IRC client in background"""
    global twitch_client, connection_status

    oauth_token = os.getenv("TWITCH_OAUTH_TOKEN")
    username = os.getenv("TWITCH_USERNAME")

    if not oauth_token or not username:
        raise ValueError("Twitch credentials not configured. Required: TWITCH_OAUTH_TOKEN, TWITCH_USERNAME in .env")

    if not channels:
        raise ValueError("No channels specified")

    # Stop existing client if running
    if twitch_client and twitch_client.is_connected:
        await stop_twitch_client()

    try:
        twitch_client = TwitchChatClient(
            oauth_token=oauth_token,
            username=username,
            channels=channels,
            message_callback=process_twitch_message,
        )

        # Run in background
        asyncio.create_task(twitch_client.connect())
        
        # Start latency tracking session
        latency_tracker.start_session()
        
        # Update connection status
        connection_status["is_connected"] = True
        connection_status["channels"] = channels
        connection_status["message_count"] = 0
        
        logger.info(f"Twitch client started for channels: {channels}")
        return True

    except Exception as e:
        logger.error(f"Failed to start Twitch client: {e}")
        connection_status["is_connected"] = False
        raise


async def stop_twitch_client():
    """Stop the Twitch IRC client"""
    global twitch_client, connection_status
    
    if twitch_client:
        await twitch_client.disconnect()
        twitch_client = None
    
    connection_status["is_connected"] = False
    connection_status["channels"] = []
    logger.info("Twitch client stopped")
    return True


def get_connection_status():
    """Get current connection status"""
    global connection_status, twitch_client
    
    # Update is_connected based on actual client state
    if twitch_client and twitch_client.is_connected:
        connection_status["is_connected"] = True
        connection_status["channels"] = twitch_client.channels
    elif not twitch_client:
        # Client has been stopped
        connection_status["is_connected"] = False
        connection_status["channels"] = []
    
    return connection_status


def get_latency_tracker():
    """Get the latency tracker instance"""
    return latency_tracker


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifespan context manager for startup and shutdown"""
    global nlp_processor

    # Startup
    logger.info("Starting application...")

    # Initialize database
    engine, _ = init_db()

    # Create tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    logger.info("Database initialized")

    # Load NLP models
    logger.info("Loading NLP models...")
    nlp_processor = NLPProcessor()
    nlp_processor.load_models()
    logger.info("NLP models loaded")

    # NOTE: Twitch client is NOT started automatically anymore
    # Use the /api/connection/connect endpoint to start it
    logger.info("Backend ready. Use frontend to connect to Twitch channels.")

    yield

    # Shutdown
    logger.info("Shutting down application...")
    if twitch_client:
        await twitch_client.disconnect()
    await engine.dispose()
    logger.info("Application shut down")


# Create FastAPI app
app = FastAPI(
    title="Twitch Chat Mining API",
    description="Real-time Twitch chat text mining with sentiment and toxicity detection",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
    ],  # React dev servers
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(routes.router, prefix="/api", tags=["api"])


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "Twitch Chat Mining API",
        "docs": "/docs",
        "health": "/api/health",
    }


# WebSocket route
@app.websocket("/ws")
async def websocket_route(ws: WebSocket):
    await websocket.websocket_endpoint(ws)


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("BACKEND_PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
