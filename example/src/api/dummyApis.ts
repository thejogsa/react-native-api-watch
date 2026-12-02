import { request } from './apiClient';

// TODO: replace with the dummy APIs you share. These are placeholders (jsonplaceholder.typicode.com).
const BASE = 'https://jsonplaceholder.typicode.com';

export const getPosts = () => request(`${BASE}/posts?_limit=3`);

export const createPost = () =>
  request(`${BASE}/posts`, {
    method: 'POST',
    headers: { Authorization: 'Bearer demo-token' }, // shows masking in the inspector
    body: { title: 'hello', body: 'world', userId: 1, password: 'secret' },
  });

export const getMissing = () => request(`${BASE}/posts/99999`); // 404, shows the error state
