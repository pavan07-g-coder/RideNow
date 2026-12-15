import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('ridenow_token') || '');
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async () => {
    if (!localStorage.getItem('ridenow_token')) return;
    try {
      const { data } = await api.get('/riders/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore on unauthenticated transitions
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const stored = localStorage.getItem('ridenow_token');
    if (!stored) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      await fetchNotifications();
      return data.user;
    } catch {
      localStorage.removeItem('ridenow_token');
      setToken('');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [fetchNotifications]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    if (!token || !user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const s = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('notification:new', (notif) => {
      setNotifications((prev) => [notif, ...prev].slice(0, 40));
      setUnreadCount((c) => c + 1);
    });

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [token, user?._id]);

  const setSession = useCallback(
    (newToken, newUser) => {
      localStorage.setItem('ridenow_token', newToken);
      setToken(newToken);
      setUser(newUser);
      fetchNotifications();
    },
    [fetchNotifications]
  );

  const login = async (identifier, password) => {
    const { data } = await api.post('/auth/login', { identifier, password });
    setSession(data.token, data.user);
    return data.user;
  };

  const registerRider = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    setSession(data.token, data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('ridenow_token');
    setToken('');
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    if (socket) socket.disconnect();
  };

  const markNotificationsRead = async (notificationId) => {
    try {
      await api.put('/riders/notifications/read', notificationId ? { notificationId } : {});
      if (notificationId) {
        setNotifications((prev) => prev.map((n) => (n._id === notificationId ? { ...n, isRead: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } else {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch {
      // ignore
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        socket,
        notifications,
        unreadCount,
        login,
        registerRider,
        setSession,
        logout,
        refreshMe,
        fetchNotifications,
        markNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
