export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
export const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/ws';

export const SENTIMENT_LABELS = {
  POSITIVE: 'POSITIVE',
  NEGATIVE: 'NEGATIVE',
  NEUTRAL: 'NEUTRAL',
};

export const SENTIMENT_COLORS = {
  POSITIVE: '#00d4aa',
  NEGATIVE: '#ff0000',
  NEUTRAL: '#efeff1',
};

export const TOXICITY_COLORS = {
  toxic: '#ff0000',
  non_toxic: '#00d4aa',
};

/**
 * Parse a timestamp string as UTC and convert to local time
 * Handles timestamps with or without 'Z' suffix
 */
export const parseUTCTimestamp = (timestamp) => {
  if (!timestamp) return new Date();
  // If timestamp doesn't end with Z or timezone offset, treat it as UTC
  const ts = String(timestamp);
  if (!ts.endsWith('Z') && !ts.match(/[+-]\d{2}:\d{2}$/)) {
    return new Date(ts + 'Z');
  }
  return new Date(ts);
};

/**
 * Format a UTC timestamp to local time string
 */
export const formatLocalTime = (timestamp, options = {}) => {
  const date = parseUTCTimestamp(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...options });
};

/**
 * Format a UTC timestamp to local date-time string
 */
export const formatLocalDateTime = (timestamp) => {
  const date = parseUTCTimestamp(timestamp);
  return date.toLocaleString();
};
