import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const getMessages = async (params = {}) => {
  const response = await api.get('/api/messages', { params });
  return response.data;
};

export const getStatistics = async (params = {}) => {
  const response = await api.get('/api/statistics', { params });
  return response.data;
};

export const getTrends = async (params = {}) => {
  const response = await api.get('/api/trends', { params });
  return response.data;
};

export const healthCheck = async () => {
  const response = await api.get('/api/health');
  return response.data;
};

// Connection control endpoints
export const getConnectionStatus = async () => {
  const response = await api.get('/api/connection/status');
  return response.data;
};

export const connectToTwitch = async (channels) => {
  const response = await api.post('/api/connection/connect', { channels });
  return response.data;
};

export const disconnectFromTwitch = async () => {
  const response = await api.post('/api/connection/disconnect');
  return response.data;
};

// Database and channel endpoints
export const getDatabaseStatus = async () => {
  const response = await api.get('/api/database/status');
  return response.data;
};

export const getChannelsList = async () => {
  const response = await api.get('/api/channels/list');
  return response.data;
};

export const getChannelDateRange = async (channel) => {
  const response = await api.get(`/api/channels/${channel}/date-range`);
  return response.data;
};

// Latency analysis endpoints
export const getLatencyStats = async () => {
  const response = await api.get('/api/latency/stats');
  return response.data;
};

export const getLatencyHistory = async (limit = 500) => {
  const response = await api.get('/api/latency/history', { params: { limit } });
  return response.data;
};

export const getLatencyDistribution = async (bins = 20) => {
  const response = await api.get('/api/latency/distribution', { params: { bins } });
  return response.data;
};

export const exportLatencyData = async () => {
  const response = await api.post('/api/latency/export');
  return response.data;
};

// Advanced charts endpoints
export const getMessageVolume = async (params = {}) => {
  const response = await api.get('/api/charts/message-volume', { params });
  return response.data;
};

export const getToxicityCategories = async (params = {}) => {
  const response = await api.get('/api/charts/toxicity-categories', { params });
  return response.data;
};

export const getCurrentSentiment = async (params = {}) => {
  const response = await api.get('/api/charts/current-sentiment', { params });
  return response.data;
};

// User Analytics endpoints
export const searchUsers = async (params = {}) => {
  const response = await api.get('/api/users/search', { params });
  return response.data;
};

export const getUserLeaderboard = async (category = 'active', params = {}) => {
  const response = await api.get('/api/users/leaderboard', { params: { category, ...params } });
  return response.data;
};

export const getUserProfile = async (username, params = {}) => {
  const response = await api.get(`/api/users/${encodeURIComponent(username)}/profile`, { params });
  return response.data;
};

export const getUserMessages = async (username, params = {}) => {
  const response = await api.get(`/api/users/${encodeURIComponent(username)}/messages`, { params });
  return response.data;
};

export const getUserTrends = async (username, params = {}) => {
  const response = await api.get(`/api/users/${encodeURIComponent(username)}/trends`, { params });
  return response.data;
};

export const compareUsers = async (user1, user2, params = {}) => {
  const response = await api.get('/api/users/compare', { params: { user1, user2, ...params } });
  return response.data;
};

export const getRepeatOffenders = async (params = {}) => {
  const response = await api.get('/api/users/repeat-offenders', { params });
  return response.data;
};
