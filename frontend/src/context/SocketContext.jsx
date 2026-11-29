import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth';

export const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || '/';
const STAFF_ROLES = ['admin', 'doctor', 'receptionist'];
const FATAL_SOCKET_AUTH_CODES = new Set([
  'TOKEN_EXPIRED',
  'INVALID_TOKEN',
  'USER_NOT_FOUND',
  'ACCOUNT_DEACTIVATED',
]);

export function SocketProvider({ children }) {
  const { user, token, isAuthenticated, logout } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      setIsConnected(false);
      setConnectionError(null);
      setReconnectAttempt(0);
      return undefined;
    }

    const socketInstance = io(SOCKET_URL, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    socketRef.current = socketInstance;
    setSocket(socketInstance);

    const handleConnect = () => {
      setIsConnected(true);
      setConnectionError(null);
      setReconnectAttempt(0);

      // Subscribe staff clients to their role dashboard room on every connect/reconnect
      if (user?.role && STAFF_ROLES.includes(user.role)) {
        socketInstance.emit('joinDashboard');
      }
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    const handleConnectError = (err) => {
      setIsConnected(false);
      setConnectionError(err?.message || 'Unable to connect to real-time updates');

      const errorCode = err?.data?.code;
      if (errorCode && FATAL_SOCKET_AUTH_CODES.has(errorCode)) {
        socketInstance.io.opts.reconnection = false;
        socketInstance.disconnect();
        logout();
      }
    };

    const handleReconnectAttempt = (attempt) => {
      setReconnectAttempt(attempt);
    };

    const handleReconnectFailed = () => {
      setConnectionError('Real-time connection lost. Please refresh the page.');
    };

    socketInstance.on('connect', handleConnect);
    socketInstance.on('disconnect', handleDisconnect);
    socketInstance.on('connect_error', handleConnectError);
    socketInstance.io.on('reconnect_attempt', handleReconnectAttempt);
    socketInstance.io.on('reconnect_failed', handleReconnectFailed);

    return () => {
      socketInstance.off('connect', handleConnect);
      socketInstance.off('disconnect', handleDisconnect);
      socketInstance.off('connect_error', handleConnectError);
      socketInstance.io.off('reconnect_attempt', handleReconnectAttempt);
      socketInstance.io.off('reconnect_failed', handleReconnectFailed);
      socketInstance.disconnect();

      if (socketRef.current === socketInstance) {
        socketRef.current = null;
      }
      setSocket(null);
      setIsConnected(false);
    };
  }, [isAuthenticated, token, user?.role, logout]);

  const joinQueue = useCallback((doctorId, ack) => {
    if (!socketRef.current || !doctorId) return;
    socketRef.current.emit('joinQueue', { doctorId }, ack);
  }, []);

  const leaveQueue = useCallback((doctorId, ack) => {
    if (!socketRef.current || !doctorId) return;
    socketRef.current.emit('leaveQueue', { doctorId }, ack);
  }, []);

  const joinDashboard = useCallback((ack) => {
    if (!socketRef.current) return;
    socketRef.current.emit('joinDashboard', {}, ack);
  }, []);

  const value = useMemo(
    () => ({
      socket,
      isConnected,
      connected: isConnected,
      connectionError,
      reconnectAttempt,
      joinQueue,
      leaveQueue,
      joinDashboard,
    }),
    [
      socket,
      isConnected,
      connectionError,
      reconnectAttempt,
      joinQueue,
      leaveQueue,
      joinDashboard,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
