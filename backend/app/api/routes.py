from fastapi import APIRouter, Query, HTTPException
from sqlalchemy import select, func, and_, Integer
from datetime import datetime, timedelta
from typing import Optional, List
from app.models import ChatMessage
from app.database import get_session
from pydantic import BaseModel

router = APIRouter()


# Pydantic models for responses
class MessageResponse(BaseModel):
    id: int
    timestamp: datetime
    channel: str
    username: str
    message_text: str
    sentiment_label: str
    sentiment_score: float
    is_toxic: bool
    toxicity_scores: dict

    class Config:
        from_attributes = True


class StatisticsResponse(BaseModel):
    total_messages: int
    sentiment_distribution: dict
    toxicity_rate: float
    average_sentiment_score: float
    messages_per_channel: dict


class TrendPoint(BaseModel):
    timestamp: datetime
    positive: int
    negative: int
    neutral: int
    toxic: int
    non_toxic: int


@router.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy"}


@router.get("/channels/list")
async def get_channels_list():
    """Get list of all unique channels in the database"""
    async with get_session() as session:
        query = select(ChatMessage.channel).distinct().order_by(ChatMessage.channel)
        result = await session.execute(query)
        channels = [row[0] for row in result.all()]
        return {"channels": channels, "count": len(channels)}


@router.get("/database/status")
async def get_database_status():
    """Check if there's any data in the database"""
    async with get_session() as session:
        count_query = select(func.count(ChatMessage.id))
        result = await session.execute(count_query)
        total = result.scalar() or 0
        
        # Get first channel if any
        first_channel_query = select(ChatMessage.channel).distinct().order_by(ChatMessage.channel).limit(1)
        first_channel_result = await session.execute(first_channel_query)
        first_channel = first_channel_result.scalar()
        
        return {
            "has_data": total > 0,
            "total_messages": total,
            "first_channel": first_channel
        }


@router.get("/channels/{channel}/date-range")
async def get_channel_date_range(channel: str):
    """Get available date range for a specific channel"""
    async with get_session() as session:
        # Get min and max timestamps for the channel
        min_query = select(func.min(ChatMessage.timestamp)).where(ChatMessage.channel == channel)
        max_query = select(func.max(ChatMessage.timestamp)).where(ChatMessage.channel == channel)
        
        min_result = await session.execute(min_query)
        max_result = await session.execute(max_query)
        
        min_date = min_result.scalar()
        max_date = max_result.scalar()
        
        if not min_date or not max_date:
            return {"channel": channel, "min_date": None, "max_date": None, "has_data": False}
        
        return {
            "channel": channel,
            "min_date": min_date.isoformat() + "Z",
            "max_date": max_date.isoformat() + "Z",
            "has_data": True
        }


@router.get("/messages", response_model=List[MessageResponse])
async def get_messages(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    channel: Optional[str] = None,
    username: Optional[str] = None,
    sentiment: Optional[str] = None,
    is_toxic: Optional[bool] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
):
    """Get historical messages with filtering and pagination"""
    async with get_session() as session:
        query = select(ChatMessage)
        
        # Apply filters
        conditions = []
        if channel:
            conditions.append(ChatMessage.channel == channel)
        if username:
            conditions.append(ChatMessage.username == username)
        if sentiment:
            conditions.append(ChatMessage.sentiment_label == sentiment.upper())
        if is_toxic is not None:
            conditions.append(ChatMessage.is_toxic == is_toxic)
        if start_time:
            conditions.append(ChatMessage.timestamp >= start_time)
        if end_time:
            conditions.append(ChatMessage.timestamp <= end_time)
        
        if conditions:
            query = query.where(and_(*conditions))
        
        # Order by timestamp descending
        query = query.order_by(ChatMessage.timestamp.desc())
        
        # Pagination
        query = query.offset(skip).limit(limit)
        
        result = await session.execute(query)
        messages = result.scalars().all()
        
        return messages


@router.get("/statistics", response_model=StatisticsResponse)
async def get_statistics(
    channel: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    sentiment: Optional[str] = None,
    is_toxic: Optional[bool] = None
):
    """Get aggregate statistics"""
    async with get_session() as session:
        # Build conditions for all queries
        conditions = []
        if channel:
            conditions.append(ChatMessage.channel == channel)
        if start_time:
            conditions.append(ChatMessage.timestamp >= start_time)
        if end_time:
            conditions.append(ChatMessage.timestamp <= end_time)
        if sentiment:
            conditions.append(ChatMessage.sentiment_label == sentiment.upper())
        if is_toxic is not None:
            conditions.append(ChatMessage.is_toxic == is_toxic)
        
        # Total messages - use direct count, not subquery
        total_query = select(func.count(ChatMessage.id)).select_from(ChatMessage)
        if conditions:
            total_query = total_query.where(and_(*conditions))
        total_result = await session.execute(total_query)
        total_messages = total_result.scalar() or 0
        
        if total_messages == 0:
            return StatisticsResponse(
                total_messages=0,
                sentiment_distribution={"POSITIVE": 0, "NEGATIVE": 0, "NEUTRAL": 0},
                toxicity_rate=0.0,
                average_sentiment_score=0.0,
                messages_per_channel={}
            )
        
        # Sentiment distribution
        sentiment_query = select(
            ChatMessage.sentiment_label,
            func.count(ChatMessage.id).label("count")
        )
        if conditions:
            sentiment_query = sentiment_query.where(and_(*conditions))
        sentiment_query = sentiment_query.group_by(ChatMessage.sentiment_label)
        sentiment_result = await session.execute(sentiment_query)
        sentiment_data = {row[0]: row[1] for row in sentiment_result.all()}
        sentiment_distribution = {
            "POSITIVE": sentiment_data.get("POSITIVE", 0),
            "NEGATIVE": sentiment_data.get("NEGATIVE", 0),
            "NEUTRAL": sentiment_data.get("NEUTRAL", 0)
        }
        
        # Toxicity rate
        toxic_query = select(func.count(ChatMessage.id))
        if conditions:
            toxic_query = toxic_query.where(and_(*conditions))
        toxic_query = toxic_query.where(ChatMessage.is_toxic == True)
        toxic_result = await session.execute(toxic_query)
        toxic_count = toxic_result.scalar() or 0
        toxicity_rate = (toxic_count / total_messages) * 100 if total_messages > 0 else 0.0
        
        # Average sentiment score (convert to -1 to 1 scale for calculation)
        avg_query = select(func.avg(ChatMessage.sentiment_score))
        if conditions:
            avg_query = avg_query.where(and_(*conditions))
        avg_result = await session.execute(avg_query)
        avg_score = avg_result.scalar() or 0.0
        
        # Messages per channel
        channel_query = select(
            ChatMessage.channel,
            func.count(ChatMessage.id).label("count")
        )
        if conditions:
            # Remove channel condition for this query
            channel_conditions = [c for c in conditions if not isinstance(c.left, type(ChatMessage.channel)) or c.left.name != "channel"]
            if channel_conditions:
                channel_query = channel_query.where(and_(*channel_conditions))
        channel_query = channel_query.group_by(ChatMessage.channel)
        channel_result = await session.execute(channel_query)
        messages_per_channel = {row[0]: row[1] for row in channel_result.all()}
        
        return StatisticsResponse(
            total_messages=total_messages,
            sentiment_distribution=sentiment_distribution,
            toxicity_rate=toxicity_rate,
            average_sentiment_score=float(avg_score),
            messages_per_channel=messages_per_channel
        )


@router.get("/trends", response_model=List[TrendPoint])
async def get_trends(
    channel: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    interval_minutes: int = Query(5, ge=1, le=60),
    sentiment: Optional[str] = None,
    is_toxic: Optional[bool] = None
):
    """Get time-series trend data for charts"""
    async with get_session() as session:
        # Build conditions
        conditions = []
        
        # Default to last hour if no time range specified
        if not end_time:
            end_time = datetime.utcnow()
        if not start_time:
            start_time = end_time - timedelta(hours=1)
        
        conditions.append(ChatMessage.timestamp >= start_time)
        conditions.append(ChatMessage.timestamp <= end_time)
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        if sentiment:
            conditions.append(ChatMessage.sentiment_label == sentiment.upper())
        if is_toxic is not None:
            conditions.append(ChatMessage.is_toxic == is_toxic)
        
        query = select(ChatMessage).where(and_(*conditions))
        
        result = await session.execute(query)
        messages = result.scalars().all()
        
        # Group by time intervals
        interval = timedelta(minutes=interval_minutes)
        trends = {}
        
        for message in messages:
            # Round timestamp to interval
            rounded_time = message.timestamp.replace(
                minute=(message.timestamp.minute // interval_minutes) * interval_minutes,
                second=0,
                microsecond=0
            )
            
            if rounded_time not in trends:
                trends[rounded_time] = {
                    "positive": 0,
                    "negative": 0,
                    "neutral": 0,
                    "toxic": 0,
                    "non_toxic": 0
                }
            
            # Count sentiment
            if message.sentiment_label == "POSITIVE":
                trends[rounded_time]["positive"] += 1
            elif message.sentiment_label == "NEGATIVE":
                trends[rounded_time]["negative"] += 1
            else:
                trends[rounded_time]["neutral"] += 1
            
            # Count toxicity
            if message.is_toxic:
                trends[rounded_time]["toxic"] += 1
            else:
                trends[rounded_time]["non_toxic"] += 1
        
        # Convert to list and sort by timestamp
        trend_list = [
            TrendPoint(timestamp=ts, **data)
            for ts, data in sorted(trends.items())
        ]
        
        return trend_list


# ========== Connection Control Endpoints ==========

class ConnectRequest(BaseModel):
    channels: List[str]


class ConnectionStatusResponse(BaseModel):
    is_connected: bool
    channels: List[str]
    message_count: int


@router.get("/connection/status", response_model=ConnectionStatusResponse)
async def get_connection_status():
    """Get current Twitch connection status"""
    from app.main import get_connection_status
    status = get_connection_status()
    return ConnectionStatusResponse(**status)


@router.post("/connection/connect")
async def connect_to_twitch(request: ConnectRequest):
    """Connect to Twitch IRC and start monitoring channels"""
    from app.main import start_twitch_client
    
    if not request.channels:
        raise HTTPException(status_code=400, detail="At least one channel is required")
    
    # Clean channel names (remove # if present, lowercase)
    channels = [ch.strip().lower().replace("#", "") for ch in request.channels if ch.strip()]
    
    if not channels:
        raise HTTPException(status_code=400, detail="At least one valid channel is required")
    
    try:
        await start_twitch_client(channels)
        return {
            "success": True,
            "message": f"Connected to channels: {', '.join(channels)}",
            "channels": channels
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to connect: {str(e)}")


@router.post("/connection/disconnect")
async def disconnect_from_twitch():
    """Disconnect from Twitch IRC and stop monitoring"""
    from app.main import stop_twitch_client, get_connection_status
    
    status = get_connection_status()
    if not status["is_connected"]:
        return {
            "success": True,
            "message": "Already disconnected",
            "message_count": status["message_count"]
        }
    
    try:
        await stop_twitch_client()
        return {
            "success": True,
            "message": "Disconnected from Twitch",
            "message_count": status["message_count"]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to disconnect: {str(e)}")


# ========== Advanced Charts Endpoints ==========

@router.get("/charts/message-volume")
async def get_message_volume(
    channel: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None,
    interval_minutes: int = Query(5, ge=1, le=60)
):
    """Get message volume over time for area chart"""
    async with get_session() as session:
        conditions = []
        
        if not end_time:
            end_time = datetime.utcnow()
        if not start_time:
            start_time = end_time - timedelta(hours=1)
        
        conditions.append(ChatMessage.timestamp >= start_time)
        conditions.append(ChatMessage.timestamp <= end_time)
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        
        query = select(ChatMessage.timestamp).where(and_(*conditions))
        result = await session.execute(query)
        timestamps = [row[0] for row in result.all()]
        
        # Group by time intervals
        volume = {}
        for ts in timestamps:
            rounded_time = ts.replace(
                minute=(ts.minute // interval_minutes) * interval_minutes,
                second=0,
                microsecond=0
            )
            volume[rounded_time] = volume.get(rounded_time, 0) + 1
        
        # Convert to list and sort
        volume_list = [
            {"timestamp": ts.isoformat() + "Z", "count": count}
            for ts, count in sorted(volume.items())
        ]
        
        return {"data": volume_list, "total": len(timestamps)}


@router.get("/charts/toxicity-categories")
async def get_toxicity_categories(
    channel: Optional[str] = None,
    start_time: Optional[datetime] = None,
    end_time: Optional[datetime] = None
):
    """Get breakdown of toxicity categories (from Detoxify scores)"""
    async with get_session() as session:
        conditions = []
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        if start_time:
            conditions.append(ChatMessage.timestamp >= start_time)
        if end_time:
            conditions.append(ChatMessage.timestamp <= end_time)
        
        # Only get toxic messages for category breakdown
        conditions.append(ChatMessage.is_toxic == True)
        
        query = select(ChatMessage.toxicity_scores)
        if conditions:
            query = query.where(and_(*conditions))
        
        result = await session.execute(query)
        scores_list = [row[0] for row in result.all()]
        
        if not scores_list:
            return {
                "categories": {
                    "toxicity": 0,
                    "severe_toxicity": 0,
                    "obscene": 0,
                    "threat": 0,
                    "insult": 0,
                    "identity_attack": 0
                },
                "total_toxic_messages": 0
            }
        
        # Aggregate scores - count messages where each category > 0.5
        categories = {
            "toxicity": 0,
            "severe_toxicity": 0,
            "obscene": 0,
            "threat": 0,
            "insult": 0,
            "identity_attack": 0
        }
        
        for scores in scores_list:
            if scores:
                for cat in categories:
                    if scores.get(cat, 0) > 0.5:
                        categories[cat] += 1
        
        return {
            "categories": categories,
            "total_toxic_messages": len(scores_list)
        }


@router.get("/charts/current-sentiment")
async def get_current_sentiment(
    channel: Optional[str] = None,
    window_minutes: int = Query(5, ge=1, le=60)
):
    """Get current sentiment for gauge display (recent messages)"""
    async with get_session() as session:
        end_time = datetime.utcnow()
        start_time = end_time - timedelta(minutes=window_minutes)
        
        conditions = [
            ChatMessage.timestamp >= start_time,
            ChatMessage.timestamp <= end_time
        ]
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        
        query = select(
            ChatMessage.sentiment_label,
            ChatMessage.sentiment_score
        ).where(and_(*conditions))
        
        result = await session.execute(query)
        messages = result.all()
        
        if not messages:
            return {
                "score": 0.5,
                "label": "NEUTRAL",
                "message_count": 0,
                "distribution": {"POSITIVE": 0, "NEGATIVE": 0, "NEUTRAL": 0}
            }
        
        # Calculate average score and distribution
        total_score = 0
        distribution = {"POSITIVE": 0, "NEGATIVE": 0, "NEUTRAL": 0}
        
        for label, score in messages:
            # Convert sentiment to 0-1 scale: NEGATIVE=0, NEUTRAL=0.5, POSITIVE=1
            if label == "POSITIVE":
                total_score += 1.0
                distribution["POSITIVE"] += 1
            elif label == "NEGATIVE":
                total_score += 0.0
                distribution["NEGATIVE"] += 1
            else:
                total_score += 0.5
                distribution["NEUTRAL"] += 1
        
        avg_score = total_score / len(messages)
        
        # Determine overall label
        if avg_score > 0.6:
            overall_label = "POSITIVE"
        elif avg_score < 0.4:
            overall_label = "NEGATIVE"
        else:
            overall_label = "NEUTRAL"
        
        return {
            "score": round(avg_score, 3),
            "label": overall_label,
            "message_count": len(messages),
            "distribution": distribution,
            "window_minutes": window_minutes
        }


# ========== Latency Analysis Endpoints ==========

@router.get("/latency/stats")
async def get_latency_stats():
    """Get comprehensive latency statistics"""
    from app.main import get_latency_tracker
    tracker = get_latency_tracker()
    return tracker.get_statistics()


@router.get("/latency/history")
async def get_latency_history(limit: int = 500):
    """Get recent latency measurements for plotting"""
    from app.main import get_latency_tracker
    tracker = get_latency_tracker()
    return {"history": tracker.get_latency_history(limit)}


@router.get("/latency/distribution")
async def get_latency_distribution(bins: int = 20):
    """Get latency distribution for histogram"""
    from app.main import get_latency_tracker
    tracker = get_latency_tracker()
    return tracker.get_distribution(bins)


@router.post("/latency/export")
async def export_latency_data():
    """Export latency data to CSV file"""
    from app.main import get_latency_tracker
    tracker = get_latency_tracker()
    filepath = tracker.export_to_csv()
    return {"success": True, "filepath": filepath}


# ========== User Analytics Endpoints ==========

@router.get("/users/search")
async def search_users(
    query: str = Query("", min_length=0),
    channel: Optional[str] = None,
    limit: int = Query(20, ge=1, le=100)
):
    """Search for users by username"""
    async with get_session() as session:
        conditions = []
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        
        if query:
            conditions.append(ChatMessage.username.ilike(f"%{query}%"))
        
        # Get distinct usernames with message count
        user_query = select(
            ChatMessage.username,
            func.count(ChatMessage.id).label("message_count")
        )
        
        if conditions:
            user_query = user_query.where(and_(*conditions))
        
        user_query = user_query.group_by(ChatMessage.username).order_by(
            func.count(ChatMessage.id).desc()
        ).limit(limit)
        
        result = await session.execute(user_query)
        users = [{"username": row[0], "message_count": row[1]} for row in result.all()]
        
        return {"users": users, "count": len(users)}


@router.get("/users/leaderboard")
async def get_user_leaderboard(
    category: str = Query("active", regex="^(active|positive|negative|toxic)$"),
    channel: Optional[str] = None,
    limit: int = Query(20, ge=1, le=100)
):
    """Get user leaderboard by category: active, positive, negative, toxic"""
    async with get_session() as session:
        conditions = []
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        
        if category == "active":
            # Most messages
            query = select(
                ChatMessage.username,
                func.count(ChatMessage.id).label("value"),
                func.avg(ChatMessage.sentiment_score).label("avg_sentiment")
            )
            if conditions:
                query = query.where(and_(*conditions))
            query = query.group_by(ChatMessage.username).order_by(
                func.count(ChatMessage.id).desc()
            ).limit(limit)
            
        elif category == "positive":
            # Highest average positive sentiment (only users with POSITIVE labels)
            query = select(
                ChatMessage.username,
                func.count(ChatMessage.id).label("total_messages"),
                func.sum(func.cast(ChatMessage.sentiment_label == "POSITIVE", Integer)).label("positive_count")
            )
            if conditions:
                query = query.where(and_(*conditions))
            query = query.group_by(ChatMessage.username).having(
                func.count(ChatMessage.id) >= 3  # Minimum 3 messages
            ).order_by(
                (func.sum(func.cast(ChatMessage.sentiment_label == "POSITIVE", Integer)) * 100.0 / func.count(ChatMessage.id)).desc()
            ).limit(limit)
            
        elif category == "negative":
            # Highest average negative sentiment
            query = select(
                ChatMessage.username,
                func.count(ChatMessage.id).label("total_messages"),
                func.sum(func.cast(ChatMessage.sentiment_label == "NEGATIVE", Integer)).label("negative_count")
            )
            if conditions:
                query = query.where(and_(*conditions))
            query = query.group_by(ChatMessage.username).having(
                func.count(ChatMessage.id) >= 3  # Minimum 3 messages
            ).order_by(
                (func.sum(func.cast(ChatMessage.sentiment_label == "NEGATIVE", Integer)) * 100.0 / func.count(ChatMessage.id)).desc()
            ).limit(limit)
            
        elif category == "toxic":
            # Highest toxicity rate
            query = select(
                ChatMessage.username,
                func.count(ChatMessage.id).label("total_messages"),
                func.sum(func.cast(ChatMessage.is_toxic, Integer)).label("toxic_count")
            )
            if conditions:
                query = query.where(and_(*conditions))
            query = query.group_by(ChatMessage.username).having(
                func.count(ChatMessage.id) >= 3  # Minimum 3 messages
            ).order_by(
                (func.sum(func.cast(ChatMessage.is_toxic, Integer)) * 100.0 / func.count(ChatMessage.id)).desc()
            ).limit(limit)
        
        result = await session.execute(query)
        rows = result.all()
        
        # Format response based on category
        users = []
        for row in rows:
            if category == "active":
                users.append({
                    "username": row[0],
                    "message_count": row[1],
                    "avg_sentiment": round(float(row[2] or 0), 3)
                })
            elif category == "positive":
                total = row[1]
                positive = row[2] or 0
                users.append({
                    "username": row[0],
                    "message_count": total,
                    "positive_count": positive,
                    "positive_rate": round((positive / total) * 100, 1) if total > 0 else 0
                })
            elif category == "negative":
                total = row[1]
                negative = row[2] or 0
                users.append({
                    "username": row[0],
                    "message_count": total,
                    "negative_count": negative,
                    "negative_rate": round((negative / total) * 100, 1) if total > 0 else 0
                })
            elif category == "toxic":
                total = row[1]
                toxic = row[2] or 0
                users.append({
                    "username": row[0],
                    "message_count": total,
                    "toxic_count": toxic,
                    "toxicity_rate": round((toxic / total) * 100, 1) if total > 0 else 0
                })
        
        return {"category": category, "users": users, "count": len(users)}


@router.get("/users/{username}/profile")
async def get_user_profile(
    username: str,
    channel: Optional[str] = None
):
    """Get detailed user profile with statistics"""
    async with get_session() as session:
        conditions = [ChatMessage.username == username]
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        
        # Get all messages for this user
        query = select(ChatMessage).where(and_(*conditions)).order_by(ChatMessage.timestamp.desc())
        result = await session.execute(query)
        messages = result.scalars().all()
        
        if not messages:
            raise HTTPException(status_code=404, detail=f"User '{username}' not found")
        
        # Calculate statistics
        total_messages = len(messages)
        sentiment_counts = {"POSITIVE": 0, "NEGATIVE": 0, "NEUTRAL": 0}
        toxic_count = 0
        total_sentiment_score = 0
        total_message_length = 0
        channels_set = set()
        
        for msg in messages:
            sentiment_counts[msg.sentiment_label] = sentiment_counts.get(msg.sentiment_label, 0) + 1
            if msg.is_toxic:
                toxic_count += 1
            total_sentiment_score += msg.sentiment_score
            total_message_length += len(msg.message_text)
            channels_set.add(msg.channel)
        
        first_message = messages[-1]  # Oldest (list is desc ordered)
        last_message = messages[0]    # Newest
        
        return {
            "username": username,
            "total_messages": total_messages,
            "channels": list(channels_set),
            "sentiment_distribution": sentiment_counts,
            "sentiment_percentages": {
                "POSITIVE": round((sentiment_counts["POSITIVE"] / total_messages) * 100, 1),
                "NEGATIVE": round((sentiment_counts["NEGATIVE"] / total_messages) * 100, 1),
                "NEUTRAL": round((sentiment_counts["NEUTRAL"] / total_messages) * 100, 1)
            },
            "toxicity": {
                "toxic_count": toxic_count,
                "toxicity_rate": round((toxic_count / total_messages) * 100, 1)
            },
            "average_sentiment_score": round(total_sentiment_score / total_messages, 3),
            "average_message_length": round(total_message_length / total_messages, 1),
            "first_seen": first_message.timestamp.isoformat() + "Z",
            "last_seen": last_message.timestamp.isoformat() + "Z",
        }


@router.get("/users/{username}/messages")
async def get_user_messages(
    username: str,
    channel: Optional[str] = None,
    sentiment: Optional[str] = None,
    is_toxic: Optional[bool] = None,
    limit: int = Query(50, ge=1, le=500),
    skip: int = Query(0, ge=0)
):
    """Get messages from a specific user"""
    async with get_session() as session:
        conditions = [ChatMessage.username == username]
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        if sentiment:
            conditions.append(ChatMessage.sentiment_label == sentiment.upper())
        if is_toxic is not None:
            conditions.append(ChatMessage.is_toxic == is_toxic)
        
        query = select(ChatMessage).where(and_(*conditions)).order_by(
            ChatMessage.timestamp.desc()
        ).offset(skip).limit(limit)
        
        result = await session.execute(query)
        messages = result.scalars().all()
        
        # Get total count
        count_query = select(func.count(ChatMessage.id)).where(and_(*conditions))
        count_result = await session.execute(count_query)
        total = count_result.scalar() or 0
        
        return {
            "username": username,
            "messages": [
                {
                    "id": msg.id,
                    "timestamp": msg.timestamp.isoformat() + "Z",
                    "channel": msg.channel,
                    "message_text": msg.message_text,
                    "sentiment_label": msg.sentiment_label,
                    "sentiment_score": msg.sentiment_score,
                    "is_toxic": msg.is_toxic,
                    "toxicity_scores": msg.toxicity_scores
                }
                for msg in messages
            ],
            "total": total,
            "limit": limit,
            "skip": skip
        }


@router.get("/users/{username}/trends")
async def get_user_sentiment_trends(
    username: str,
    channel: Optional[str] = None,
    interval_minutes: int = Query(30, ge=5, le=1440)
):
    """Get user sentiment trends over time"""
    async with get_session() as session:
        conditions = [ChatMessage.username == username]
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        
        query = select(ChatMessage).where(and_(*conditions)).order_by(ChatMessage.timestamp)
        result = await session.execute(query)
        messages = result.scalars().all()
        
        if not messages:
            return {"username": username, "trends": [], "count": 0}
        
        # Group by time intervals
        trends = {}
        for msg in messages:
            rounded_time = msg.timestamp.replace(
                minute=(msg.timestamp.minute // interval_minutes) * interval_minutes,
                second=0,
                microsecond=0
            )
            
            if rounded_time not in trends:
                trends[rounded_time] = {
                    "positive": 0, "negative": 0, "neutral": 0,
                    "toxic": 0, "total": 0
                }
            
            trends[rounded_time]["total"] += 1
            trends[rounded_time][msg.sentiment_label.lower()] += 1
            if msg.is_toxic:
                trends[rounded_time]["toxic"] += 1
        
        trend_list = [
            {
                "timestamp": ts.isoformat() + "Z",
                **data,
                "sentiment_score": round(
                    (data["positive"] - data["negative"]) / data["total"] if data["total"] > 0 else 0, 
                    2
                )
            }
            for ts, data in sorted(trends.items())
        ]
        
        return {"username": username, "trends": trend_list, "count": len(messages)}


@router.get("/users/compare")
async def compare_users(
    user1: str = Query(..., description="First username"),
    user2: str = Query(..., description="Second username"),
    channel: Optional[str] = None
):
    """Compare two users side by side"""
    async with get_session() as session:
        async def get_user_stats(username: str):
            conditions = [ChatMessage.username == username]
            if channel:
                conditions.append(ChatMessage.channel == channel)
            
            query = select(ChatMessage).where(and_(*conditions))
            result = await session.execute(query)
            messages = result.scalars().all()
            
            if not messages:
                return None
            
            total = len(messages)
            sentiment_counts = {"POSITIVE": 0, "NEGATIVE": 0, "NEUTRAL": 0}
            toxic_count = 0
            total_length = 0
            
            for msg in messages:
                sentiment_counts[msg.sentiment_label] += 1
                if msg.is_toxic:
                    toxic_count += 1
                total_length += len(msg.message_text)
            
            return {
                "username": username,
                "total_messages": total,
                "sentiment_distribution": sentiment_counts,
                "positive_rate": round((sentiment_counts["POSITIVE"] / total) * 100, 1),
                "negative_rate": round((sentiment_counts["NEGATIVE"] / total) * 100, 1),
                "neutral_rate": round((sentiment_counts["NEUTRAL"] / total) * 100, 1),
                "toxic_count": toxic_count,
                "toxicity_rate": round((toxic_count / total) * 100, 1),
                "avg_message_length": round(total_length / total, 1)
            }
        
        stats1 = await get_user_stats(user1)
        stats2 = await get_user_stats(user2)
        
        if not stats1:
            raise HTTPException(status_code=404, detail=f"User '{user1}' not found")
        if not stats2:
            raise HTTPException(status_code=404, detail=f"User '{user2}' not found")
        
        return {
            "user1": stats1,
            "user2": stats2,
            "comparison": {
                "more_active": user1 if stats1["total_messages"] > stats2["total_messages"] else user2,
                "more_positive": user1 if stats1["positive_rate"] > stats2["positive_rate"] else user2,
                "more_toxic": user1 if stats1["toxicity_rate"] > stats2["toxicity_rate"] else user2,
                "longer_messages": user1 if stats1["avg_message_length"] > stats2["avg_message_length"] else user2
            }
        }


@router.get("/users/repeat-offenders")
async def get_repeat_offenders(
    channel: Optional[str] = None,
    min_messages: int = Query(3, ge=1),
    min_toxicity_rate: float = Query(30.0, ge=0, le=100),
    limit: int = Query(20, ge=1, le=100)
):
    """Get users with high toxicity rates (repeat offenders)"""
    async with get_session() as session:
        conditions = []
        
        if channel:
            conditions.append(ChatMessage.channel == channel)
        
        # Get users with their toxicity stats
        query = select(
            ChatMessage.username,
            func.count(ChatMessage.id).label("total_messages"),
            func.sum(func.cast(ChatMessage.is_toxic, Integer)).label("toxic_count")
        )
        
        if conditions:
            query = query.where(and_(*conditions))
        
        query = query.group_by(ChatMessage.username).having(
            and_(
                func.count(ChatMessage.id) >= min_messages,
                (func.sum(func.cast(ChatMessage.is_toxic, Integer)) * 100.0 / func.count(ChatMessage.id)) >= min_toxicity_rate
            )
        ).order_by(
            (func.sum(func.cast(ChatMessage.is_toxic, Integer)) * 100.0 / func.count(ChatMessage.id)).desc()
        ).limit(limit)
        
        result = await session.execute(query)
        rows = result.all()
        
        offenders = []
        for row in rows:
            username, total, toxic = row
            toxic = toxic or 0
            
            # Get toxic message samples
            sample_query = select(ChatMessage).where(
                and_(
                    ChatMessage.username == username,
                    ChatMessage.is_toxic == True
                )
            ).order_by(ChatMessage.timestamp.desc()).limit(3)
            
            if channel:
                sample_query = sample_query.where(ChatMessage.channel == channel)
            
            sample_result = await session.execute(sample_query)
            samples = sample_result.scalars().all()
            
            offenders.append({
                "username": username,
                "total_messages": total,
                "toxic_count": toxic,
                "toxicity_rate": round((toxic / total) * 100, 1),
                "recent_toxic_messages": [
                    {
                        "message_text": s.message_text,
                        "timestamp": s.timestamp.isoformat() + "Z",
                        "toxicity_scores": s.toxicity_scores
                    }
                    for s in samples
                ]
            })
        
        return {
            "offenders": offenders,
            "count": len(offenders),
            "filters": {
                "min_messages": min_messages,
                "min_toxicity_rate": min_toxicity_rate
            }
        }
