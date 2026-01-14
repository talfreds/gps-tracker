/**
 * Session Service
 * 
 * Manages tracking sessions including:
 * - Creating, starting, stopping sessions
 * - Persisting sessions to local storage
 * - Loading session history
 * - Computing session statistics
 * 
 * PERSISTENCE STRATEGY:
 * 
 * We use AsyncStorage for simplicity, but for production with many sessions,
 * consider migrating to SQLite (expo-sqlite) for better performance.
 * 
 * Storage format:
 * - Sessions are stored as JSON in AsyncStorage
 * - Key: "session:{sessionId}"
 * - Session list: "sessions:list" (array of session IDs)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    DEFAULT_TRACKING_CONFIG,
    TrackingPoint,
    TrackingSession
} from '../types';
import { segmentMovement, updateMovementClassification } from '../utils/movementClassification';
import { calculateSessionStatistics } from '../utils/statistics';

const SESSION_STORAGE_PREFIX = 'session:';
const SESSIONS_LIST_KEY = 'sessions:list';
const CURRENT_SESSION_KEY = 'current:session';

/**
 * Generate a unique session ID
 */
function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create a new tracking session
 */
export function createSession(name?: string): TrackingSession {
  const id = generateSessionId();
  const now = Date.now();
  
  return {
    id,
    name: name || `Session ${new Date(now).toLocaleString()}`,
    startTime: now,
    endTime: null,
    isActive: true,
    isPaused: false,
    points: [],
    segments: [],
    totalDistance: 0,
    totalElevationGain: 0,
    totalElevationLoss: 0,
    maxSpeed: 0,
    movingTime: 0,
    stoppedTime: 0,
    numberOfDescents: 0,
    averageSpeed: 0,
  };
}

/**
 * Save session to storage
 */
export async function saveSession(session: TrackingSession): Promise<void> {
  try {
    // Save session data
    await AsyncStorage.setItem(
      `${SESSION_STORAGE_PREFIX}${session.id}`,
      JSON.stringify(session)
    );
    
    // Update sessions list
    const sessionsList = await getSessionsList();
    if (!sessionsList.includes(session.id)) {
      sessionsList.push(session.id);
      await AsyncStorage.setItem(SESSIONS_LIST_KEY, JSON.stringify(sessionsList));
    }
    
    // If this is the current session, save it
    if (session.isActive) {
      await AsyncStorage.setItem(CURRENT_SESSION_KEY, session.id);
    }
  } catch (error) {
    console.error('Error saving session:', error);
    throw error;
  }
}

/**
 * Load session from storage
 */
export async function loadSession(sessionId: string): Promise<TrackingSession | null> {
  try {
    const data = await AsyncStorage.getItem(`${SESSION_STORAGE_PREFIX}${sessionId}`);
    if (!data) {
      return null;
    }
    
    return JSON.parse(data) as TrackingSession;
  } catch (error) {
    console.error('Error loading session:', error);
    return null;
  }
}

/**
 * Get current active session ID
 */
export async function getCurrentSessionId(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(CURRENT_SESSION_KEY);
  } catch (error) {
    console.error('Error getting current session ID:', error);
    return null;
  }
}

/**
 * Load current active session
 */
export async function loadCurrentSession(): Promise<TrackingSession | null> {
  const sessionId = await getCurrentSessionId();
  if (!sessionId) {
    return null;
  }
  
  return loadSession(sessionId);
}

/**
 * Get list of all session IDs
 */
export async function getSessionsList(): Promise<string[]> {
  try {
    const data = await AsyncStorage.getItem(SESSIONS_LIST_KEY);
    if (!data) {
      return [];
    }
    
    return JSON.parse(data) as string[];
  } catch (error) {
    console.error('Error getting sessions list:', error);
    return [];
  }
}

/**
 * Load all sessions (for history view)
 * Returns sessions sorted by start time (newest first)
 */
export async function loadAllSessions(): Promise<TrackingSession[]> {
  try {
    const sessionIds = await getSessionsList();
    const sessions = await Promise.all(
      sessionIds.map((id) => loadSession(id))
    );
    
    // Filter out nulls and sort by start time (newest first)
    return sessions
      .filter((s): s is TrackingSession => s !== null)
      .sort((a, b) => b.startTime - a.startTime);
  } catch (error) {
    console.error('Error loading all sessions:', error);
    return [];
  }
}

/**
 * Update session with new points
 * 
 * This is called periodically as new GPS points are recorded.
 * It updates the session's points array and recalculates statistics.
 */
export async function updateSessionWithPoints(
  sessionId: string,
  points: TrackingPoint[]
): Promise<TrackingSession | null> {
  try {
    const session = await loadSession(sessionId);
    if (!session) {
      return null;
    }
    
    // Update points
    session.points = points;
    
    // Update movement classification for all points
    const updatedPoints = updateMovementClassification(
      points,
      DEFAULT_TRACKING_CONFIG
    );
    
    // Recalculate segments
    const segments = segmentMovement(updatedPoints, DEFAULT_TRACKING_CONFIG);
    session.segments = segments;
    
    // Recalculate statistics
    const stats = calculateSessionStatistics(updatedPoints, segments);
    Object.assign(session, stats);
    
    // Save updated session
    await saveSession(session);
    
    return session;
  } catch (error) {
    console.error('Error updating session with points:', error);
    return null;
  }
}

/**
 * Add point to current session
 * 
 * Convenience method that loads current session, adds point, and saves.
 */
export async function addPointToCurrentSession(
  point: TrackingPoint
): Promise<void> {
  try {
    const session = await loadCurrentSession();
    if (!session || !session.isActive) {
      return;
    }
    
    session.points.push(point);
    
    // Recalculate segments and statistics periodically
    // For performance, we might want to do this less frequently
    // For now, we do it every time (could be optimized)
    const updatedPoints = updateMovementClassification(
      session.points,
      DEFAULT_TRACKING_CONFIG
    );
    const segments = segmentMovement(updatedPoints, DEFAULT_TRACKING_CONFIG);
    session.segments = segments;
    
    const stats = calculateSessionStatistics(updatedPoints, segments);
    Object.assign(session, stats);
    
    await saveSession(session);
  } catch (error) {
    console.error('Error adding point to session:', error);
  }
}

/**
 * Stop session
 */
export async function stopSession(sessionId: string): Promise<TrackingSession | null> {
  try {
    const session = await loadSession(sessionId);
    if (!session) {
      return null;
    }
    
    session.isActive = false;
    session.isPaused = false;
    session.endTime = Date.now();
    
    // Final calculation of segments and statistics
    const updatedPoints = updateMovementClassification(
      session.points,
      DEFAULT_TRACKING_CONFIG
    );
    const segments = segmentMovement(updatedPoints, DEFAULT_TRACKING_CONFIG);
    session.segments = segments;
    
    const stats = calculateSessionStatistics(updatedPoints, segments);
    Object.assign(session, stats);
    
    await saveSession(session);
    
    // Clear current session
    await AsyncStorage.removeItem(CURRENT_SESSION_KEY);
    
    return session;
  } catch (error) {
    console.error('Error stopping session:', error);
    return null;
  }
}

/**
 * Delete session
 */
export async function deleteSession(sessionId: string): Promise<boolean> {
  try {
    // Remove session data
    await AsyncStorage.removeItem(`${SESSION_STORAGE_PREFIX}${sessionId}`);
    
    // Remove from list
    const sessionsList = await getSessionsList();
    const updatedList = sessionsList.filter((id) => id !== sessionId);
    await AsyncStorage.setItem(SESSIONS_LIST_KEY, JSON.stringify(updatedList));
    
    // If this was the current session, clear it
    const currentId = await getCurrentSessionId();
    if (currentId === sessionId) {
      await AsyncStorage.removeItem(CURRENT_SESSION_KEY);
    }
    
    return true;
  } catch (error) {
    console.error('Error deleting session:', error);
    return false;
  }
}

/**
 * Pause session
 */
export async function pauseSession(sessionId: string): Promise<void> {
  try {
    const session = await loadSession(sessionId);
    if (!session) {
      return;
    }
    
    session.isPaused = true;
    await saveSession(session);
  } catch (error) {
    console.error('Error pausing session:', error);
  }
}

/**
 * Resume session
 */
export async function resumeSession(sessionId: string): Promise<void> {
  try {
    const session = await loadSession(sessionId);
    if (!session) {
      return;
    }
    
    session.isPaused = false;
    await saveSession(session);
  } catch (error) {
    console.error('Error resuming session:', error);
  }
}
