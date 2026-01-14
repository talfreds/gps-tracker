/**
 * useSession Hook
 * 
 * Hook for managing session data and history.
 * Provides:
 * - Load session by ID
 * - Load all sessions (history)
 * - Delete session
 * - Update session metadata (name, etc.)
 */

import { useCallback, useEffect, useState } from 'react';
import {
    deleteSession,
    loadAllSessions,
    loadSession,
    saveSession,
} from '../services/sessionService';
import {
    TrackingSession,
} from '../types';

export interface UseSessionReturn {
  // Current session data
  session: TrackingSession | null;
  
  // Session history
  sessions: TrackingSession[];
  
  // Loading state
  isLoading: boolean;
  
  // Actions
  loadSession: (sessionId: string) => Promise<void>;
  loadAllSessions: () => Promise<void>;
  deleteSession: (sessionId: string) => Promise<boolean>;
  updateSessionName: (sessionId: string, name: string) => Promise<boolean>;
}

/**
 * Hook for managing session data
 */
export function useSession(): UseSessionReturn {
  const [session, setSession] = useState<TrackingSession | null>(null);
  const [sessions, setSessions] = useState<TrackingSession[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  
  /**
   * Load a specific session
   */
  const loadSessionById = useCallback(async (sessionId: string): Promise<void> => {
    setIsLoading(true);
    try {
      const loadedSession = await loadSession(sessionId);
      setSession(loadedSession);
    } catch (error) {
      console.error('Error loading session:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);
  
  /**
   * Load all sessions (for history)
   */
  const loadAllSessionsList = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const allSessions = await loadAllSessions();
      setSessions(allSessions);
    } catch (error) {
      console.error('Error loading all sessions:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);
  
  /**
   * Delete a session
   */
  const deleteSessionById = useCallback(async (sessionId: string): Promise<boolean> => {
    try {
      const deleted = await deleteSession(sessionId);
      if (deleted) {
        // Reload sessions list
        await loadAllSessionsList();
        // Clear current session if it was deleted
        if (session?.id === sessionId) {
          setSession(null);
        }
      }
      return deleted;
    } catch (error) {
      console.error('Error deleting session:', error);
      return false;
    }
  }, [session, loadAllSessionsList]);
  
  /**
   * Update session name
   */
  const updateSessionName = useCallback(async (
    sessionId: string,
    name: string
  ): Promise<boolean> => {
    try {
      const loadedSession = await loadSession(sessionId);
      if (!loadedSession) {
        return false;
      }
      
      loadedSession.name = name;
      await saveSession(loadedSession);
      
      // Update local state
      if (session?.id === sessionId) {
        setSession(loadedSession);
      }
      
      // Reload sessions list to update name there too
      await loadAllSessionsList();
      
      return true;
    } catch (error) {
      console.error('Error updating session name:', error);
      return false;
    }
  }, [session, loadAllSessionsList]);
  
  // Load all sessions on mount
  useEffect(() => {
    loadAllSessionsList();
  }, [loadAllSessionsList]);
  
  return {
    session,
    sessions,
    isLoading,
    loadSession: loadSessionById,
    loadAllSessions: loadAllSessionsList,
    deleteSession: deleteSessionById,
    updateSessionName,
  };
}
