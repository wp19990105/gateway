import axios from 'axios';

const api = axios.create({
  baseURL: '/api/admin',
});

export const getUpstreams = () => api.get('/upstreams');
export const createUpstream = (data) => api.post('/upstreams', data);
export const updateUpstream = (id, data) => api.put(`/upstreams/${id}`, data);
export const deleteUpstream = (id) => api.delete(`/upstreams/${id}`);

export const getInstances = () => api.get('/instances');
export const createInstance = (data) => api.post('/instances', data);
export const updateInstance = (id, data) => api.put(`/instances/${id}`, data);
export const deleteInstance = (id) => api.delete(`/instances/${id}`);

export const getLogs = (params) => api.get('/logs', { params });