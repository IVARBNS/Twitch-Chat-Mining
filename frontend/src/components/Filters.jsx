import React, { useState, useEffect, useRef } from 'react';
import { getChannelsList, getChannelDateRange, searchUsers } from '../services/api';
import './Filters.css';

const Filters = ({ onFilterChange, selectedChannel, onChannelSelect }) => {
  const [channels, setChannels] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dateRange, setDateRange] = useState({ min: null, max: null });
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [filters, setFilters] = useState({
    channel: selectedChannel || '',
    sentiment: '',
    is_toxic: '',
    start_time: '',
    end_time: '',
    username: '',
  });
  
  const userDropdownRef = useRef(null);
  
  const dropdownRef = useRef(null);
  const inputRef = useRef(null);

  // Fetch channels list on mount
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

  // Update channel filter when selectedChannel prop changes
  useEffect(() => {
    if (selectedChannel !== undefined && selectedChannel !== filters.channel) {
      setFilters(prev => ({ ...prev, channel: selectedChannel }));
      setSearchTerm(selectedChannel === 'all' ? 'All Channels' : selectedChannel);
    }
  }, [selectedChannel]);

  // Fetch date range when channel changes
  useEffect(() => {
    const fetchDateRange = async () => {
      if (filters.channel && filters.channel !== 'all') {
        try {
          const data = await getChannelDateRange(filters.channel);
          if (data.has_data) {
            setDateRange({
              min: data.min_date,
              max: data.max_date
            });
          } else {
            setDateRange({ min: null, max: null });
          }
        } catch (error) {
          console.error('Error fetching date range:', error);
          setDateRange({ min: null, max: null });
        }
      } else {
        setDateRange({ min: null, max: null });
      }
    };
    fetchDateRange();
  }, [filters.channel]);

  // Handle click outside dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target)) {
        setIsUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Search users when username filter changes
  useEffect(() => {
    const searchUsersDebounced = async () => {
      if (filters.username && filters.username.length >= 2) {
        try {
          const data = await searchUsers({ 
            query: filters.username, 
            channel: filters.channel !== 'all' ? filters.channel : undefined,
            limit: 8 
          });
          setUserSearchResults(data.users || []);
          setIsUserDropdownOpen(true);
        } catch (error) {
          console.error('Error searching users:', error);
        }
      } else {
        setUserSearchResults([]);
        setIsUserDropdownOpen(false);
      }
    };

    const timer = setTimeout(searchUsersDebounced, 300);
    return () => clearTimeout(timer);
  }, [filters.username, filters.channel]);

  // Filter channels based on search
  const filteredChannels = channels.filter(channel =>
    channel.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleChannelSelect = (channel) => {
    const newFilters = { 
      ...filters, 
      channel,
      // Reset other filters when changing channel
      sentiment: '',
      is_toxic: '',
      start_time: '',
      end_time: '',
      username: ''
    };
    setFilters(newFilters);
    setSearchTerm(channel === 'all' ? 'All Channels' : channel);
    setIsDropdownOpen(false);
    setUserSearchResults([]);
    setIsUserDropdownOpen(false);
    
    if (onChannelSelect) {
      onChannelSelect(channel);
    }
    if (onFilterChange) {
      onFilterChange(newFilters);
    }
  };

  const handleFilterChange = (field, value) => {
    const newFilters = { ...filters, [field]: value };
    setFilters(newFilters);
    if (onFilterChange) {
      onFilterChange(newFilters);
    }
  };

  const clearFilters = () => {
    const clearedFilters = {
      ...filters,
      sentiment: '',
      is_toxic: '',
      start_time: '',
      end_time: '',
      username: '',
    };
    setFilters(clearedFilters);
    setUserSearchResults([]);
    setIsUserDropdownOpen(false);
    if (onFilterChange) {
      onFilterChange(clearedFilters);
    }
  };

  // Check if any filter other than channel is active
  const hasActiveFilters = filters.sentiment || filters.is_toxic || filters.start_time || filters.end_time || filters.username;

  // Handle username selection from dropdown
  const handleUserSelect = (username) => {
    const newFilters = { ...filters, username };
    setFilters(newFilters);
    setIsUserDropdownOpen(false);
    if (onFilterChange) {
      onFilterChange(newFilters);
    }
  };
  
  // Check if "All" is selected
  const isAllSelected = filters.channel === 'all';

  // Format date for datetime-local input
  const formatDateForInput = (isoString) => {
    if (!isoString) return '';
    return isoString.slice(0, 16); // Get YYYY-MM-DDTHH:mm
  };

  return (
    <div className="filters-container">
      <div className="filters-header">
        <h3>Filters</h3>
        {hasActiveFilters && !isAllSelected && (
          <button className="clear-filters-btn" onClick={clearFilters}>
            Clear All
          </button>
        )}
      </div>
      
      <div className="filters-grid">
        {/* Channel Select with Search */}
        <div className="filter-group channel-filter" ref={dropdownRef}>
          <label>Channel</label>
          <div className="searchable-select">
            <input
              ref={inputRef}
              type="text"
              placeholder="Search channels..."
              value={isDropdownOpen ? searchTerm : (filters.channel === 'all' ? 'All Channels' : filters.channel || 'Select channel')}
              onChange={(e) => setSearchTerm(e.target.value)}
              onFocus={() => {
                setIsDropdownOpen(true);
                setSearchTerm('');
              }}
              className="channel-search-input"
            />
            <span className="dropdown-arrow">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
              </svg>
            </span>
            
            {isDropdownOpen && (
              <div className="channel-dropdown">
                <div 
                  className={`channel-option ${filters.channel === 'all' ? 'selected' : ''}`}
                  onClick={() => handleChannelSelect('all')}
                >
                  All Channels
                </div>
                {filteredChannels.map(channel => (
                  <div 
                    key={channel}
                    className={`channel-option ${filters.channel === channel ? 'selected' : ''}`}
                    onClick={() => handleChannelSelect(channel)}
                  >
                    #{channel}
                  </div>
                ))}
                {filteredChannels.length === 0 && searchTerm && (
                  <div className="channel-option no-results">No channels found</div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Other filters only shown when not "All" selected */}
        {!isAllSelected && (
          <>
            {/* Username Filter */}
            <div className="filter-group username-filter" ref={userDropdownRef}>
              <label>Username</label>
              <div className="username-search">
                <input
                  type="text"
                  placeholder="Search user..."
                  value={filters.username}
                  onChange={(e) => handleFilterChange('username', e.target.value)}
                  className="username-search-input"
                />
                {filters.username && (
                  <button 
                    className="clear-username-btn"
                    onClick={() => handleFilterChange('username', '')}
                  >
                    ×
                  </button>
                )}
                {isUserDropdownOpen && userSearchResults.length > 0 && (
                  <div className="username-dropdown">
                    {userSearchResults.map(user => (
                      <div 
                        key={user.username}
                        className="username-option"
                        onClick={() => handleUserSelect(user.username)}
                      >
                        <span className="user-name">{user.username}</span>
                        <span className="user-count">{user.message_count} msgs</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="filter-group">
              <label>Sentiment</label>
              <select
                value={filters.sentiment}
                onChange={(e) => handleFilterChange('sentiment', e.target.value)}
              >
                <option value="">All</option>
                <option value="POSITIVE">Positive</option>
                <option value="NEGATIVE">Negative</option>
                <option value="NEUTRAL">Neutral</option>
              </select>
            </div>

            <div className="filter-group">
              <label>Toxicity</label>
              <select
                value={filters.is_toxic}
                onChange={(e) => handleFilterChange('is_toxic', e.target.value)}
              >
                <option value="">All</option>
                <option value="true">Toxic</option>
                <option value="false">Non-Toxic</option>
              </select>
            </div>

            <div className="filter-group date-filter">
              <label>Start Date/Time</label>
              <input
                type="datetime-local"
                value={filters.start_time}
                onChange={(e) => handleFilterChange('start_time', e.target.value)}
                min={formatDateForInput(dateRange.min)}
                max={formatDateForInput(dateRange.max)}
                disabled={!dateRange.min}
              />
            </div>

            <div className="filter-group date-filter">
              <label>End Date/Time</label>
              <input
                type="datetime-local"
                value={filters.end_time}
                onChange={(e) => handleFilterChange('end_time', e.target.value)}
                min={formatDateForInput(dateRange.min)}
                max={formatDateForInput(dateRange.max)}
                disabled={!dateRange.min}
              />
            </div>
          </>
        )}
      </div>
      
      {isAllSelected && (
        <div className="all-channels-notice">
          Showing aggregate statistics for all channels. Select a specific channel to view detailed messages and time-series data.
        </div>
      )}
    </div>
  );
};

export default Filters;
