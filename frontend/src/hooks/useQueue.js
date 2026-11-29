import { useCallback, useEffect, useRef, useState } from 'react';
import queueService from '../services/queueService';
import { useAuth } from './useAuth';
import { useSocket } from './useSocket';

const INITIAL_STATS = {
  totalEntries: 0,
  totalWaiting: 0,
  totalCalled: 0,
  totalInProgress: 0,
  totalCompleted: 0,
  totalSkipped: 0,
  totalCancelled: 0,
  currentToken: null,
  currentEntry: null,
  lastToken: 0,
  queueStatus: 'not-started',
  yourPosition: null,
  yourToken: null,
  estimatedWait: null,
};

// Preserve richer populated fields (e.g. phone/email) cached from HTTP fetches
function mergeEntryDetails(previousEntries, incomingEntries) {
  if (!Array.isArray(incomingEntries)) return [];
  const prevById = new Map(previousEntries.map((item) => [String(item._id), item]));

  return incomingEntries.map((entry) => {
    const prev = prevById.get(String(entry._id));
    if (!prev) return entry;

    const mergedPatient =
      typeof prev.patientId === 'object' && typeof entry.patientId === 'object'
        ? { ...prev.patientId, ...entry.patientId }
        : entry.patientId;

    const mergedAppointment =
      typeof prev.appointmentId === 'object' && typeof entry.appointmentId === 'object'
        ? { ...prev.appointmentId, ...entry.appointmentId }
        : entry.appointmentId;

    return {
      ...prev,
      ...entry,
      patientId: mergedPatient,
      appointmentId: mergedAppointment,
    };
  });
}

export function useQueue(doctorId = null, options = {}) {
  const {
    autoFetch = true,
    statusFilter = null,
    mode = null,
    onPatientCalled,
    onNewCheckIn,
    onQueuePositionUpdate,
    onQueueClosed,
  } = options;

  const { user, doctorProfile } = useAuth();
  const { socket, isConnected, joinQueue, leaveQueue } = useSocket();

  const resolvedDoctorId =
    doctorId || (mode !== 'patient' && user?.role === 'doctor' ? doctorProfile?._id : null);
  const isPatientStatusMode =
    mode === 'patient' || (!resolvedDoctorId && user?.role === 'patient');

  const [queue, setQueue] = useState(null);
  const [doctor, setDoctor] = useState(null);
  const [entries, setEntries] = useState([]);
  const [stats, setStats] = useState(INITIAL_STATS);
  const [myStatus, setMyStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  const callbacksRef = useRef({
    onPatientCalled,
    onNewCheckIn,
    onQueuePositionUpdate,
    onQueueClosed,
  });
  callbacksRef.current = {
    onPatientCalled,
    onNewCheckIn,
    onQueuePositionUpdate,
    onQueueClosed,
  };

  const activeRoomDoctorId = resolvedDoctorId || myStatus?.doctor?._id || null;

  const fetchQueue = useCallback(
    async (targetDoctorId = resolvedDoctorId) => {
      if (!targetDoctorId) return null;
      setLoading(true);
      setError(null);

      try {
        const params = statusFilter ? { status: statusFilter } : {};
        const response = await queueService.getDoctorQueue(targetDoctorId, params);
        const data = response?.data || {};

        setQueue(data.queue || null);
        setDoctor(data.doctor || null);
        setEntries(Array.isArray(data.entries) ? data.entries : []);
        setStats((prev) => ({ ...prev, ...(data.stats || {}) }));
        return data;
      } catch (err) {
        setError(err.message || 'Failed to load queue');
        return null;
      } finally {
        setLoading(false);
      }
    },
    [resolvedDoctorId, statusFilter]
  );

  const fetchMyStatus = useCallback(async () => {
    if (user?.role !== 'patient') return null;
    setLoading(true);
    setError(null);

    try {
      const params = resolvedDoctorId ? { doctorId: resolvedDoctorId } : {};
      const response = await queueService.getQueueStatus(params);
      const data = response?.data || null;
      setMyStatus(data);
      if (data) {
        setDoctor(data.doctor || null);
        setStats((prev) => ({
          ...prev,
          currentToken: data.currentToken ?? prev.currentToken,
          queueStatus: data.queueStatus ?? prev.queueStatus,
          yourPosition: data.position ?? null,
          yourToken: data.tokenNumber ?? null,
          estimatedWait: data.estimatedWait ?? null,
        }));
      }
      return data;
    } catch (err) {
      // Absence of a check-in today is an empty state rather than a hard failure
      if (err.response?.status === 404) {
        setMyStatus(null);
        return null;
      }
      setError(err.message || 'Failed to load your queue status');
      return null;
    } finally {
      setLoading(false);
    }
  }, [user?.role, resolvedDoctorId]);

  const refresh = useCallback(() => {
    if (isPatientStatusMode) {
      return fetchMyStatus();
    }
    return fetchQueue();
  }, [isPatientStatusMode, fetchMyStatus, fetchQueue]);

  useEffect(() => {
    if (!autoFetch) return;
    if (isPatientStatusMode) {
      fetchMyStatus();
    } else if (resolvedDoctorId) {
      fetchQueue(resolvedDoctorId);
    }
  }, [autoFetch, isPatientStatusMode, resolvedDoctorId, fetchMyStatus, fetchQueue]);

  // Join the doctor's queue room whenever connected and subscribe to live events
  useEffect(() => {
    if (!socket || !activeRoomDoctorId) return undefined;

    if (isConnected) {
      joinQueue(activeRoomDoctorId);
    }

    const handleQueueUpdated = (payload) => {
      if (!payload || (payload.doctorId && String(payload.doctorId) !== String(activeRoomDoctorId))) {
        return;
      }

      setQueue((prev) => ({
        ...(prev || {}),
        _id: payload.queueId || prev?._id,
        doctorId: payload.doctorId || prev?.doctorId,
        queueDate: payload.queueDate || prev?.queueDate,
        status: payload.queueStatus || prev?.status,
        lastToken: payload.lastToken ?? prev?.lastToken,
        currentEntryId: payload.currentEntryId ?? prev?.currentEntryId,
      }));

      if (payload.stats) {
        setStats((prev) => ({ ...prev, ...payload.stats }));
      }

      if (Array.isArray(payload.entries)) {
        setEntries((prev) => {
          const merged = mergeEntryDetails(prev, payload.entries);
          return statusFilter
            ? merged.filter((entry) => entry.status === statusFilter)
            : merged;
        });
      }

      if (isPatientStatusMode) {
        fetchMyStatus();
      }
    };

    const handlePatientCalled = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(activeRoomDoctorId)) {
        return;
      }
      callbacksRef.current.onPatientCalled?.(payload);
    };

    const handleNewCheckIn = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(activeRoomDoctorId)) {
        return;
      }
      callbacksRef.current.onNewCheckIn?.(payload);
    };

    const handlePositionUpdate = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(activeRoomDoctorId)) {
        return;
      }

      setStats((prev) => ({
        ...prev,
        currentToken: payload.currentToken ?? prev.currentToken,
        yourPosition: payload.position ?? prev.yourPosition,
        yourToken: payload.tokenNumber ?? prev.yourToken,
        estimatedWait: payload.estimatedWait ?? prev.estimatedWait,
      }));

      setMyStatus((prev) =>
        prev
          ? {
              ...prev,
              position: payload.position ?? prev.position,
              totalAhead: payload.totalAhead ?? prev.totalAhead,
              estimatedWait: payload.estimatedWait ?? prev.estimatedWait,
              currentToken: payload.currentToken ?? prev.currentToken,
              status: payload.status ?? prev.status,
              tokenNumber: payload.tokenNumber ?? prev.tokenNumber,
            }
          : prev
      );

      callbacksRef.current.onQueuePositionUpdate?.(payload);
    };

    const handleQueueClosed = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(activeRoomDoctorId)) {
        return;
      }
      setQueue((prev) => (prev ? { ...prev, status: 'closed' } : prev));
      setStats((prev) => ({ ...prev, queueStatus: 'closed' }));
      setMyStatus((prev) => (prev ? { ...prev, queueStatus: 'closed' } : prev));
      callbacksRef.current.onQueueClosed?.(payload);
    };

    socket.on('queue:updated', handleQueueUpdated);
    socket.on('queue:patientCalled', handlePatientCalled);
    socket.on('queue:newCheckIn', handleNewCheckIn);
    socket.on('queue:positionUpdate', handlePositionUpdate);
    socket.on('queue:closed', handleQueueClosed);

    return () => {
      socket.off('queue:updated', handleQueueUpdated);
      socket.off('queue:patientCalled', handlePatientCalled);
      socket.off('queue:newCheckIn', handleNewCheckIn);
      socket.off('queue:positionUpdate', handlePositionUpdate);
      socket.off('queue:closed', handleQueueClosed);
      leaveQueue(activeRoomDoctorId);
    };
  }, [
    socket,
    isConnected,
    activeRoomDoctorId,
    statusFilter,
    isPatientStatusMode,
    joinQueue,
    leaveQueue,
    fetchMyStatus,
  ]);

  const runQueueAction = useCallback(async (actionFn) => {
    setActionLoading(true);
    setError(null);
    try {
      return await actionFn();
    } catch (err) {
      setError(err.message || 'Queue operation failed');
      throw err;
    } finally {
      setActionLoading(false);
    }
  }, []);

  const checkIn = useCallback(
    (appointmentId) => runQueueAction(() => queueService.checkIn(appointmentId)),
    [runQueueAction]
  );

  const callNext = useCallback(
    (targetDoctorId = resolvedDoctorId) =>
      runQueueAction(() => queueService.callNext(targetDoctorId)),
    [runQueueAction, resolvedDoctorId]
  );

  const startConsultation = useCallback(
    (entryId) => runQueueAction(() => queueService.startConsultation(entryId)),
    [runQueueAction]
  );

  const completeConsultation = useCallback(
    (entryId, notes) =>
      runQueueAction(() => queueService.completeConsultation(entryId, notes)),
    [runQueueAction]
  );

  const skipPatient = useCallback(
    (entryId) => runQueueAction(() => queueService.skipPatient(entryId)),
    [runQueueAction]
  );

  const closeQueue = useCallback(
    (targetDoctorId = resolvedDoctorId) =>
      runQueueAction(() => queueService.closeQueue(targetDoctorId)),
    [runQueueAction, resolvedDoctorId]
  );

  return {
    queue,
    doctor,
    entries,
    stats,
    myStatus,
    loading,
    actionLoading,
    error,
    isConnected,
    fetchQueue,
    fetchMyStatus,
    refresh,
    checkIn,
    callNext,
    startConsultation,
    completeConsultation,
    skipPatient,
    closeQueue,
  };
}

export default useQueue;
