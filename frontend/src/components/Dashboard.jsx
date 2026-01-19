import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useWebSocket } from '../hooks/useWebSocket';
import { getMessages, getStatistics, getDatabaseStatus, getUserProfile } from '../services/api';
import ConnectionControl from './ConnectionControl';
import Statistics from './Statistics';
import Charts from './Charts';
import AdvancedCharts from './AdvancedCharts';
import ChatFeed from './ChatFeed';
import Filters from './Filters';
import './Dashboard.css';

// Quick Profile Popup Component
const QuickProfilePopup = ({ username, channel, position, onClose }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await getUserProfile(username, { channel });
        setProfile(data);
      } catch (error) {
        console.error('Error fetching profile:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [username, channel]);

  return (
    <div 
      className="quick-profile-popup"
      style={{ top: position.y, left: position.x }}
    >
      <div className="popup-header">
        <span className="popup-username">{username}</span>
        <button className="popup-close" onClick={onClose}>×</button>
      </div>
      {loading ? (
        <div className="popup-loading">Loading...</div>
      ) : profile ? (
        <div className="popup-content">
          <div className="popup-stat">
            <span className="label">Messages:</span>
            <span className="value">{profile.total_messages}</span>
          </div>
          <div className="popup-stat">
            <span className="label">Positive:</span>
            <span className="value positive">{profile.sentiment_percentages?.POSITIVE}%</span>
          </div>
          <div className="popup-stat">
            <span className="label">Negative:</span>
            <span className="value negative">{profile.sentiment_percentages?.NEGATIVE}%</span>
          </div>
          <div className="popup-stat">
            <span className="label">Toxicity:</span>
            <span className={`value ${profile.toxicity?.toxicity_rate > 20 ? 'toxic' : ''}`}>
              {profile.toxicity?.toxicity_rate}%
            </span>
          </div>
          <Link 
            to="/users" 
            className="popup-link"
            onClick={onClose}
          >
            View Full Profile →
          </Link>
        </div>
      ) : (
        <div className="popup-error">User not found</div>
      )}
    </div>
  );
};

const Dashboard = () => {
  const [messages, setMessages] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isTwitchConnected, setIsTwitchConnected] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState('');
  const [connectedChannels, setConnectedChannels] = useState([]);
  const [showContent, setShowContent] = useState(false);
  const [watchlist, setWatchlist] = useState(() => {
    const saved = localStorage.getItem('twitchWatchlist');
    return saved ? JSON.parse(saved) : [];
  });
  const [quickProfile, setQuickProfile] = useState(null);
  
  const lastConnectedChannelRef = useRef('');
  const statsRefreshIntervalRef = useRef(null);
  const hasDisconnectedRef = useRef(false); // Track if we've already handled disconnect
  const isTwitchConnectedRef = useRef(false); // Ref for WebSocket callback
  const connectedChannelsRef = useRef([]); // Ref for WebSocket callback

  // Keep refs in sync with state
  useEffect(() => {
    isTwitchConnectedRef.current = isTwitchConnected;
  }, [isTwitchConnected]);

  useEffect(() => {
    connectedChannelsRef.current = connectedChannels;
  }, [connectedChannels]);

  // Handle WebSocket messages
  const handleWebSocketMessage = useCallback((data) => {
    if (data.type === 'new_message') {
      // Use refs to get latest values (avoids stale closure)
      if (isTwitchConnectedRef.current) {
        const messageChannel = data.data.channel?.toLowerCase();
        const channels = connectedChannelsRef.current;
        
        // If we have specific channels, filter. Otherwise accept all.
        if (channels.length === 0 || channels.includes(messageChannel)) {
          setMessages((prev) => {
            const newMessages = [...prev, data.data];
            return newMessages.slice(-1000);
          });
        }
      }
    }
  }, []); // No dependencies needed - using refs

  const { isConnected } = useWebSocket(handleWebSocketMessage);

  // Handle Twitch connection status changes
  const handleConnectionChange = useCallback((connected, channels = []) => {
    const wasConnected = isTwitchConnectedRef.current;
    
    // Skip if state hasn't actually changed
    if (connected === wasConnected) {
      return;
    }
    
    setIsTwitchConnected(connected);
    
    if (connected && channels.length > 0) {
      // Connected - clear messages and start fresh for connected channel
      const channelLower = channels[0].toLowerCase();
      setConnectedChannels(channels.map(c => c.toLowerCase()));
      setSelectedChannel(channelLower);
      lastConnectedChannelRef.current = channelLower;
      hasDisconnectedRef.current = false; // Reset disconnect flag
      setMessages([]); // Start with empty messages, WebSocket will populate
      setFilters({ channel: channelLower });
      
      // Only load statistics when connected, not messages (those come via WebSocket)
      getStatistics({ channel: channelLower }).then(stats => {
        setStatistics(stats);
      }).catch(err => console.error('Error loading stats:', err));
    } else if (!connected && wasConnected && !hasDisconnectedRef.current) {
      // Just disconnected - only handle this once
      hasDisconnectedRef.current = true;
      const lastChannel = lastConnectedChannelRef.current;
      if (lastChannel) {
        setSelectedChannel(lastChannel);
        setFilters({ channel: lastChannel });
        loadChannelData(lastChannel);
      }
      setHasData(true);
      setShowContent(true);
      setConnectedChannels([]);
    }
  }, []);

  // Helper function to clean API parameters
  const cleanApiParams = (params) => {
    const cleaned = {};
    
    // Only include channel if it's not 'all' and not empty
    if (params.channel && params.channel !== 'all') {
      cleaned.channel = params.channel;
    }
    
    // Only include username if it's not empty
    if (params.username && params.username !== '') {
      cleaned.username = params.username;
    }
    
    // Only include sentiment if it's not empty
    if (params.sentiment && params.sentiment !== '') {
      cleaned.sentiment = params.sentiment;
    }
    
    // Only include is_toxic if it's a valid value
    if (params.is_toxic !== undefined && params.is_toxic !== '') {
      cleaned.is_toxic = params.is_toxic === 'true' || params.is_toxic === true;
    }
    
    // Only include dates if they're set
    if (params.start_time && params.start_time !== '') {
      cleaned.start_time = new Date(params.start_time).toISOString();
    }
    if (params.end_time && params.end_time !== '') {
      cleaned.end_time = new Date(params.end_time).toISOString();
    }
    
    return cleaned;
  };

  // Load data for a specific channel
  const loadChannelData = async (channel, additionalFilters = {}) => {
    try {
      const apiParams = cleanApiParams({ channel, ...additionalFilters });
      
      const [messagesData, statsData] = await Promise.all([
        getMessages({ ...apiParams, limit: 100 }),
        getStatistics(apiParams),
      ]);
      
      setMessages(messagesData.reverse());
      setStatistics(statsData);
    } catch (error) {
      console.error('Error loading channel data:', error);
    }
  };

  // Load aggregate data for all channels
  const loadAllChannelsData = async (additionalFilters = {}) => {
    try {
      const apiParams = cleanApiParams(additionalFilters);
      
      const statsData = await getStatistics(apiParams);
      setStatistics(statsData);
      setMessages([]); // No messages for "All" view
    } catch (error) {
      console.error('Error loading all channels data:', error);
    }
  };

  // Initial load - check database status
  useEffect(() => {
    const initializeApp = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const dbStatus = await getDatabaseStatus();
        setHasData(dbStatus.has_data);
        
        if (dbStatus.has_data && dbStatus.first_channel) {
          // Has data - load first channel
          setSelectedChannel(dbStatus.first_channel);
          setFilters({ channel: dbStatus.first_channel });
          await loadChannelData(dbStatus.first_channel);
          setShowContent(true);
        } else {
          // No data - show only connection control
          setShowContent(false);
        }
      } catch (err) {
        console.error('Error initializing app:', err);
        setError('Failed to connect to backend. Make sure the backend server is running.');
      } finally {
        setLoading(false);
      }
    };

    initializeApp();
  }, []);

  // Refresh statistics periodically when connected
  useEffect(() => {
    if (statsRefreshIntervalRef.current) {
      clearInterval(statsRefreshIntervalRef.current);
    }

    if (isTwitchConnected && selectedChannel) {
      statsRefreshIntervalRef.current = setInterval(async () => {
        try {
          const statsData = await getStatistics({ channel: selectedChannel });
          setStatistics(statsData);
        } catch (error) {
          console.error('Error refreshing statistics:', error);
        }
      }, 5000);
    }

    return () => {
      if (statsRefreshIntervalRef.current) {
        clearInterval(statsRefreshIntervalRef.current);
      }
    };
  }, [isTwitchConnected, selectedChannel]);

  // Handle filter changes from Filters component
  const handleFilterChange = useCallback(async (newFilters) => {
    setFilters(newFilters);
    
    if (newFilters.channel === 'all') {
      await loadAllChannelsData(newFilters);
    } else if (newFilters.channel) {
      await loadChannelData(newFilters.channel, newFilters);
    }
  }, []);

  // Handle channel selection from Filters
  const handleChannelSelect = useCallback((channel) => {
    setSelectedChannel(channel);
  }, []);

  // Show content after connection
  useEffect(() => {
    if (isTwitchConnected && !showContent) {
      // Small delay for smooth animation
      setTimeout(() => setShowContent(true), 100);
    }
  }, [isTwitchConnected]);

  if (loading) {
    return (
      <div className="dashboard-container">
        <header className="dashboard-header">
          <h1>Twitch Chat Mining Dashboard</h1>
          <p>Real-time sentiment and toxicity analysis</p>
        </header>
        <div className="loading">Loading dashboard...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard-container">
        <header className="dashboard-header">
          <h1>Twitch Chat Mining Dashboard</h1>
          <p>Real-time sentiment and toxicity analysis</p>
        </header>
        <div className="error-message">
          <p>{error}</p>
          <p>Run the backend with: <code>cd backend && uvicorn app.main:app --reload</code></p>
        </div>
      </div>
    );
  }

  const isAllChannelsView = selectedChannel === 'all';

  return (
    <div className="dashboard-container">
      <header className="dashboard-header">
        <div className="header-content">
          <h1>Twitch Chat Mining Dashboard</h1>
          <p>Real-time sentiment and toxicity analysis</p>
        </div>
        {/* Analysis buttons - only visible when NOT connected */}
        {!isTwitchConnected && hasData && (
          <div className="header-buttons">
            <Link to="/users" className="header-btn users-btn">
              👥 User Analytics
            </Link>
            <Link to="/latency" className="header-btn latency-btn">
              📊 Latency Analysis
            </Link>
          </div>
        )}
      </header>

      <ConnectionControl onConnectionChange={handleConnectionChange} />

      {/* Filters - only visible when not connected */}
      <div className={`filters-wrapper ${isTwitchConnected ? 'hidden' : 'visible'}`}>
        {(hasData || showContent) && !isTwitchConnected && (
          <Filters 
            onFilterChange={handleFilterChange}
            selectedChannel={selectedChannel}
            onChannelSelect={handleChannelSelect}
          />
        )}
      </div>

      {/* Main content - animated appearance */}
      <div className={`dashboard-content ${showContent ? 'visible' : 'hidden'}`}>
        <Statistics statistics={statistics} />

        {isAllChannelsView ? (
          /* All Channels view - only show Sentiment Distribution */
          <div className="all-channels-chart">
            <Charts 
              filters={filters} 
              isTwitchConnected={isTwitchConnected}
              showOnlyDistribution={true}
            />
          </div>
        ) : (
          /* Single channel view - show all charts and chat */
          <>
            <div className="dashboard-grid">
              <div className="charts-section">
                <Charts 
                  filters={filters} 
                  isTwitchConnected={isTwitchConnected}
                  showOnlyDistribution={false}
                />
              </div>
              <div className="chat-section">
                <ChatFeed 
                  messages={messages} 
                  isConnected={isConnected} 
                  isTwitchConnected={isTwitchConnected}
                  selectedChannel={selectedChannel}
                  watchlist={watchlist}
                  onUsernameClick={(username, event) => {
                    const rect = event.target.getBoundingClientRect();
                    setQuickProfile({
                      username,
                      position: { x: rect.left, y: rect.bottom + 5 }
                    });
                  }}
                />
              </div>
            </div>
            
            {/* Advanced Analytics Charts */}
            <AdvancedCharts 
              filters={filters}
              isTwitchConnected={isTwitchConnected}
            />
          </>
        )}
      </div>

      {/* Quick Profile Popup */}
      {quickProfile && (
        <>
          <div 
            className="popup-overlay" 
            onClick={() => setQuickProfile(null)}
          />
          <QuickProfilePopup
            username={quickProfile.username}
            channel={selectedChannel}
            position={quickProfile.position}
            onClose={() => setQuickProfile(null)}
          />
        </>
      )}
    </div>
  );
};

export default Dashboard;
