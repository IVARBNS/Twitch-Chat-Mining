from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./twitch_chat.db")
engine = None
async_session = None


def init_db():
    """Initialize database engine and session"""
    global engine, async_session
    engine = create_async_engine(DATABASE_URL, echo=False)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    return engine, async_session


def get_session():
    """Get database session"""
    if async_session is None:
        raise RuntimeError("Database not initialized. Call init_db() first.")
    return async_session()
