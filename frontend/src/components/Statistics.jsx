import React from 'react';
import './Statistics.css';

const Statistics = ({ statistics }) => {
  if (!statistics) {
    return (
      <div className="statistics-container">
        <div className="stat-card">Loading statistics...</div>
      </div>
    );
  }

  const { total_messages, sentiment_distribution, toxicity_rate, average_sentiment_score } = statistics;

  const sentimentTotal = sentiment_distribution.POSITIVE + sentiment_distribution.NEGATIVE + sentiment_distribution.NEUTRAL;
  const positivePercent = sentimentTotal > 0 ? ((sentiment_distribution.POSITIVE / sentimentTotal) * 100).toFixed(1) : 0;
  const negativePercent = sentimentTotal > 0 ? ((sentiment_distribution.NEGATIVE / sentimentTotal) * 100).toFixed(1) : 0;
  const neutralPercent = sentimentTotal > 0 ? ((sentiment_distribution.NEUTRAL / sentimentTotal) * 100).toFixed(1) : 0;

  return (
    <div className="statistics-container">
      <div className="stat-card">
        <div className="stat-label">Total Messages</div>
        <div className="stat-value">{total_messages.toLocaleString()}</div>
      </div>
      
      <div className="stat-card">
        <div className="stat-label">Positive Sentiment</div>
        <div className="stat-value" style={{ color: '#00d4aa' }}>
          {positivePercent}%
        </div>
        <div className="stat-subvalue">{sentiment_distribution.POSITIVE} messages</div>
      </div>
      
      <div className="stat-card">
        <div className="stat-label">Negative Sentiment</div>
        <div className="stat-value" style={{ color: '#ff0000' }}>
          {negativePercent}%
        </div>
        <div className="stat-subvalue">{sentiment_distribution.NEGATIVE} messages</div>
      </div>
      
      <div className="stat-card">
        <div className="stat-label">Neutral Sentiment</div>
        <div className="stat-value" style={{ color: '#efeff1' }}>
          {neutralPercent}%
        </div>
        <div className="stat-subvalue">{sentiment_distribution.NEUTRAL} messages</div>
      </div>
      
      <div className="stat-card">
        <div className="stat-label">Toxicity Rate</div>
        <div className="stat-value" style={{ color: toxicity_rate > 10 ? '#ff0000' : '#00d4aa' }}>
          {toxicity_rate.toFixed(2)}%
        </div>
      </div>
      
      <div className="stat-card">
        <div className="stat-label">Avg Sentiment Score</div>
        <div className="stat-value">
          {average_sentiment_score.toFixed(3)}
        </div>
      </div>
    </div>
  );
};

export default Statistics;
