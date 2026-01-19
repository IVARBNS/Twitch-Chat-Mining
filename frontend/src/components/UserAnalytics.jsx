import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  getUserLeaderboard,
  searchUsers,
  getUserProfile,
  getUserMessages,
  compareUsers,
  getRepeatOffenders,
  getChannelsList
} from '../services/api';
import { formatLocalTime } from '../utils/constants';
import './UserAnalytics.css';

// ========== User Profile Card Component ==========
const UserProfileCard = ({ username, channel, onClose }) => {
  const [profile, setProfile] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [profileData, messagesData] = await Promise.all([
          getUserProfile(username, { channel }),
          getUserMessages(username, { channel, limit: 20 })
        ]);
        setProfile(profileData);
        setMessages(messagesData.messages || []);
      } catch (error) {
        console.error('Error fetching user profile:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [username, channel]);

  if (loading) {
    return (
      <div className="user-profile-card">
        <div className="profile-header">
          <h3>Loading profile...</h3>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="user-profile-card">
        <div className="profile-header">
          <h3>User not found</h3>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>
      </div>
    );
  }

  return (
    <div className="user-profile-card">
      <div className="profile-header">
        <h3>{profile.username}</h3>
        <button className="close-btn" onClick={onClose}>×</button>
      </div>

      <div className="profile-tabs">
        <button 
          className={activeTab === 'overview' ? 'active' : ''} 
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </button>
        <button 
          className={activeTab === 'messages' ? 'active' : ''} 
          onClick={() => setActiveTab('messages')}
        >
          Messages
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="profile-overview">
          <div className="profile-stats-grid">
            <div className="profile-stat">
              <span className="stat-label">Total Messages</span>
              <span className="stat-value">{profile.total_messages}</span>
            </div>
            <div className="profile-stat">
              <span className="stat-label">Avg Message Length</span>
              <span className="stat-value">{profile.average_message_length} chars</span>
            </div>
            <div className="profile-stat">
              <span className="stat-label">Channels</span>
              <span className="stat-value">{profile.channels?.join(', ') || 'N/A'}</span>
            </div>
          </div>

          <div className="profile-section">
            <h4>Sentiment Distribution</h4>
            <div className="sentiment-bars">
              <div className="sentiment-bar-item">
                <span className="label">Positive</span>
                <div className="bar-container">
                  <div 
                    className="bar positive" 
                    style={{ width: `${profile.sentiment_percentages?.POSITIVE || 0}%` }}
                  ></div>
                </div>
                <span className="value">{profile.sentiment_percentages?.POSITIVE || 0}%</span>
              </div>
              <div className="sentiment-bar-item">
                <span className="label">Neutral</span>
                <div className="bar-container">
                  <div 
                    className="bar neutral" 
                    style={{ width: `${profile.sentiment_percentages?.NEUTRAL || 0}%` }}
                  ></div>
                </div>
                <span className="value">{profile.sentiment_percentages?.NEUTRAL || 0}%</span>
              </div>
              <div className="sentiment-bar-item">
                <span className="label">Negative</span>
                <div className="bar-container">
                  <div 
                    className="bar negative" 
                    style={{ width: `${profile.sentiment_percentages?.NEGATIVE || 0}%` }}
                  ></div>
                </div>
                <span className="value">{profile.sentiment_percentages?.NEGATIVE || 0}%</span>
              </div>
            </div>
          </div>

          <div className="profile-section">
            <h4>Toxicity</h4>
            <div className="toxicity-info">
              <span className={`toxicity-badge ${profile.toxicity?.toxicity_rate > 20 ? 'high' : profile.toxicity?.toxicity_rate > 5 ? 'medium' : 'low'}`}>
                {profile.toxicity?.toxicity_rate}% Toxic
              </span>
              <span className="toxic-count">{profile.toxicity?.toxic_count} toxic messages</span>
            </div>
          </div>

          <div className="profile-section">
            <h4>Activity</h4>
            <div className="activity-info">
              <div className="activity-row">
                <span className="label">First seen:</span>
                <span className="value">{formatLocalTime(profile.first_seen)}</span>
              </div>
              <div className="activity-row">
                <span className="label">Last seen:</span>
                <span className="value">{formatLocalTime(profile.last_seen)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'messages' && (
        <div className="profile-messages">
          {messages.length === 0 ? (
            <p className="no-messages">No messages found</p>
          ) : (
            <div className="messages-list">
              {messages.map((msg) => (
                <div key={msg.id} className={`message-item ${msg.is_toxic ? 'toxic' : ''}`}>
                  <div className="message-meta">
                    <span className="channel">#{msg.channel}</span>
                    <span className="timestamp">{formatLocalTime(msg.timestamp)}</span>
                    <span className={`sentiment ${msg.sentiment_label.toLowerCase()}`}>
                      {msg.sentiment_label}
                    </span>
                    {msg.is_toxic && <span className="toxic-badge">TOXIC</span>}
                  </div>
                  <div className="message-text">{msg.message_text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ========== User Comparison Component ==========
const UserComparison = ({ channel }) => {
  const [user1, setUser1] = useState('');
  const [user2, setUser2] = useState('');
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCompare = async () => {
    if (!user1.trim() || !user2.trim()) {
      setError('Please enter both usernames');
      return;
    }

    setLoading(true);
    setError('');
    
    try {
      const data = await compareUsers(user1.trim(), user2.trim(), { channel });
      setComparison(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to compare users');
      setComparison(null);
    } finally {
      setLoading(false);
    }
  };

  const renderUserStats = (stats, isWinner) => (
    <div className={`comparison-user ${isWinner ? 'winner' : ''}`}>
      <h4>{stats.username}</h4>
      <div className="comparison-stats">
        <div className="comp-stat">
          <span className="label">Messages</span>
          <span className="value">{stats.total_messages}</span>
        </div>
        <div className="comp-stat">
          <span className="label">Positive</span>
          <span className="value positive">{stats.positive_rate}%</span>
        </div>
        <div className="comp-stat">
          <span className="label">Negative</span>
          <span className="value negative">{stats.negative_rate}%</span>
        </div>
        <div className="comp-stat">
          <span className="label">Toxicity</span>
          <span className={`value ${stats.toxicity_rate > 20 ? 'toxic' : ''}`}>
            {stats.toxicity_rate}%
          </span>
        </div>
        <div className="comp-stat">
          <span className="label">Avg Length</span>
          <span className="value">{stats.avg_message_length}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="user-comparison">
      <h3>User Comparison</h3>
      <div className="comparison-inputs">
        <input
          type="text"
          placeholder="Username 1"
          value={user1}
          onChange={(e) => setUser1(e.target.value)}
        />
        <span className="vs">VS</span>
        <input
          type="text"
          placeholder="Username 2"
          value={user2}
          onChange={(e) => setUser2(e.target.value)}
        />
        <button onClick={handleCompare} disabled={loading}>
          {loading ? 'Comparing...' : 'Compare'}
        </button>
      </div>

      {error && <div className="comparison-error">{error}</div>}

      {comparison && (
        <div className="comparison-results">
          <div className="comparison-users">
            {renderUserStats(comparison.user1, comparison.comparison.more_active === comparison.user1.username)}
            {renderUserStats(comparison.user2, comparison.comparison.more_active === comparison.user2.username)}
          </div>
          <div className="comparison-summary">
            <h4>Summary</h4>
            <ul>
              <li><strong>{comparison.comparison.more_active}</strong> is more active</li>
              <li><strong>{comparison.comparison.more_positive}</strong> is more positive</li>
              <li><strong>{comparison.comparison.more_toxic}</strong> has higher toxicity</li>
              <li><strong>{comparison.comparison.longer_messages}</strong> writes longer messages</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

// ========== Repeat Offenders Component ==========
const RepeatOffenders = ({ channel }) => {
  const [offenders, setOffenders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [minToxicity, setMinToxicity] = useState(30);
  const [selectedUser, setSelectedUser] = useState(null);

  useEffect(() => {
    const fetchOffenders = async () => {
      setLoading(true);
      try {
        const data = await getRepeatOffenders({ 
          channel, 
          min_toxicity_rate: minToxicity,
          limit: 20 
        });
        setOffenders(data.offenders || []);
      } catch (error) {
        console.error('Error fetching repeat offenders:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchOffenders();
  }, [channel, minToxicity]);

  return (
    <div className="repeat-offenders">
      <div className="offenders-header">
        <h3>Repeat Offenders</h3>
        <div className="toxicity-threshold">
          <label>Min Toxicity Rate:</label>
          <select value={minToxicity} onChange={(e) => setMinToxicity(Number(e.target.value))}>
            <option value={10}>10%+</option>
            <option value={20}>20%+</option>
            <option value={30}>30%+</option>
            <option value={50}>50%+</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="loading">Loading offenders...</div>
      ) : offenders.length === 0 ? (
        <div className="no-offenders">
          🎉 No repeat offenders found with {minToxicity}%+ toxicity rate
        </div>
      ) : (
        <div className="offenders-list">
          {offenders.map((offender) => (
            <div key={offender.username} className="offender-card">
              <div className="offender-header">
                <span 
                  className="offender-name"
                  onClick={() => setSelectedUser(offender.username)}
                >
                  {offender.username}
                </span>
                <span className="toxicity-rate">{offender.toxicity_rate}% toxic</span>
              </div>
              <div className="offender-stats">
                <span>{offender.total_messages} total</span>
                <span className="toxic-count">{offender.toxic_count} toxic</span>
              </div>
              {offender.recent_toxic_messages?.length > 0 && (
                <div className="recent-toxic">
                  <span className="recent-label">Recent toxic:</span>
                  <div className="toxic-preview">
                    {offender.recent_toxic_messages[0].message_text.slice(0, 100)}
                    {offender.recent_toxic_messages[0].message_text.length > 100 ? '...' : ''}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {selectedUser && (
        <div className="profile-modal-overlay" onClick={() => setSelectedUser(null)}>
          <div className="profile-modal" onClick={(e) => e.stopPropagation()}>
            <UserProfileCard 
              username={selectedUser} 
              channel={channel}
              onClose={() => setSelectedUser(null)} 
            />
          </div>
        </div>
      )}
    </div>
  );
};

// ========== Watchlist Manager Component ==========
const WatchlistManager = ({ watchlist, setWatchlist }) => {
  const [newUser, setNewUser] = useState('');

  const addToWatchlist = () => {
    const username = newUser.trim().toLowerCase();
    if (username && !watchlist.includes(username)) {
      const updated = [...watchlist, username];
      setWatchlist(updated);
      localStorage.setItem('twitchWatchlist', JSON.stringify(updated));
      setNewUser('');
    }
  };

  const removeFromWatchlist = (username) => {
    const updated = watchlist.filter(u => u !== username);
    setWatchlist(updated);
    localStorage.setItem('twitchWatchlist', JSON.stringify(updated));
  };

  return (
    <div className="watchlist-manager">
      <h3>Watchlist</h3>
      <p className="watchlist-description">
        Add users to monitor. Their messages will be highlighted in live chat.
      </p>
      
      <div className="watchlist-input">
        <input
          type="text"
          placeholder="Enter username..."
          value={newUser}
          onChange={(e) => setNewUser(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && addToWatchlist()}
        />
        <button onClick={addToWatchlist}>Add</button>
      </div>

      {watchlist.length === 0 ? (
        <div className="empty-watchlist">No users in watchlist</div>
      ) : (
        <div className="watchlist-users">
          {watchlist.map((username) => (
            <div key={username} className="watchlist-user">
              <span className="username">{username}</span>
              <button 
                className="remove-btn"
                onClick={() => removeFromWatchlist(username)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ========== Main User Analytics Page ==========
const UserAnalytics = () => {
  const [activeTab, setActiveTab] = useState('active');
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [channels, setChannels] = useState([]);
  const [selectedChannel, setSelectedChannel] = useState('');
  const [watchlist, setWatchlist] = useState(() => {
    const saved = localStorage.getItem('twitchWatchlist');
    return saved ? JSON.parse(saved) : [];
  });

  // Fetch channels on mount
  useEffect(() => {
    const fetchChannels = async () => {
      try {
        const data = await getChannelsList();
        setChannels(data.channels || []);
      } catch (error) {
        console.error('Error fetching channels:', error);
      }
    };
    fetchChannels();
  }, []);

  // Fetch leaderboard
  useEffect(() => {
    const fetchLeaderboard = async () => {
      setLoading(true);
      try {
        const data = await getUserLeaderboard(activeTab, { 
          channel: selectedChannel || undefined,
          limit: 20 
        });
        setLeaderboard(data.users || []);
      } catch (error) {
        console.error('Error fetching leaderboard:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchLeaderboard();
  }, [activeTab, selectedChannel]);

  // Search users with debounce
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchQuery.trim()) {
        try {
          const data = await searchUsers({ 
            query: searchQuery, 
            channel: selectedChannel || undefined,
            limit: 10 
          });
          setSearchResults(data.users || []);
        } catch (error) {
          console.error('Error searching users:', error);
        }
      } else {
        setSearchResults([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, selectedChannel]);

  const getLeaderboardColumns = () => {
    switch (activeTab) {
      case 'active':
        return ['Rank', 'Username', 'Messages', 'Avg Sentiment'];
      case 'positive':
        return ['Rank', 'Username', 'Messages', 'Positive Rate'];
      case 'negative':
        return ['Rank', 'Username', 'Messages', 'Negative Rate'];
      case 'toxic':
        return ['Rank', 'Username', 'Messages', 'Toxicity Rate'];
      default:
        return ['Rank', 'Username', 'Messages'];
    }
  };

  const renderLeaderboardValue = (user, index) => {
    const rank = index + 1;
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;

    switch (activeTab) {
      case 'active':
        return (
          <tr key={user.username} onClick={() => setSelectedUser(user.username)}>
            <td className="rank">{medal}</td>
            <td className="username">{user.username}</td>
            <td>{user.message_count}</td>
            <td>{user.avg_sentiment?.toFixed(3) || 'N/A'}</td>
          </tr>
        );
      case 'positive':
        return (
          <tr key={user.username} onClick={() => setSelectedUser(user.username)}>
            <td className="rank">{medal}</td>
            <td className="username">{user.username}</td>
            <td>{user.message_count}</td>
            <td className="positive">{user.positive_rate}%</td>
          </tr>
        );
      case 'negative':
        return (
          <tr key={user.username} onClick={() => setSelectedUser(user.username)}>
            <td className="rank">{medal}</td>
            <td className="username">{user.username}</td>
            <td>{user.message_count}</td>
            <td className="negative">{user.negative_rate}%</td>
          </tr>
        );
      case 'toxic':
        return (
          <tr key={user.username} onClick={() => setSelectedUser(user.username)}>
            <td className="rank">{medal}</td>
            <td className="username">{user.username}</td>
            <td>{user.message_count}</td>
            <td className="toxic">{user.toxicity_rate}%</td>
          </tr>
        );
      default:
        return null;
    }
  };

  return (
    <div className="user-analytics-page">
      <header className="analytics-header">
        <div className="header-left">
          <Link to="/" className="back-btn">← Back to Dashboard</Link>
          <h1>👥 User Analytics</h1>
        </div>
        <div className="header-right">
          <select 
            value={selectedChannel} 
            onChange={(e) => setSelectedChannel(e.target.value)}
            className="channel-select"
          >
            <option value="">All Channels</option>
            {channels.map(ch => (
              <option key={ch} value={ch}>#{ch}</option>
            ))}
          </select>
        </div>
      </header>

      <div className="analytics-content">
        {/* User Search */}
        <section className="search-section">
          <div className="search-box">
            <input
              type="text"
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchResults.length > 0 && (
              <div className="search-results">
                {searchResults.map((user) => (
                  <div 
                    key={user.username} 
                    className="search-result-item"
                    onClick={() => {
                      setSelectedUser(user.username);
                      setSearchQuery('');
                      setSearchResults([]);
                    }}
                  >
                    <span className="username">{user.username}</span>
                    <span className="message-count">{user.message_count} messages</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Leaderboards */}
        <section className="leaderboard-section">
          <h2>Leaderboards</h2>
          <div className="leaderboard-tabs">
            <button 
              className={activeTab === 'active' ? 'active' : ''} 
              onClick={() => setActiveTab('active')}
            >
              🏆 Most Active
            </button>
            <button 
              className={activeTab === 'positive' ? 'active' : ''} 
              onClick={() => setActiveTab('positive')}
            >
              😊 Most Positive
            </button>
            <button 
              className={activeTab === 'negative' ? 'active' : ''} 
              onClick={() => setActiveTab('negative')}
            >
              😠 Most Negative
            </button>
            <button 
              className={activeTab === 'toxic' ? 'active' : ''} 
              onClick={() => setActiveTab('toxic')}
            >
              ☠️ Most Toxic
            </button>
          </div>

          {loading ? (
            <div className="loading">Loading leaderboard...</div>
          ) : leaderboard.length === 0 ? (
            <div className="empty-leaderboard">No users found</div>
          ) : (
            <table className="leaderboard-table">
              <thead>
                <tr>
                  {getLeaderboardColumns().map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((user, index) => renderLeaderboardValue(user, index))}
              </tbody>
            </table>
          )}
        </section>

        {/* User Comparison */}
        <section className="comparison-section">
          <UserComparison channel={selectedChannel} />
        </section>

        {/* Repeat Offenders */}
        <section className="offenders-section">
          <RepeatOffenders channel={selectedChannel} />
        </section>

        {/* Watchlist Manager */}
        <section className="watchlist-section">
          <WatchlistManager watchlist={watchlist} setWatchlist={setWatchlist} />
        </section>
      </div>

      {/* User Profile Modal */}
      {selectedUser && (
        <div className="profile-modal-overlay" onClick={() => setSelectedUser(null)}>
          <div className="profile-modal" onClick={(e) => e.stopPropagation()}>
            <UserProfileCard 
              username={selectedUser} 
              channel={selectedChannel}
              onClose={() => setSelectedUser(null)} 
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default UserAnalytics;
