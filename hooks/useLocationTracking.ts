/**
 * useLocationTracking Hook
 *
 * Main hook for managing GPS tracking.
 * Provides:
 * - Start/stop tracking
 * - Current tracking state
 * - Recorded points
 * - Segments
 * - Callbacks for UI updates
 *
 * This hook coordinates between:
 * - TrackingService (GPS tracking logic)
 * - SessionService (session persistence)
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addPointToCurrentSession,
  createSession,
  loadCurrentSession,
  pauseSession,
  resumeSession,
  saveSession,
  stopSession,
} from "../services/sessionService";
import { TrackingService, getTrackingService } from "../services/trackingService";
import { MovementSegment, TrackingPoint, TrackingSession } from "../types";

export interface UseLocationTrackingReturn {
  // State
  isTracking: boolean;
  isPaused: boolean;
  currentSession: TrackingSession | null;
  points: TrackingPoint[];
  segments: MovementSegment[];

  // Actions
  startTracking: () => Promise<boolean>;
  stopTracking: () => Promise<void>;
  pauseTracking: () => Promise<void>;
  resumeTracking: () => Promise<void>;

  // Loading state
  isLoading: boolean;
}

/**
 * Hook for managing location tracking
 */
export function useLocationTracking(): UseLocationTrackingReturn {
  const [isTracking, setIsTracking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentSession, setCurrentSession] = useState<TrackingSession | null>(null);
  const [points, setPoints] = useState<TrackingPoint[]>([]);
  const [segments, setSegments] = useState<MovementSegment[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const trackingServiceRef = useRef<TrackingService | null>(null);
  const pointsRef = useRef<TrackingPoint[]>([]);

  // Initialize tracking service
  useEffect(() => {
    if (!trackingServiceRef.current) {
      trackingServiceRef.current = getTrackingService();

      // Set up callbacks
      trackingServiceRef.current.setCallbacks({
        onPointRecorded: (point: TrackingPoint) => {
          // Add to local state
          pointsRef.current = [...pointsRef.current, point];
          setPoints([...pointsRef.current]);

          // Add to session
          if (currentSession && currentSession.isActive && !isPaused) {
            addPointToCurrentSession(point);
          }
        },
        onSegmentCreated: (newSegments: MovementSegment[]) => {
          setSegments(newSegments);
        },
        onTrackingStateChanged: (tracking: boolean) => {
          setIsTracking(tracking);
        },
      });
    }

    // Load current session on mount
    loadCurrentSession().then((session) => {
      if (session && session.isActive) {
        setCurrentSession(session);
        setPoints(session.points);
        setSegments(session.segments);
        setIsPaused(session.isPaused);
      }
    });
  }, []);

  /**
   * Start tracking
   */
  const startTracking = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);

    try {
      // Create new session
      const session = createSession();
      await saveSession(session);
      setCurrentSession(session);
      setPoints([]);
      setSegments([]);
      pointsRef.current = [];
      setIsPaused(false);

      // Start tracking service
      const started = await trackingServiceRef.current?.startTracking(false);

      if (started) {
        setIsTracking(true);
        setIsLoading(false);
        return true;
      } else {
        setIsLoading(false);
        return false;
      }
    } catch (error) {
      console.error("Error starting tracking:", error);
      setIsLoading(false);
      return false;
    }
  }, []);

  /**
   * Stop tracking
   */
  const stopTracking = useCallback(async (): Promise<void> => {
    setIsLoading(true);

    try {
      // Stop tracking service
      await trackingServiceRef.current?.stopTracking();

      // Get final segments
      const finalSegments = trackingServiceRef.current?.getSegments() || [];
      setSegments(finalSegments);

      // Stop session
      if (currentSession) {
        const stoppedSession = await stopSession(currentSession.id);
        if (stoppedSession) {
          setCurrentSession(stoppedSession);
          setPoints(stoppedSession.points);
          setSegments(stoppedSession.segments);
        }
      }

      // Clear tracking service points
      trackingServiceRef.current?.clearPoints();
      pointsRef.current = [];

      setIsTracking(false);
      setIsPaused(false);
      setIsLoading(false);
    } catch (error) {
      console.error("Error stopping tracking:", error);
      setIsLoading(false);
    }
  }, [currentSession]);

  /**
   * Pause tracking
   */
  const pauseTracking = useCallback(async (): Promise<void> => {
    if (!currentSession) {
      return;
    }

    try {
      await pauseSession(currentSession.id);
      setIsPaused(true);

      // Note: We don't stop the tracking service, just mark as paused
      // This allows us to resume without losing GPS lock
    } catch (error) {
      console.error("Error pausing tracking:", error);
    }
  }, [currentSession]);

  /**
   * Resume tracking
   */
  const resumeTracking = useCallback(async (): Promise<void> => {
    if (!currentSession) {
      return;
    }

    try {
      await resumeSession(currentSession.id);
      setIsPaused(false);
    } catch (error) {
      console.error("Error resuming tracking:", error);
    }
  }, [currentSession]);

  return {
    isTracking,
    isPaused,
    currentSession,
    points,
    segments,
    startTracking,
    stopTracking,
    pauseTracking,
    resumeTracking,
    isLoading,
  };
}
