/**
 * Tracking Service
 *
 * Orchestrates GPS tracking with heuristics and filtering.
 * This service:
 * - Manages location subscriptions (foreground/background)
 * - Applies GPS filters and heuristics
 * - Classifies movement
 * - Segments movement into discrete periods
 * - Handles automatic pause/resume
 *
 * This is the main service that coordinates between:
 * - LocationService (raw GPS data)
 * - GPS filters (accuracy and noise filtering)
 * - Movement classification (uphill/downhill/stationary)
 * - Session management (storing points and segments)
 */

import { LocationSubscription } from "expo-location";
import { DEFAULT_TRACKING_CONFIG, GPSPoint, TrackingConfig, TrackingPoint } from "../types";
import { getAdaptiveSamplingInterval } from "../utils/batteryOptimization";
import { createTrackingPoint, shouldRecordPoint } from "../utils/gpsFilters";
import {
  classifyMovementType,
  isMovementStopped,
  segmentMovement,
  updateMovementClassification,
} from "../utils/movementClassification";
import {
  defineBackgroundLocationTask,
  startBackgroundTracking,
  startForegroundTracking,
  stopBackgroundTracking,
  stopForegroundTracking,
} from "./locationService";

/**
 * Callback types for tracking events
 */
export type OnPointRecordedCallback = (point: TrackingPoint) => void;
export type OnSegmentCreatedCallback = (segments: any[]) => void;
export type OnTrackingStateChangedCallback = (isTracking: boolean) => void;

/**
 * Tracking Service Class
 *
 * Manages the lifecycle of GPS tracking with all heuristics applied.
 */
export class TrackingService {
  private config: TrackingConfig;
  private foregroundSubscription: LocationSubscription | null = null;
  private isTracking: boolean = false;
  private isBackgroundMode: boolean = false;
  private points: TrackingPoint[] = [];
  private lastRecordedPoint: TrackingPoint | null = null;

  // Callbacks
  private onPointRecorded: OnPointRecordedCallback | null = null;
  private onSegmentCreated: OnSegmentCreatedCallback | null = null;
  private onTrackingStateChanged: OnTrackingStateChangedCallback | null = null;

  constructor(config: TrackingConfig = DEFAULT_TRACKING_CONFIG) {
    this.config = config;

    // Define background task handler
    // This must be done before starting background tracking
    defineBackgroundLocationTask((gpsPoint) => {
      this.handleLocationUpdate(gpsPoint);
    });
  }

  /**
   * Set configuration
   */
  setConfig(config: Partial<TrackingConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Set callbacks
   */
  setCallbacks(callbacks: {
    onPointRecorded?: OnPointRecordedCallback;
    onSegmentCreated?: OnSegmentCreatedCallback;
    onTrackingStateChanged?: OnTrackingStateChangedCallback;
  }): void {
    if (callbacks.onPointRecorded) {
      this.onPointRecorded = callbacks.onPointRecorded;
    }
    if (callbacks.onSegmentCreated) {
      this.onSegmentCreated = callbacks.onSegmentCreated;
    }
    if (callbacks.onTrackingStateChanged) {
      this.onTrackingStateChanged = callbacks.onTrackingStateChanged;
    }
  }

  /**
   * Start tracking
   *
   * Starts either foreground or background tracking based on the mode.
   * Foreground tracking is more reliable and accurate.
   * Background tracking is for when the app is in the background.
   */
  async startTracking(backgroundMode: boolean = false): Promise<boolean> {
    if (this.isTracking) {
      console.warn("Tracking already started");
      return false;
    }

    this.isBackgroundMode = backgroundMode;
    this.isTracking = true;
    this.onTrackingStateChanged?.(true);

    if (backgroundMode) {
      // Start background tracking
      const started = await startBackgroundTracking((gpsPoint) => {
        this.handleLocationUpdate(gpsPoint);
      });

      if (!started) {
        this.isTracking = false;
        this.onTrackingStateChanged?.(false);
        return false;
      }
    } else {
      // Start foreground tracking with adaptive sampling interval
      // This adjusts based on battery level and cold weather mode
      const adaptiveInterval = await getAdaptiveSamplingInterval(this.config);

      this.foregroundSubscription = await startForegroundTracking(
        (gpsPoint) => {
          this.handleLocationUpdate(gpsPoint);
        },
        {
          timeInterval: adaptiveInterval,
          distanceInterval: 0, // We handle distance filtering in heuristics
        }
      );

      if (!this.foregroundSubscription) {
        this.isTracking = false;
        this.onTrackingStateChanged?.(false);
        return false;
      }
    }

    return true;
  }

  /**
   * Stop tracking
   */
  async stopTracking(): Promise<void> {
    if (!this.isTracking) {
      return;
    }

    this.isTracking = false;
    this.onTrackingStateChanged?.(false);

    if (this.isBackgroundMode) {
      await stopBackgroundTracking();
    } else {
      stopForegroundTracking(this.foregroundSubscription);
      this.foregroundSubscription = null;
    }
  }

  /**
   * Handle location update from GPS
   *
   * This is where all the heuristics and filtering happen:
   * 1. Check if point should be recorded (accuracy, distance, speed)
   * 2. Create TrackingPoint with derived data
   * 3. Classify movement type
   * 4. Check for automatic pause (movement stopped)
   * 5. Trigger segment creation if needed
   */
  private handleLocationUpdate(gpsPoint: GPSPoint): void {
    // Apply heuristics: should we record this point?
    if (!shouldRecordPoint(gpsPoint, this.lastRecordedPoint, this.config)) {
      return; // Don't record - likely noise or stationary
    }

    // Create tracking point with derived data
    const trackingPoint = createTrackingPoint(gpsPoint, this.lastRecordedPoint);

    // Classify movement type
    const movementType = classifyMovementType(trackingPoint, this.lastRecordedPoint, this.config);
    trackingPoint.movementType = movementType;
    trackingPoint.isMoving = movementType !== ("stationary" as any);

    // Add to points array
    this.points.push(trackingPoint);
    this.lastRecordedPoint = trackingPoint;

    // Notify callback
    this.onPointRecorded?.(trackingPoint);

    // Check for automatic pause (movement stopped)
    // This is handled at the session level, not here
    // But we could trigger it here if needed
  }

  /**
   * Get all recorded points
   */
  getPoints(): TrackingPoint[] {
    return [...this.points];
  }

  /**
   * Get segments from current points
   *
   * This recalculates segments from all points.
   * Should be called periodically or when tracking stops.
   */
  getSegments(): any[] {
    // Update movement classification for all points first
    const updatedPoints = updateMovementClassification(this.points, this.config);

    // Segment the movement
    const segments = segmentMovement(updatedPoints, this.config);

    // Update points with latest classification
    this.points = updatedPoints;

    // Notify callback
    this.onSegmentCreated?.(segments);

    return segments;
  }

  /**
   * Clear all points (for new session)
   */
  clearPoints(): void {
    this.points = [];
    this.lastRecordedPoint = null;
  }

  /**
   * Check if tracking is active
   */
  getIsTracking(): boolean {
    return this.isTracking;
  }

  /**
   * Check if movement has stopped (for auto-pause)
   */
  checkMovementStopped(): boolean {
    if (!this.lastRecordedPoint) {
      return false;
    }

    return isMovementStopped(this.lastRecordedPoint, Date.now(), this.config);
  }
}

// Export singleton instance (optional - can also create new instances)
let trackingServiceInstance: TrackingService | null = null;

export function getTrackingService(config?: TrackingConfig): TrackingService {
  if (!trackingServiceInstance) {
    trackingServiceInstance = new TrackingService(config);
  }
  return trackingServiceInstance;
}
