import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import * as Notifications from 'expo-notifications';
import {
  api,
  getSocketBaseUrl,
  loadApiConfig,
  setAccessToken,
  USER_STORAGE_KEY,
} from '../config/api';
import {
  registerForPushNotificationsAsync,
  triggerLocalShiftNotification,
} from '../services/notifications';

interface AuthContextValue {
  user: any | null;
  restaurant: any | null;
  branches: any[];
  loading: boolean;
  unreadCount: number;
  liveRefreshTick: number;
  pendingNotificationId: string | null;
  clearPendingNotificationId: () => void;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  switchBranch: (branchId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any | null>(null);
  const [restaurant, setRestaurant] = useState<any | null>(null);
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveRefreshTick, setLiveRefreshTick] = useState(0);
  const [pendingNotificationId, setPendingNotificationId] = useState<string | null>(null);
  const expoPushTokenRef = useRef<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const loadBranchesAndUnread = async () => {
    try {
      const [branchRes, notifRes] = await Promise.all([
        api.get('/restaurants/branches').catch(() => null),
        api.get('/notifications/owner/list?limit=1').catch(() => null),
      ]);
      if (branchRes?.data?.data) {
        setBranches(branchRes.data.data);
      }
      if (notifRes?.data?.data?.unreadCount !== undefined) {
        setUnreadCount(notifRes.data.data.unreadCount);
      }
    } catch {}
  };

  const connectSocket = (token: string) => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    try {
      const sock = io(getSocketBaseUrl(), {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
      });

      sock.on('owner_shift_notification', (payload: any) => {
        setUnreadCount((c) => c + 1);
        setLiveRefreshTick((t) => t + 1);
        if (payload?.title) {
          triggerLocalShiftNotification(
            payload.title,
            payload.shortSummary || 'New shift sales & stock report arrived.',
            { notificationId: payload._id }
          );
        }
      });

      const triggerLiveSync = () => setLiveRefreshTick((t) => t + 1);
      sock.on('drinks_stock_updated', triggerLiveSync);
      sock.on('inventory_stock_updated', triggerLiveSync);
      sock.on('bill_generated', triggerLiveSync);
      sock.on('order_updated', triggerLiveSync);
      sock.on('order_deleted', triggerLiveSync);

      socketRef.current = sock;
    } catch {}
  };

  const setupAuthenticatedSession = async (token: string, userData: any) => {
    setUser(userData);
    setRestaurant(userData?.restaurant || null);
    await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));

    connectSocket(token);
    loadBranchesAndUnread();
    registerForPushNotificationsAsync().then((pushTok) => {
      if (pushTok) expoPushTokenRef.current = pushTok;
    });
  };

  const refreshProfile = async () => {
    const res = await api.get('/auth/me');
    const freshUser = res.data?.data?.user;
    if (freshUser) {
      setUser(freshUser);
      setRestaurant(freshUser.restaurant || null);
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(freshUser));
      await loadBranchesAndUnread();
    }
  };

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      try {
        const { token } = await loadApiConfig();
        if (token) {
          const cachedUserRaw = await AsyncStorage.getItem(USER_STORAGE_KEY);
          if (cachedUserRaw && mounted) {
            try {
              const parsed = JSON.parse(cachedUserRaw);
              setUser(parsed);
              setRestaurant(parsed?.restaurant || null);
            } catch {}
          }

          try {
            const res = await api.get('/auth/me');
            const freshUser = res.data?.data?.user;
            if (mounted && freshUser) {
              await setupAuthenticatedSession(token, freshUser);
            }
          } catch (err: any) {
            if (err?.response?.status === 401) {
              await setAccessToken(null);
              await AsyncStorage.removeItem(USER_STORAGE_KEY);
              if (mounted) {
                setUser(null);
                setRestaurant(null);
              }
            }
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    bootstrap();

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const notifId = response?.notification?.request?.content?.data?.notificationId;
      if (typeof notifId === 'string') {
        setPendingNotificationId(notifId);
      }
    });

    return () => {
      mounted = false;
      sub.remove();
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', {
      email: email.trim().toLowerCase(),
      password,
    });
    const { user: loggedInUser, accessToken } = res.data.data;
    await setAccessToken(accessToken);
    await setupAuthenticatedSession(accessToken, loggedInUser);
  };

  const switchBranch = async (branchId: string) => {
    const res = await api.post('/auth/switch-branch', { branchId });
    const { user: updatedUser, accessToken } = res.data.data;
    await setAccessToken(accessToken);
    await setupAuthenticatedSession(accessToken, updatedUser);
  };

  const logout = async () => {
    try {
      if (expoPushTokenRef.current) {
        await api.post('/notifications/owner/unregister-device', {
          expoPushToken: expoPushTokenRef.current,
        });
      }
    } catch {}

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    await setAccessToken(null);
    await AsyncStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
    setRestaurant(null);
    setBranches([]);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        restaurant,
        branches,
        loading,
        unreadCount,
        liveRefreshTick,
        pendingNotificationId,
        clearPendingNotificationId: () => setPendingNotificationId(null),
        setUnreadCount,
        login,
        logout,
        refreshProfile,
        switchBranch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
