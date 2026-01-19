import React, { useState, useEffect, useRef } from 'react';
import { getConnectionStatus, connectToTwitch, disconnectFromTwitch } from '../services/api';
import './ConnectionControl.css';

const ConnectionControl = ({ onConnectionChange }) => {
  const [status, setStatus] = useState({
    is_connected: false,
    channels: [],
    message_count: 0
  });
  const [channelInput, setChannelInput] = useState('');
  const [channelList, setChannelList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [manualDisconnect, setManualDisconnect] = useState(false);
  const intervalRef = useRef(null);
  const lastConnectionStateRef = useRef(null); // Track previous state to avoid duplicate callbacks

  // Fetch connection status on mount and periodically
  useEffect(() => {
    const fetchStatus = async () => {
      // Don't fetch if we just manually disconnected
      if (manualDisconnect) return;
      
      try {
        const data = await getConnectionStatus();
        setStatus(data);
        if (data.is_connected && data.channels.length > 0) {
          setChannelList(data.channels);
        }
      } catch (err) {
        console.error('Error fetching connection status:', err);
      }
    };

    fetchStatus();
    intervalRef.current = setInterval(fetchStatus, 5000);
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [manualDisconnect]);

  // Notify parent of connection changes ONLY when state actually changes
  useEffect(() => {
    const currentState = JSON.stringify({ is_connected: status.is_connected, channels: status.channels });
    const previousState = lastConnectionStateRef.current;
    
    // Only trigger callback if state actually changed
    if (currentState !== previousState) {
      lastConnectionStateRef.current = currentState;
      
      if (onConnectionChange) {
        onConnectionChange(status.is_connected, status.channels);
      }
    }
  }, [status.is_connected, status.channels, onConnectionChange]);

  const handleAddChannel = () => {
    const channel = channelInput.trim().toLowerCase().replace('#', '');
    if (channel && !channelList.includes(channel)) {
      setChannelList([...channelList, channel]);
      setChannelInput('');
      setError('');
    }
  };

  const handleRemoveChannel = (channel) => {
    setChannelList(channelList.filter(ch => ch !== channel));
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleAddChannel();
    }
  };

  const handleConnect = async () => {
    if (channelList.length === 0) {
      setError('Please add at least one channel');
      return;
    }

    setLoading(true);
    setError('');
    setManualDisconnect(false); // Reset manual disconnect flag

    try {
      const result = await connectToTwitch(channelList);
      setStatus({
        is_connected: true,
        channels: result.channels,
        message_count: 0
      });
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to connect');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    setError('');
    setManualDisconnect(true); // Stop polling to prevent race conditions

    try {
      const result = await disconnectFromTwitch();
      
      // Clear the polling interval
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      
      setStatus({
        is_connected: false,
        channels: [],
        message_count: result.message_count || status.message_count
      });
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to disconnect');
      setManualDisconnect(false); // Reset on error to allow polling again
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="connection-control">
      <div className="connection-header">
        <h2>Twitch Connection</h2>
        <div className={`connection-status ${status.is_connected ? 'connected' : 'disconnected'}`}>
          <span className="status-dot"></span>
          {status.is_connected ? 'Connected' : 'Disconnected'}
        </div>
      </div>

      {error && <div className="connection-error">{error}</div>}

      {!status.is_connected ? (
        <div className="connection-setup">
          <div className="channel-input-group">
            <input
              type="text"
              placeholder="Enter channel name (e.g., xqc)"
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={loading}
            />
            <button 
              onClick={handleAddChannel} 
              disabled={loading || !channelInput.trim()}
              className="add-btn"
            >
              Add
            </button>
          </div>

          {channelList.length > 0 && (
            <div className="channel-list">
              <span className="channel-list-label">Channels to monitor:</span>
              <div className="channel-tags">
                {channelList.map(channel => (
                  <span key={channel} className="channel-tag">
                    #{channel}
                    <button 
                      onClick={() => handleRemoveChannel(channel)}
                      className="remove-tag"
                      disabled={loading}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <button 
            onClick={handleConnect} 
            disabled={loading || channelList.length === 0}
            className="connect-btn"
          >
            {loading ? 'Connecting...' : 'Connect to Twitch'}
          </button>
        </div>
      ) : (
        <div className="connection-active">
          <div className="active-info">
            <div className="info-row">
              <span className="info-label">Monitoring:</span>
              <div className="channel-tags">
                {status.channels.map(channel => (
                  <span key={channel} className="channel-tag active">
                    #{channel}
                  </span>
                ))}
              </div>
            </div>
            <div className="info-row">
              <span className="info-label">Messages received:</span>
              <span className="message-count">{status.message_count.toLocaleString()}</span>
            </div>
          </div>

          <button 
            onClick={handleDisconnect} 
            disabled={loading}
            className="disconnect-btn"
          >
            {loading ? 'Disconnecting...' : 'Disconnect & Analyze'}
          </button>
        </div>
      )}
    </div>
  );
};

export default ConnectionControl;
