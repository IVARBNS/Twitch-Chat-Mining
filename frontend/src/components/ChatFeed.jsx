import React, { useEffect, useRef, useState } from 'react';
import { SENTIMENT_COLORS, formatLocalTime } from '../utils/constants';
import './ChatFeed.css';

const ChatFeed = ({ messages, isConnected, isTwitchConnected, selectedChannel, watchlist = [], onUsernameClick }) => {
  const messagesContainerRef = useRef(null);
  const maxMessages = 100;
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const prevMessageCountRef = useRef(0);

  // Check if username is in watchlist
  const isWatched = (username) => {
    return watchlist.some(u => u.toLowerCase() === username?.toLowerCase());
  };

  // Check if user is near bottom of scroll
  const checkIfNearBottom = () => {
    if (!messagesContainerRef.current) return true;
    const container = messagesContainerRef.current;
    const threshold = 150; // pixels from bottom
    return container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
  };

  // Scroll container to bottom (not the whole page)
  const scrollContainerToBottom = (smooth = true) => {
    if (messagesContainerRef.current) {
      const container = messagesContainerRef.current;
      if (smooth) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth'
        });
      } else {
        container.scrollTop = container.scrollHeight;
      }
    }
  };

  // Scroll to bottom when new messages arrive (if user hasn't scrolled up)
  useEffect(() => {
    const currentCount = messages.length;
    const prevCount = prevMessageCountRef.current;
    
    // Only auto-scroll if new messages were added
    if (currentCount > prevCount && !userScrolledUp) {
      requestAnimationFrame(() => {
        scrollContainerToBottom(false); // Use instant scroll for live messages
      });
    }
    
    prevMessageCountRef.current = currentCount;
  }, [messages.length, userScrolledUp]);

  // Handle scroll events to detect if user manually scrolled up
  const handleScroll = () => {
    const isNearBottom = checkIfNearBottom();
    setUserScrolledUp(!isNearBottom);
  };

  // Scroll to bottom button handler
  const scrollToBottom = () => {
    setUserScrolledUp(false);
    scrollContainerToBottom(true);
  };

  // Limit displayed messages
  const displayedMessages = messages.slice(-maxMessages);

  const getMessageClassName = (message) => {
    let className = 'chat-message';
    if (message.is_toxic) {
      className += ' toxic';
    }
    if (isWatched(message.username)) {
      className += ' watched';
    }
    className += ` sentiment-${message.sentiment_label.toLowerCase()}`;
    return className;
  };

  const getStatusInfo = () => {
    if (!isConnected) {
      return { 
        text: 'WebSocket Disconnected', 
        className: 'disconnected',
        title: 'Offline'
      };
    }
    if (isTwitchConnected) {
      return { 
        text: 'Live', 
        className: 'connected',
        title: 'Live Chat Feed'
      };
    }
    return { 
      text: 'Offline', 
      className: 'offline',
      title: 'Offline'
    };
  };

  const statusInfo = getStatusInfo();

  const getNoMessagesText = () => {
    if (!messages.length && !isTwitchConnected && selectedChannel) {
      return `No messages found for #${selectedChannel}. Try adjusting your filters or select a different time range.`;
    }
    if (isTwitchConnected) {
      return 'Waiting for chat activity...';
    }
    return 'Connect to Twitch channels above to start monitoring chat.';
  };

  return (
    <div className="chat-feed-container">
      <div className="chat-feed-header">
        <div className="chat-feed-title">
          <h3>{statusInfo.title}</h3>
          {selectedChannel && selectedChannel !== 'all' && (
            <span className="selected-channel">#{selectedChannel}</span>
          )}
        </div>
        <div className={`connection-status ${statusInfo.className}`}>
          {statusInfo.className === 'connected' ? '● ' : '○ '}{statusInfo.text}
        </div>
      </div>
      <div 
        className="chat-messages" 
        ref={messagesContainerRef}
        onScroll={handleScroll}
      >
        {displayedMessages.length === 0 ? (
          <div className="no-messages">
            {getNoMessagesText()}
          </div>
        ) : (
          displayedMessages.map((message) => (
            <div key={message.id} className={getMessageClassName(message)}>
              <div className="message-header">
                <span 
                  className={`message-username ${onUsernameClick ? 'clickable' : ''} ${isWatched(message.username) ? 'watched' : ''}`}
                  onClick={(e) => onUsernameClick && onUsernameClick(message.username, e)}
                >
                  {isWatched(message.username) && <span className="watch-indicator">👁 </span>}
                  {message.username}
                </span>
                <span className="message-channel">#{message.channel}</span>
                <span className="message-timestamp">
                  {formatLocalTime(message.timestamp, { second: '2-digit' })}
                </span>
              </div>
              <div className="message-text">{message.message_text}</div>
              <div className="message-labels">
                <span 
                  className="sentiment-label"
                  style={{ 
                    color: SENTIMENT_COLORS[message.sentiment_label] || '#efeff1' 
                  }}
                >
                  {message.sentiment_label}
                </span>
                {message.is_toxic && (
                  <span className="toxicity-label">TOXIC</span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
      
      {/* Scroll to bottom button - shows when user scrolled up */}
      {userScrolledUp && displayedMessages.length > 0 && (
        <button className="scroll-to-bottom-btn" onClick={scrollToBottom}>
          ↓ New messages
        </button>
      )}
    </div>
  );
};

export default ChatFeed;
