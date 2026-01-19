"""
Latency Tracking Module for Twitch Chat Mining

Measures end-to-end processing latency from IRC message receipt
to completion of sentiment/toxicity predictions.
"""

import time
import logging
import json
import statistics
from collections import deque
from dataclasses import dataclass, field, asdict
from typing import Dict, List, Optional
from datetime import datetime
from pathlib import Path
import threading

logger = logging.getLogger(__name__)


@dataclass
class MessageLatency:
    """Stores latency breakdown for a single message"""
    message_id: Optional[int] = None
    timestamp: str = ""
    
    # Stage timestamps (in seconds since epoch)
    received_at: float = 0.0
    preprocessing_start: float = 0.0
    preprocessing_end: float = 0.0
    sentiment_start: float = 0.0
    sentiment_end: float = 0.0
    toxicity_start: float = 0.0
    toxicity_end: float = 0.0
    db_start: float = 0.0
    db_end: float = 0.0
    broadcast_end: float = 0.0
    
    # Computed latencies (in milliseconds)
    preprocessing_ms: float = 0.0
    sentiment_ms: float = 0.0
    toxicity_ms: float = 0.0
    db_ms: float = 0.0
    broadcast_ms: float = 0.0
    total_ms: float = 0.0
    
    def compute_latencies(self):
        """Compute latencies from timestamps"""
        if self.preprocessing_end and self.preprocessing_start:
            self.preprocessing_ms = (self.preprocessing_end - self.preprocessing_start) * 1000
        if self.sentiment_end and self.sentiment_start:
            self.sentiment_ms = (self.sentiment_end - self.sentiment_start) * 1000
        if self.toxicity_end and self.toxicity_start:
            self.toxicity_ms = (self.toxicity_end - self.toxicity_start) * 1000
        if self.db_end and self.db_start:
            self.db_ms = (self.db_end - self.db_start) * 1000
        if self.broadcast_end and self.received_at:
            self.total_ms = (self.broadcast_end - self.received_at) * 1000
        if self.broadcast_end and self.db_end:
            self.broadcast_ms = (self.broadcast_end - self.db_end) * 1000


class LatencyTracker:
    """
    Tracks and analyzes message processing latency.
    
    Uses a circular buffer to store recent latency measurements
    and computes statistics without blocking the main processing loop.
    """
    
    def __init__(self, max_samples: int = 10000, log_to_file: bool = True):
        self.max_samples = max_samples
        self.latencies: deque = deque(maxlen=max_samples)
        self.log_to_file = log_to_file
        self._lock = threading.Lock()
        
        # Throughput tracking
        self._message_times: deque = deque(maxlen=1000)  # Track last 1000 message timestamps
        self._session_start: Optional[float] = None
        self._total_messages: int = 0
        
        # Log file setup
        self.log_dir = Path(__file__).parent.parent / "logs"
        self.log_dir.mkdir(exist_ok=True)
        self.log_file = self.log_dir / f"latency_{datetime.now().strftime('%Y%m%d_%H%M%S')}.jsonl"
        
        logger.info(f"LatencyTracker initialized. Log file: {self.log_file}")
    
    def start_session(self):
        """Mark the start of a monitoring session"""
        self._session_start = time.time()
        self._total_messages = 0
        self.latencies.clear()
        self._message_times.clear()
        logger.info("Latency tracking session started")
    
    def create_measurement(self) -> MessageLatency:
        """Create a new latency measurement object with received timestamp"""
        measurement = MessageLatency(
            received_at=time.time(),
            timestamp=datetime.utcnow().isoformat()
        )
        return measurement
    
    def record_measurement(self, measurement: MessageLatency):
        """Record a completed measurement"""
        measurement.compute_latencies()
        
        with self._lock:
            self.latencies.append(measurement)
            self._message_times.append(time.time())
            self._total_messages += 1
        
        # Log to file asynchronously (non-blocking)
        if self.log_to_file:
            self._log_to_file(measurement)
    
    def _log_to_file(self, measurement: MessageLatency):
        """Append measurement to log file"""
        try:
            with open(self.log_file, 'a') as f:
                f.write(json.dumps(asdict(measurement)) + '\n')
        except Exception as e:
            logger.error(f"Error writing latency log: {e}")
    
    def get_statistics(self) -> Dict:
        """Compute descriptive statistics from recorded latencies"""
        with self._lock:
            if not self.latencies:
                return self._empty_stats()
            
            latencies_list = list(self.latencies)
        
        # Extract total latencies
        total_latencies = [m.total_ms for m in latencies_list if m.total_ms > 0]
        preprocessing_latencies = [m.preprocessing_ms for m in latencies_list if m.preprocessing_ms > 0]
        sentiment_latencies = [m.sentiment_ms for m in latencies_list if m.sentiment_ms > 0]
        toxicity_latencies = [m.toxicity_ms for m in latencies_list if m.toxicity_ms > 0]
        db_latencies = [m.db_ms for m in latencies_list if m.db_ms > 0]
        
        return {
            "sample_count": len(latencies_list),
            "total_messages_processed": self._total_messages,
            "total": self._compute_stats(total_latencies),
            "preprocessing": self._compute_stats(preprocessing_latencies),
            "sentiment_inference": self._compute_stats(sentiment_latencies),
            "toxicity_inference": self._compute_stats(toxicity_latencies),
            "database": self._compute_stats(db_latencies),
            "throughput": self._compute_throughput(),
            "session_duration_seconds": self._get_session_duration(),
        }
    
    def _compute_stats(self, values: List[float]) -> Dict:
        """Compute statistics for a list of values"""
        if not values:
            return {
                "mean": 0.0,
                "median": 0.0,
                "std_dev": 0.0,
                "min": 0.0,
                "max": 0.0,
                "p95": 0.0,
                "p99": 0.0,
            }
        
        sorted_values = sorted(values)
        n = len(sorted_values)
        
        return {
            "mean": round(statistics.mean(values), 2),
            "median": round(statistics.median(values), 2),
            "std_dev": round(statistics.stdev(values), 2) if n > 1 else 0.0,
            "min": round(min(values), 2),
            "max": round(max(values), 2),
            "p95": round(sorted_values[int(n * 0.95)] if n > 0 else 0, 2),
            "p99": round(sorted_values[int(n * 0.99)] if n > 0 else 0, 2),
        }
    
    def _compute_throughput(self) -> Dict:
        """Compute throughput metrics"""
        with self._lock:
            if not self._message_times:
                return {"current_mps": 0.0, "average_mps": 0.0, "peak_mps": 0.0}
            
            message_times = list(self._message_times)
        
        # Current throughput (last 10 seconds)
        now = time.time()
        recent_count = sum(1 for t in message_times if now - t <= 10)
        current_mps = recent_count / 10 if recent_count > 0 else 0
        
        # Average throughput over session
        session_duration = self._get_session_duration()
        average_mps = self._total_messages / session_duration if session_duration > 0 else 0
        
        # Peak throughput (sliding window of 1 second)
        peak_mps = 0
        if len(message_times) > 1:
            for i in range(len(message_times)):
                count = sum(1 for t in message_times[i:] if t - message_times[i] <= 1)
                peak_mps = max(peak_mps, count)
        
        return {
            "current_mps": round(current_mps, 2),
            "average_mps": round(average_mps, 2),
            "peak_mps": peak_mps,
        }
    
    def _get_session_duration(self) -> float:
        """Get session duration in seconds"""
        if self._session_start is None:
            return 0.0
        return time.time() - self._session_start
    
    def _empty_stats(self) -> Dict:
        """Return empty statistics structure"""
        empty_stage = {
            "mean": 0.0, "median": 0.0, "std_dev": 0.0,
            "min": 0.0, "max": 0.0, "p95": 0.0, "p99": 0.0
        }
        return {
            "sample_count": 0,
            "total_messages_processed": 0,
            "total": empty_stage.copy(),
            "preprocessing": empty_stage.copy(),
            "sentiment_inference": empty_stage.copy(),
            "toxicity_inference": empty_stage.copy(),
            "database": empty_stage.copy(),
            "throughput": {"current_mps": 0.0, "average_mps": 0.0, "peak_mps": 0.0},
            "session_duration_seconds": 0.0,
        }
    
    def get_latency_history(self, limit: int = 500) -> List[Dict]:
        """Get recent latency measurements for plotting"""
        with self._lock:
            recent = list(self.latencies)[-limit:]
        
        return [
            {
                "timestamp": m.timestamp,
                "total_ms": round(m.total_ms, 2),
                "preprocessing_ms": round(m.preprocessing_ms, 2),
                "sentiment_ms": round(m.sentiment_ms, 2),
                "toxicity_ms": round(m.toxicity_ms, 2),
                "db_ms": round(m.db_ms, 2),
            }
            for m in recent
        ]
    
    def get_distribution(self, bins: int = 20) -> Dict:
        """Get latency distribution for histogram"""
        with self._lock:
            if not self.latencies:
                return {"bins": [], "counts": [], "total_count": 0}
            
            total_latencies = [m.total_ms for m in self.latencies if m.total_ms > 0]
        
        if not total_latencies:
            return {"bins": [], "counts": [], "total_count": 0}
        
        min_lat = min(total_latencies)
        max_lat = max(total_latencies)
        
        if max_lat == min_lat:
            return {
                "bins": [min_lat],
                "counts": [len(total_latencies)],
                "total_count": len(total_latencies)
            }
        
        bin_width = (max_lat - min_lat) / bins
        bin_edges = [min_lat + i * bin_width for i in range(bins + 1)]
        counts = [0] * bins
        
        for lat in total_latencies:
            bin_idx = min(int((lat - min_lat) / bin_width), bins - 1)
            counts[bin_idx] += 1
        
        # Use bin centers for display
        bin_centers = [(bin_edges[i] + bin_edges[i+1]) / 2 for i in range(bins)]
        
        return {
            "bins": [round(b, 2) for b in bin_centers],
            "counts": counts,
            "total_count": len(total_latencies),
            "bin_width": round(bin_width, 2),
        }
    
    def export_to_csv(self, filepath: Optional[str] = None) -> str:
        """Export latency data to CSV file"""
        if filepath is None:
            filepath = self.log_dir / f"latency_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
        
        with self._lock:
            latencies_list = list(self.latencies)
        
        import csv
        with open(filepath, 'w', newline='') as f:
            writer = csv.writer(f)
            writer.writerow([
                'timestamp', 'message_id', 'total_ms', 'preprocessing_ms',
                'sentiment_ms', 'toxicity_ms', 'db_ms', 'broadcast_ms'
            ])
            for m in latencies_list:
                writer.writerow([
                    m.timestamp, m.message_id, m.total_ms, m.preprocessing_ms,
                    m.sentiment_ms, m.toxicity_ms, m.db_ms, m.broadcast_ms
                ])
        
        return str(filepath)


# Global instance
latency_tracker = LatencyTracker()
