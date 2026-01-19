import React, { useEffect, useState, useRef } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { getTrends, getStatistics } from '../services/api';
import { formatLocalTime } from '../utils/constants';
import './Charts.css';

const Charts = ({ filters, isTwitchConnected, showOnlyDistribution = false }) => {
  const [trendData, setTrendData] = useState([]);
  const [distributionData, setDistributionData] = useState(null);
  const [loading, setLoading] = useState(true);
  const isInitialLoadRef = useRef(true);

  useEffect(() => {
    const fetchData = async () => {
      // Only show loading on initial load
      if (isInitialLoadRef.current) {
        setLoading(true);
      }
      try {
        const params = {};
        
        // Apply all filters - only include non-empty values
        if (filters?.channel && filters.channel !== 'all' && filters.channel !== '') {
          params.channel = filters.channel;
        }
        if (filters?.sentiment && filters.sentiment !== '') {
          params.sentiment = filters.sentiment;
        }
        if (filters?.is_toxic !== undefined && filters.is_toxic !== '') {
          params.is_toxic = filters.is_toxic === 'true' || filters.is_toxic === true;
        }
        if (filters?.start_time && filters.start_time !== '') {
          params.start_time = new Date(filters.start_time).toISOString();
        }
        if (filters?.end_time && filters.end_time !== '') {
          params.end_time = new Date(filters.end_time).toISOString();
        }

        if (showOnlyDistribution) {
          // For "All Channels" view, only fetch statistics for distribution
          const stats = await getStatistics(params);
          setDistributionData(stats.sentiment_distribution);
        } else {
          // For single channel view, fetch trends
          const data = await getTrends({ ...params, interval_minutes: 5 });
          setTrendData(data);
        }
        
        isInitialLoadRef.current = false;
      } catch (error) {
        console.error('Error fetching chart data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    
    // Refresh interval - faster when connected to Twitch
    const refreshInterval = isTwitchConnected ? 5000 : 30000;
    const interval = setInterval(fetchData, refreshInterval);

    return () => clearInterval(interval);
  }, [filters, isTwitchConnected, showOnlyDistribution]);

  // Don't show loading after initial load - keep showing previous data
  if (loading && isInitialLoadRef.current) {
    return <div className="charts-container">Loading charts...</div>;
  }

  // Custom tooltip component for better readability
  const CustomTooltip = ({ active, payload, label, type }) => {
    if (active && payload && payload.length) {
      return (
        <div className="custom-tooltip">
          <p className="tooltip-label">{label}</p>
          {payload.map((entry, index) => (
            <p key={index} className="tooltip-item" style={{ color: entry.color }}>
              {entry.name}: <strong>{entry.value} messages</strong>
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  // For distribution-only view
  if (showOnlyDistribution) {
    if (!distributionData) {
      return (
        <div className="charts-container distribution-only">
          <div className="no-chart-data">No distribution data available.</div>
        </div>
      );
    }

    const total = (distributionData.POSITIVE || 0) + (distributionData.NEGATIVE || 0) + (distributionData.NEUTRAL || 0);
    const barChartData = [
      { name: 'Positive', value: distributionData.POSITIVE || 0, color: '#00d4aa' },
      { name: 'Negative', value: distributionData.NEGATIVE || 0, color: '#ff0000' },
      { name: 'Neutral', value: distributionData.NEUTRAL || 0, color: '#efeff1' },
    ];

    return (
      <div className="charts-container distribution-only">
        <div className="chart-card distribution-chart">
          <h3 className="chart-title">Sentiment Distribution (All Channels)</h3>
          <p className="chart-subtitle">Total messages by sentiment category ({total.toLocaleString()} total)</p>
          <ResponsiveContainer width="100%" height={350}>
            <BarChart data={barChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2d2d35" />
              <XAxis dataKey="name" stroke="#adadb8" />
              <YAxis 
                stroke="#adadb8" 
                label={{ value: 'Message Count', angle: -90, position: 'insideLeft', fill: '#adadb8', fontSize: 12 }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="value" fill="#8884d8">
                {barChartData.map((entry, index) => (
                  <Cell key={index} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }
  
  // If no data yet for full view, show placeholder
  if (!loading && trendData.length === 0) {
    return (
      <div className="charts-container">
        <div className="no-chart-data">
          No data available for the selected filters.
          {isTwitchConnected && ' Waiting for messages...'}
        </div>
      </div>
    );
  }

  // Format data for charts
  const formattedData = trendData.map(point => ({
    time: formatLocalTime(point.timestamp),
    positive: point.positive,
    negative: point.negative,
    neutral: point.neutral,
    toxic: point.toxic,
    non_toxic: point.non_toxic,
  }));

  // Calculate sentiment distribution for bar chart
  const sentimentDistribution = trendData.reduce((acc, point) => {
    acc.positive += point.positive;
    acc.negative += point.negative;
    acc.neutral += point.neutral;
    return acc;
  }, { positive: 0, negative: 0, neutral: 0 });

  const totalMessages = sentimentDistribution.positive + sentimentDistribution.negative + sentimentDistribution.neutral;

  const barChartData = [
    { name: 'Positive', value: sentimentDistribution.positive, color: '#00d4aa' },
    { name: 'Negative', value: sentimentDistribution.negative, color: '#ff0000' },
    { name: 'Neutral', value: sentimentDistribution.neutral, color: '#efeff1' },
  ];

  return (
    <div className="charts-container">
      <div className="chart-card">
        <h3 className="chart-title">Sentiment Over Time</h3>
        <p className="chart-subtitle">Number of messages per sentiment category (5-minute intervals)</p>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={formattedData}>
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
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Line type="monotone" dataKey="positive" stroke="#00d4aa" strokeWidth={2} name="Positive" dot={{ r: 3 }} />
            <Line type="monotone" dataKey="negative" stroke="#ff0000" strokeWidth={2} name="Negative" dot={{ r: 3 }} />
            <Line type="monotone" dataKey="neutral" stroke="#efeff1" strokeWidth={2} name="Neutral" dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-card">
        <h3 className="chart-title">Toxicity Over Time</h3>
        <p className="chart-subtitle">Number of toxic vs non-toxic messages (5-minute intervals)</p>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={formattedData}>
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
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Line type="monotone" dataKey="toxic" stroke="#ff0000" strokeWidth={2} name="Toxic" dot={{ r: 3 }} />
            <Line type="monotone" dataKey="non_toxic" stroke="#00d4aa" strokeWidth={2} name="Non-Toxic" dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-card">
        <h3 className="chart-title">Sentiment Distribution</h3>
        <p className="chart-subtitle">Total messages by sentiment category ({totalMessages.toLocaleString()} total)</p>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={barChartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2d2d35" />
            <XAxis dataKey="name" stroke="#adadb8" />
            <YAxis 
              stroke="#adadb8"
              label={{ value: 'Message Count', angle: -90, position: 'insideLeft', fill: '#adadb8', fontSize: 12 }}
              allowDecimals={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="value" fill="#8884d8">
              {barChartData.map((entry, index) => (
                <Cell key={index} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default Charts;
