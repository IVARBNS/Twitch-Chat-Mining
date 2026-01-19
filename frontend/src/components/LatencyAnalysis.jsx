import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
  AreaChart,
  Area,
} from "recharts";
import {
  getLatencyStats,
  getLatencyHistory,
  getLatencyDistribution,
  exportLatencyData,
} from "../services/api";
import "./LatencyAnalysis.css";

const LatencyAnalysis = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [history, setHistory] = useState([]);
  const [distribution, setDistribution] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [statsData, historyData, distData] = await Promise.all([
        getLatencyStats(),
        getLatencyHistory(500),
        getLatencyDistribution(25),
      ]);

      setStats(statsData);
      setHistory(historyData.history || []);
      setDistribution(distData);
      setError(null);
    } catch (err) {
      console.error("Error fetching latency data:", err);
      setError(
        "Failed to fetch latency data. Make sure the backend is running.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-refresh when enabled
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchData]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const result = await exportLatencyData();
      alert(`Latency data exported to: ${result.filepath}`);
    } catch (err) {
      alert("Failed to export latency data");
    } finally {
      setExporting(false);
    }
  };

  const formatNumber = (num, decimals = 2) => {
    if (num === undefined || num === null) return "0";
    return num.toFixed(decimals);
  };

  const formatDuration = (seconds) => {
    if (!seconds) return "0s";
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600)
      return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  };

  // Prepare stage breakdown data for bar chart
  const getStageBreakdown = () => {
    if (!stats) return [];
    return [
      {
        name: "Preprocessing",
        mean: stats.preprocessing?.mean || 0,
        color: "#00d4aa",
      },
      {
        name: "Sentiment",
        mean: stats.sentiment_inference?.mean || 0,
        color: "#9146ff",
      },
      {
        name: "Toxicity",
        mean: stats.toxicity_inference?.mean || 0,
        color: "#ff6b6b",
      },
      { name: "Database", mean: stats.database?.mean || 0, color: "#ffd93d" },
    ];
  };

  // Prepare latency over time data
  const getLatencyTimeline = () => {
    if (!history.length) return [];

    // Sample data to prevent too many points
    const step = Math.max(1, Math.floor(history.length / 100));
    return history
      .filter((_, i) => i % step === 0)
      .map((item, index) => ({
        index,
        total: item.total_ms,
        sentiment: item.sentiment_ms,
        toxicity: item.toxicity_ms,
        preprocessing: item.preprocessing_ms,
        db: item.db_ms,
      }));
  };

  // Prepare distribution data for histogram
  const getDistributionData = () => {
    if (!distribution || !distribution.bins?.length) return [];
    return distribution.bins.map((bin, i) => ({
      bin: `${Math.round(bin)}ms`,
      count: distribution.counts[i] || 0,
    }));
  };

  if (loading) {
    return (
      <div className="latency-container">
        <div className="latency-loading">Loading latency analysis...</div>
      </div>
    );
  }

  return (
    <div className="latency-container">
      <header className="latency-header">
        <div className="header-left">
          <button className="back-btn" onClick={() => navigate("/")}>
            ← Back to Dashboard
          </button>
          <h1>Latency Analysis</h1>
        </div>
        <div className="header-actions">
          <label className="auto-refresh-toggle">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            Auto-refresh
          </label>
          <button className="refresh-btn" onClick={fetchData}>
            Refresh
          </button>
          <button
            className="export-btn"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? "Exporting..." : "Export CSV"}
          </button>
        </div>
      </header>

      {error && <div className="latency-error">{error}</div>}

      {/* Session Overview */}
      <section className="session-overview">
        <h2 className="overview-title">📊 Session Overview</h2>
        <p className="overview-description">
          Key metrics from the current monitoring session
        </p>
        <div className="overview-cards">
          <div className="overview-card">
            <span className="overview-label">Total Messages</span>
            <span className="overview-value">
              {stats?.total_messages_processed?.toLocaleString() || 0}
            </span>
            <span className="overview-hint">Messages analyzed</span>
          </div>
          <div className="overview-card">
            <span className="overview-label">Session Duration</span>
            <span className="overview-value">
              {formatDuration(stats?.session_duration_seconds)}
            </span>
            <span className="overview-hint">Time since connection</span>
          </div>
          <div className="overview-card">
            <span className="overview-label">Current Speed</span>
            <span className="overview-value">
              {formatNumber(stats?.throughput?.current_mps)} msg/s
            </span>
            <span className="overview-hint">Messages per second (now)</span>
          </div>
          <div className="overview-card">
            <span className="overview-label">Average Speed</span>
            <span className="overview-value">
              {formatNumber(stats?.throughput?.average_mps)} msg/s
            </span>
            <span className="overview-hint">Typical throughput</span>
          </div>
          <div className="overview-card highlight">
            <span className="overview-label">Peak Speed</span>
            <span className="overview-value">
              {stats?.throughput?.peak_mps || 0} msg/s
            </span>
            <span className="overview-hint">Maximum capacity reached</span>
          </div>
        </div>
      </section>

      {/* Main Statistics Table */}
      <section className="stats-section">
        <h2>Latency Statistics</h2>
        <p className="section-description">
          How long each processing step takes (in milliseconds). Lower values =
          faster performance.
        </p>

        {/* Terminology Legend */}
        <div className="terminology-legend">
          <h4>📖 Understanding the Numbers</h4>
          <div className="term-grid">
            <div className="term-item">
              <span className="term-name">Mean (Average)</span>
              <span className="term-desc">
                The typical processing time. Add up all times and divide by
                count.
              </span>
            </div>
            <div className="term-item">
              <span className="term-name">Median</span>
              <span className="term-desc">
                The middle value. Half of messages are faster, half are slower.
                Less affected by outliers.
              </span>
            </div>
            <div className="term-item">
              <span className="term-name">Std Dev (Standard Deviation)</span>
              <span className="term-desc">
                How much times vary. Low = consistent performance. High =
                unpredictable.
              </span>
            </div>
            <div className="term-item">
              <span className="term-name">Min / Max</span>
              <span className="term-desc">
                The fastest and slowest message processing times recorded.
              </span>
            </div>
            <div className="term-item">
              <span className="term-name">P95 (95th Percentile)</span>
              <span className="term-desc">
                95% of messages are processed faster than this. Shows "almost
                worst case".
              </span>
            </div>
            <div className="term-item">
              <span className="term-name">P99 (99th Percentile)</span>
              <span className="term-desc">
                99% of messages are faster. Only 1 in 100 messages takes longer
                than this.
              </span>
            </div>
          </div>
        </div>

        <div className="stats-table-wrapper">
          <table className="stats-table">
            <thead>
              <tr>
                <th>Processing Stage</th>
                <th title="Average processing time">Mean (Avg)</th>
                <th title="Middle value - 50% faster, 50% slower">Median</th>
                <th title="How much times vary from the average">Std Dev</th>
                <th title="Fastest time recorded">Min</th>
                <th title="Slowest time recorded">Max</th>
                <th title="95% of messages are faster than this">P95</th>
                <th title="99% of messages are faster than this">P99</th>
              </tr>
            </thead>
            <tbody>
              <tr className="highlight-row">
                <td>
                  <strong>Total (End-to-End)</strong>
                </td>
                <td>
                  <strong>{formatNumber(stats?.total?.mean)} ms</strong>
                </td>
                <td>
                  <strong>{formatNumber(stats?.total?.median)} ms</strong>
                </td>
                <td>{formatNumber(stats?.total?.std_dev)} ms</td>
                <td>{formatNumber(stats?.total?.min)} ms</td>
                <td>{formatNumber(stats?.total?.max)} ms</td>
                <td className="p95">{formatNumber(stats?.total?.p95)} ms</td>
                <td className="p99">{formatNumber(stats?.total?.p99)} ms</td>
              </tr>
              <tr>
                <td>Preprocessing</td>
                <td>{formatNumber(stats?.preprocessing?.mean)} ms</td>
                <td>{formatNumber(stats?.preprocessing?.median)} ms</td>
                <td>{formatNumber(stats?.preprocessing?.std_dev)} ms</td>
                <td>{formatNumber(stats?.preprocessing?.min)} ms</td>
                <td>{formatNumber(stats?.preprocessing?.max)} ms</td>
                <td>{formatNumber(stats?.preprocessing?.p95)} ms</td>
                <td>{formatNumber(stats?.preprocessing?.p99)} ms</td>
              </tr>
              <tr>
                <td>Sentiment Analysis</td>
                <td>{formatNumber(stats?.sentiment_inference?.mean)} ms</td>
                <td>{formatNumber(stats?.sentiment_inference?.median)} ms</td>
                <td>{formatNumber(stats?.sentiment_inference?.std_dev)} ms</td>
                <td>{formatNumber(stats?.sentiment_inference?.min)} ms</td>
                <td>{formatNumber(stats?.sentiment_inference?.max)} ms</td>
                <td>{formatNumber(stats?.sentiment_inference?.p95)} ms</td>
                <td>{formatNumber(stats?.sentiment_inference?.p99)} ms</td>
              </tr>
              <tr>
                <td>Toxicity Detection</td>
                <td>{formatNumber(stats?.toxicity_inference?.mean)} ms</td>
                <td>{formatNumber(stats?.toxicity_inference?.median)} ms</td>
                <td>{formatNumber(stats?.toxicity_inference?.std_dev)} ms</td>
                <td>{formatNumber(stats?.toxicity_inference?.min)} ms</td>
                <td>{formatNumber(stats?.toxicity_inference?.max)} ms</td>
                <td>{formatNumber(stats?.toxicity_inference?.p95)} ms</td>
                <td>{formatNumber(stats?.toxicity_inference?.p99)} ms</td>
              </tr>
              <tr>
                <td>Database Save</td>
                <td>{formatNumber(stats?.database?.mean)} ms</td>
                <td>{formatNumber(stats?.database?.median)} ms</td>
                <td>{formatNumber(stats?.database?.std_dev)} ms</td>
                <td>{formatNumber(stats?.database?.min)} ms</td>
                <td>{formatNumber(stats?.database?.max)} ms</td>
                <td>{formatNumber(stats?.database?.p95)} ms</td>
                <td>{formatNumber(stats?.database?.p99)} ms</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Charts Section */}
      <section className="charts-section">
        <h2>Visual Analysis</h2>
        <p className="section-description">
          Charts to help you understand system performance at a glance.
        </p>

        <div className="chart-row">
          {/* Stage Breakdown */}
          <div className="chart-card">
            <h3>⏱️ Time Spent in Each Stage</h3>
            <p className="chart-description">
              Shows which processing step takes the longest. The longest bar is
              the "bottleneck" that slows down the system most.
            </p>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={getStageBreakdown()} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#2d2d35" />
                <XAxis
                  type="number"
                  stroke="#adadb8"
                  unit="ms"
                  label={{
                    value: "Time (milliseconds)",
                    position: "insideBottom",
                    offset: -5,
                    fill: "#adadb8",
                    fontSize: 11,
                  }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="#adadb8"
                  width={100}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    border: "1px solid #2d2d35",
                    borderRadius: "6px",
                    color: "#efeff1",
                  }}
                  formatter={(value) => [
                    `${formatNumber(value)} ms average`,
                    "Processing Time",
                  ]}
                />
                <Bar dataKey="mean" fill="#9146ff">
                  {getStageBreakdown().map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p className="chart-hint">
              💡 Longer bars = slower steps. Focus optimization efforts on the
              longest bar.
            </p>
          </div>

          {/* Latency Distribution Histogram */}
          <div className="chart-card">
            <h3>📊 How Fast Are Most Messages?</h3>
            <p className="chart-description">
              A histogram showing how many messages fall into each speed range.
              Taller bars on the left = most messages are processed quickly.
            </p>
            {distribution?.total_count > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={getDistributionData()}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2d2d35" />
                    <XAxis
                      dataKey="bin"
                      stroke="#adadb8"
                      angle={-45}
                      textAnchor="end"
                      height={60}
                      label={{
                        value: "Processing Time Range",
                        position: "insideBottom",
                        offset: -50,
                        fill: "#adadb8",
                        fontSize: 11,
                      }}
                    />
                    <YAxis
                      stroke="#adadb8"
                      label={{
                        value: "Number of Messages",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#adadb8",
                        fontSize: 11,
                      }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#18181b",
                        border: "1px solid #2d2d35",
                        borderRadius: "6px",
                        color: "#efeff1",
                      }}
                      formatter={(value) => [`${value} messages`, "Count"]}
                      labelFormatter={(label) => `Processed in ${label}`}
                    />
                    <Bar dataKey="count" fill="#9146ff" />
                  </BarChart>
                </ResponsiveContainer>
                <p className="chart-hint">
                  💡 Ideally, most messages should cluster on the left (faster
                  processing).
                </p>
              </>
            ) : (
              <div className="no-data">No distribution data available</div>
            )}
          </div>
        </div>

        {/* Latency Timeline */}
        <div className="chart-card full-width">
          <h3>📈 Performance Over Time</h3>
          <p className="chart-description">
            Track how processing speed changes as more messages come in. Flat
            lines = consistent performance. Spikes = temporary slowdowns.
          </p>
          {history.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={350}>
                <AreaChart data={getLatencyTimeline()}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2d2d35" />
                  <XAxis
                    dataKey="index"
                    stroke="#adadb8"
                    label={{
                      value: "Message Number (chronological order)",
                      position: "insideBottom",
                      offset: -5,
                      fill: "#adadb8",
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    stroke="#adadb8"
                    label={{
                      value: "Processing Time (ms)",
                      angle: -90,
                      position: "insideLeft",
                      fill: "#adadb8",
                      fontSize: 11,
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#18181b",
                      border: "1px solid #2d2d35",
                      borderRadius: "6px",
                      color: "#efeff1",
                    }}
                    formatter={(value, name) => [
                      `${formatNumber(value)} ms`,
                      `${name} Processing`,
                    ]}
                    labelFormatter={(label) => `Message #${label}`}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#9146ff"
                    fill="#9146ff"
                    fillOpacity={0.3}
                    name="Total"
                  />
                  <Area
                    type="monotone"
                    dataKey="sentiment"
                    stroke="#00d4aa"
                    fill="#00d4aa"
                    fillOpacity={0.2}
                    name="Sentiment"
                  />
                  <Area
                    type="monotone"
                    dataKey="toxicity"
                    stroke="#ff6b6b"
                    fill="#ff6b6b"
                    fillOpacity={0.2}
                    name="Toxicity"
                  />
                </AreaChart>
              </ResponsiveContainer>
              <p className="chart-hint">
                💡 <strong>Total</strong> (purple) should stay low and flat. The
                colored areas show which AI model contributes most to processing
                time.
              </p>
            </>
          ) : (
            <div className="no-data">
              No latency history available. Connect to Twitch to start
              collecting data.
            </div>
          )}
        </div>
      </section>

      {/* Analysis Summary */}
      <section className="analysis-summary">
        <h2>What Does This Mean?</h2>
        <p className="section-description">
          Summary of the system's performance
        </p>
        <div className="summary-cards">
          <div className="summary-card">
            <h4>Overall Speed</h4>
            <p className="summary-question">
              Is the system fast enough for real-time?
            </p>
            {stats?.total?.mean ? (
              <div className="summary-content">
                {stats.total.mean < 100 ? (
                  <span className="status-good">✓ Excellent - Yes!</span>
                ) : stats.total.mean < 500 ? (
                  <span className="status-ok">○ Good - Acceptable</span>
                ) : (
                  <span className="status-bad">✗ Slow - Needs Work</span>
                )}
                <p className="summary-detail">
                  On average, each message takes{" "}
                  <strong>{formatNumber(stats.total.mean)} milliseconds</strong>{" "}
                  to process.
                </p>
                <p className="summary-interpretation">
                  {stats.total.mean < 100
                    ? "💬 Messages appear in the dashboard almost instantly - great for live monitoring!"
                    : stats.total.mean < 500
                      ? "💬 There's a slight delay, but still usable for most monitoring purposes."
                      : "💬 Users may notice lag. Consider using a GPU or reducing analysis complexity."}
                </p>
              </div>
            ) : (
              <p>
                No data available yet. Connect to Twitch to start collecting.
              </p>
            )}
          </div>

          <div className="summary-card">
            <h4>What's Slowing Things Down?</h4>
            <p className="summary-question">Which step takes the longest?</p>
            {stats?.sentiment_inference?.mean &&
            stats?.toxicity_inference?.mean ? (
              <div className="summary-content">
                {(() => {
                  const stages = [
                    {
                      name: "Sentiment Analysis",
                      value: stats.sentiment_inference.mean,
                      desc: "AI analyzing emotions",
                    },
                    {
                      name: "Toxicity Detection",
                      value: stats.toxicity_inference.mean,
                      desc: "AI detecting harmful content",
                    },
                    {
                      name: "Database Save",
                      value: stats.database.mean,
                      desc: "Storing the results",
                    },
                    {
                      name: "Preprocessing",
                      value: stats.preprocessing.mean,
                      desc: "Cleaning the text",
                    },
                  ];
                  const bottleneck = stages.reduce((max, s) =>
                    s.value > max.value ? s : max,
                  );
                  const total = stages.reduce((sum, s) => sum + s.value, 0);
                  const percentage =
                    total > 0
                      ? ((bottleneck.value / total) * 100).toFixed(1)
                      : 0;

                  return (
                    <>
                      <span className="bottleneck-name">
                        Slowest: <strong>{bottleneck.name}</strong>
                      </span>
                      <p className="summary-detail">
                        This step ({bottleneck.desc}) takes{" "}
                        <strong>{formatNumber(bottleneck.value)} ms</strong> on
                        average, which is <strong>{percentage}%</strong> of
                        total processing time.
                      </p>
                      <p className="summary-interpretation">
                        {bottleneck.name.includes("Analysis") ||
                        bottleneck.name.includes("Detection")
                          ? "🤖 The AI models are the main time consumers. A GPU would speed this up significantly."
                          : bottleneck.name.includes("Database")
                            ? "💾 Database operations are slow - consider using an SSD or optimizing queries."
                            : "📝 Preprocessing is the bottleneck - this is unusual and worth investigating."}
                      </p>
                    </>
                  );
                })()}
              </div>
            ) : (
              <p>No data available yet.</p>
            )}
          </div>

          <div className="summary-card">
            <h4>How Much Can It Handle?</h4>
            <p className="summary-question">
              Can this keep up with busy chats?
            </p>
            {stats?.throughput?.peak_mps ? (
              <div className="summary-content">
                <p className="summary-detail">
                  <strong>Best recorded:</strong> {stats.throughput.peak_mps}{" "}
                  messages per second
                  <br />
                  <strong>Typical rate:</strong>{" "}
                  {formatNumber(stats.throughput.average_mps)} messages per
                  second
                </p>
                <p className="summary-interpretation">
                  {stats.throughput.peak_mps >= 10
                    ? "🔥 Excellent! Can handle very active streams with hundreds of chatters."
                    : stats.throughput.peak_mps >= 5
                      ? "👍 Good for most streams. May struggle during peak moments in very popular channels."
                      : "⚠️ Limited capacity. Best suited for smaller streams or testing."}
                </p>
              </div>
            ) : (
              <p>No data available yet.</p>
            )}
          </div>
        </div>
      </section>

      <footer className="latency-footer">
        <p>
          Sample size: {stats?.sample_count?.toLocaleString() || 0} messages |
          Data collected during active Twitch connection sessions
        </p>
      </footer>
    </div>
  );
};

export default LatencyAnalysis;
