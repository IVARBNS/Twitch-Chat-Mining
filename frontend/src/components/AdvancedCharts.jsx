import React, { useEffect, useState, useRef } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import {
  getMessageVolume,
  getToxicityCategories,
  getCurrentSentiment
} from '../services/api';
import { formatLocalTime } from '../utils/constants';
import './AdvancedCharts.css';

// Sentiment Gauge Component
const SentimentGauge = ({ data }) => {
  if (!data) return null;
  
  const { score, label, message_count, distribution } = data;
  const percentage = Math.round(score * 100);
  
  const getColor = () => {
    if (score > 0.6) return '#00d4aa';
    if (score < 0.4) return '#ff4444';
    return '#ffd93d';
  };

  const color = getColor();
  
  // SVG arc gauge
  const radius = 80;
  const strokeWidth = 12;
  const centerX = 100;
  const centerY = 90;
  
  // Arc from 180° to 0° (left to right, bottom half)
  const startAngle = 180;
  const endAngle = 0;
  const angleRange = startAngle - endAngle; // 180 degrees
  const currentAngle = startAngle - (score * angleRange);
  
  // Convert angle to radians and calculate arc endpoint
  const polarToCartesian = (cx, cy, r, angleDeg) => {
    const angleRad = (angleDeg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(angleRad),
      y: cy - r * Math.sin(angleRad)
    };
  };
  
  const startPoint = polarToCartesian(centerX, centerY, radius, startAngle);
  const endPoint = polarToCartesian(centerX, centerY, radius, currentAngle);
  
  const largeArcFlag = score > 0.5 ? 1 : 0;
  
  const backgroundArc = `M ${polarToCartesian(centerX, centerY, radius, startAngle).x} ${polarToCartesian(centerX, centerY, radius, startAngle).y} A ${radius} ${radius} 0 1 1 ${polarToCartesian(centerX, centerY, radius, endAngle).x} ${polarToCartesian(centerX, centerY, radius, endAngle).y}`;
  
  const fillArc = score > 0 
    ? `M ${startPoint.x} ${startPoint.y} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${endPoint.x} ${endPoint.y}`
    : '';

  return (
    <div className="gauge-container">
      <svg viewBox="0 0 200 120" className="gauge-svg">
        {/* Background arc */}
        <path
          d={backgroundArc}
          fill="none"
          stroke="#2d2d35"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        {/* Filled arc */}
        {fillArc && (
          <path
            d={fillArc}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        )}
        {/* Center text */}
        <text x={centerX} y={centerY - 10} textAnchor="middle" className="gauge-value-text">
          {percentage}%
        </text>
        <text x={centerX} y={centerY + 15} textAnchor="middle" className="gauge-label-text">
          {label}
        </text>
      </svg>
      <div className="gauge-labels">
        <span className="gauge-min">Negative</span>
        <span className="gauge-max">Positive</span>
      </div>
      <div className="gauge-stats">
        <span>Based on {message_count} recent messages</span>
        <div className="gauge-distribution">
          <span className="positive">+{distribution?.POSITIVE || 0}</span>
          <span className="neutral">○{distribution?.NEUTRAL || 0}</span>
          <span className="negative">-{distribution?.NEGATIVE || 0}</span>
        </div>
      </div>
    </div>
  );
};

// Exclude 'toxicity' (general) since it's redundant - almost all toxic messages have it
const TOXICITY_CATEGORIES = [
  { key: 'insult', label: 'Insult', color: '#ff6b6b' },
  { key: 'obscene', label: 'Obscene', color: '#ff8888' },
  { key: 'identity_attack', label: 'Identity Attack', color: '#dd3333' },
  { key: 'threat', label: 'Threat', color: '#990000' },
  { key: 'severe_toxicity', label: 'Severe', color: '#cc0000' },
];

const AdvancedCharts = ({ filters, isTwitchConnected }) => {
  const [messageVolume, setMessageVolume] = useState([]);
  const [toxicityCategories, setToxicityCategories] = useState(null);
  const [currentSentiment, setCurrentSentiment] = useState(null);
  const [loading, setLoading] = useState(true);
  const isInitialLoad = useRef(true);

  useEffect(() => {
    const fetchData = async () => {
      if (isInitialLoad.current) {
        setLoading(true);
      }

      try {
        const params = {};
        if (filters?.channel && filters.channel !== 'all') {
          params.channel = filters.channel;
        }
        if (filters?.start_time) {
          params.start_time = new Date(filters.start_time).toISOString();
        }
        if (filters?.end_time) {
          params.end_time = new Date(filters.end_time).toISOString();
        }

        const [volumeRes, toxicityRes, sentimentRes] = await Promise.all([
          getMessageVolume({ ...params, interval_minutes: 5 }),
          getToxicityCategories(params),
          getCurrentSentiment({ channel: params.channel, window_minutes: 5 })
        ]);

        setMessageVolume(volumeRes.data || []);
        setToxicityCategories(toxicityRes);
        setCurrentSentiment(sentimentRes);
        
        isInitialLoad.current = false;
      } catch (error) {
        console.error('Error fetching advanced chart data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    // Refresh interval
    const refreshInterval = isTwitchConnected ? 5000 : 30000;
    const interval = setInterval(fetchData, refreshInterval);

    return () => clearInterval(interval);
  }, [filters, isTwitchConnected]);

  // Format volume data for chart
  const formattedVolume = messageVolume.map(item => ({
    time: formatLocalTime(item.timestamp),
    count: item.count
  }));

  // Format toxicity categories for bar chart (excluding general 'toxicity')
  const toxicityBarData = toxicityCategories?.categories
    ? TOXICITY_CATEGORIES
        .map(cat => ({
          name: cat.label,
          count: toxicityCategories.categories[cat.key] || 0,
          color: cat.color
        }))
        .filter(item => item.count > 0)
        .sort((a, b) => b.count - a.count)
    : [];

  if (loading && isInitialLoad.current) {
    return <div className="advanced-charts-loading">Loading advanced charts...</div>;
  }

  // Calculate total messages in volume data
  const totalVolumeMessages = formattedVolume.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="advanced-charts-container">
      <h2 className="advanced-charts-title">Advanced Analytics</h2>
      
      <div className="advanced-charts-grid">
        {/* Sentiment Gauge */}
        <div className="advanced-chart-card gauge-card">
          <h3>Current Sentiment</h3>
          <p className="chart-subtitle">Overall mood of recent chat (last 5 minutes)</p>
          <SentimentGauge data={currentSentiment} />
        </div>

        {/* Message Volume Over Time */}
        <div className="advanced-chart-card volume-card">
          <h3>Message Volume Over Time</h3>
          <p className="chart-subtitle">Total messages per 5-minute interval ({totalVolumeMessages.toLocaleString()} total)</p>
          {formattedVolume.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={formattedVolume}>
                <defs>
                  <linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9146ff" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#9146ff" stopOpacity={0.1}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#2d2d35" />
                <XAxis 
                  dataKey="time" 
                  stroke="#adadb8"
                  label={{ value: 'Time', position: 'insideBottom', offset: -5, fill: '#adadb8', fontSize: 11 }}
                />
                <YAxis 
                  stroke="#adadb8"
                  label={{ value: 'Messages', angle: -90, position: 'insideLeft', fill: '#adadb8', fontSize: 12 }}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181b',
                    border: '1px solid #2d2d35',
                    borderRadius: '6px',
                    color: '#efeff1'
                  }}
                  formatter={(value) => [`${value} messages`, 'Message Count']}
                  labelFormatter={(label) => `Time: ${label}`}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#9146ff"
                  fillOpacity={1}
                  fill="url(#volumeGradient)"
                  name="Messages"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="no-data">No volume data available</div>
          )}
        </div>

        {/* Toxicity Categories Breakdown */}
        <div className="advanced-chart-card toxicity-card">
          <h3>Toxicity Categories</h3>
          <p className="chart-subtitle">Messages flagged by toxicity type (categories can overlap)</p>
          {toxicityBarData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={toxicityBarData} layout="vertical" margin={{ left: 20, right: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2d2d35" horizontal={true} vertical={false} />
                  <XAxis 
                    type="number" 
                    stroke="#adadb8"
                    label={{ value: 'Message Count', position: 'insideBottom', offset: -5, fill: '#adadb8', fontSize: 11 }}
                    allowDecimals={false}
                  />
                  <YAxis 
                    type="category" 
                    dataKey="name" 
                    stroke="#adadb8" 
                    width={85}
                    tick={{ fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      border: '1px solid #2d2d35',
                      borderRadius: '6px',
                      color: '#efeff1'
                    }}
                    formatter={(value, name, props) => [`${value} messages flagged as "${props.payload.name}"`, '']}
                    labelFormatter={() => ''}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {toxicityBarData.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="toxicity-total">
                Total toxic messages: <strong>{toxicityCategories?.total_toxic_messages || 0}</strong>
              </div>
            </>
          ) : (
            <div className="no-data">No toxic messages detected 🎉</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdvancedCharts;
