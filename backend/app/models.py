from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, JSON, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.sql import func
from datetime import datetime

Base = declarative_base()


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=func.now(), index=True)
    channel = Column(String, index=True)
    username = Column(String, index=True)
    message_text = Column(Text)
    sentiment_label = Column(String)  # POSITIVE, NEGATIVE, or NEUTRAL
    sentiment_score = Column(Float)
    is_toxic = Column(Boolean, default=False, index=True)
    toxicity_scores = Column(JSON)  # {toxic, severe_toxic, obscene, threat, insult, identity_hate}
    created_at = Column(DateTime, default=func.now())
