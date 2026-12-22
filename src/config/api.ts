import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const DEFAULT_API_BASE_URL = 'https://restopilot-backend-production-cf5e.up.railway.app/api/v1';
export const TOKEN_STORAGE_KEY = 'restopilot_owner_access_token';
export const USER_STORAGE_KEY = 'restopilot_owner_user';
export const API_URL_STORAGE_KEY = 'restopilot_owner_api_url';

let cachedBaseUrl = DEFAULT_API_BASE_URL;
let cachedToken: string | null = null;

export async function loadApiConfig(): Promise<{ baseUrl: string; token: string | null }> {
  try {
    const [storedUrl, storedToken] = await Promise.all([
      AsyncStorage.getItem(API_URL_STORAGE_KEY),
      AsyncStorage.getItem(TOKEN_STORAGE_KEY),
    ]);
    if (storedUrl && storedUrl.trim()) {
      cachedBaseUrl = storedUrl.trim().replace(/\/+$/, '');
    }
    cachedToken = storedToken;
  } catch {}
  return { baseUrl: cachedBaseUrl, token: cachedToken };
}

export function getApiBaseUrl(): string {
  return cachedBaseUrl;
}

export function getSocketBaseUrl(): string {
  return cachedBaseUrl.replace(/\/api\/v1\/?$/, '');
}

export function getAccessToken(): string | null {
  return cachedToken;
}

export async function setAccessToken(token: string | null): Promise<void> {
  cachedToken = token;
  if (token) {
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const clean = (url || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '');
  cachedBaseUrl = clean;
  api.defaults.baseURL = clean;
  await AsyncStorage.setItem(API_URL_STORAGE_KEY, clean);
  return clean;
}

export const api = axios.create({
  baseURL: DEFAULT_API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(async (config) => {
  config.baseURL = cachedBaseUrl;
  if (!cachedToken) {
    try {
      cachedToken = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {}
  }
  if (cachedToken) {
    config.headers.Authorization = `Bearer ${cachedToken}`;
  }
  return config;
});
