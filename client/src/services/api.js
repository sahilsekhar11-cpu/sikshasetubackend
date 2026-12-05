import axios from 'axios';
import { supabase } from '../lib/supabase';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 90000,
});

api.interceptors.request.use(async (config) => {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export const apiService = {
  getHealth: () => api.get('/health').then((r) => r.data),
  registerStudent: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  getMe: () => api.get('/students/me').then((r) => r.data),
  updateMe: (payload) => api.put('/students/me', payload).then((r) => r.data),

  listGoals: () => api.get('/learning').then((r) => r.data),
  startLearning: (payload) => api.post('/learning/start', payload).then((r) => r.data),
  getGoal: (id) => api.get(`/learning/${id}`).then((r) => r.data),
  getGoalStatus: (id) => api.get(`/learning/${id}/status`).then((r) => r.data),
  getGoalLogs: (id) => api.get(`/learning/${id}/logs`).then((r) => r.data),
  getGoalResources: (id) => api.get(`/learning/${id}/resources`).then((r) => r.data),
  getGoalRoadmap: (id) => api.get(`/learning/${id}/roadmap`).then((r) => r.data),
  toggleRoadmapTask: (id, payload) =>
    api.patch(`/learning/${id}/roadmap/task`, payload).then((r) => r.data),
  createPracticeQuiz: (id) =>
    api.post(`/learning/${id}/practice-quiz`).then((r) => r.data),
  cancelGoal: (id) => api.post(`/learning/${id}/cancel`).then((r) => r.data),

  getAssessment: (id) => api.get(`/assessment/${id}`).then((r) => r.data),
  submitAssessment: (id, payload) =>
    api.post(`/assessment/${id}/submit`, payload).then((r) => r.data),

  getProgress: () => api.get('/progress').then((r) => r.data),

  listAutomations: () => api.get('/automations').then((r) => r.data),
  createAutomation: (payload) => api.post('/automations', payload).then((r) => r.data),
  sendAutomationNow: (id) => api.post(`/automations/${id}/send-now`).then((r) => r.data),
  cancelAutomation: (id) => api.patch(`/automations/${id}/cancel`).then((r) => r.data),
  deleteAutomation: (id) => api.delete(`/automations/${id}`).then((r) => r.data),
};
