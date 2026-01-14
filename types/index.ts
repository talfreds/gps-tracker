/**
 * Core type definitions for GPS tracking application
 */

/**
 * Raw GPS point captured from device
 * All values are from the device's GPS sensor
 */
export interface GPSPoint {
  latitude: number;
  longitude: number;
  altitude: number | null; // Can be null if device doesn't provide altitude
  horizontalAccuracy: number; // meters, -1 if unavailable
  verticalAccuracy: number | null; // meters, null if unavailable
  speed: number; // m/s, -1 if unavailable
  timestamp: number; // Unix timestamp in milliseconds
}

/**
 * Processed tracking point with derived data
 * This is what we store after applying filters and heuristics
 */
export interface TrackingPoint extends GPSPoint {
  distanceFromPrevious: number; // meters
  timeDelta: number; // milliseconds since previous point
  isMoving: boolean;
  movementType: MovementType;
}

/**
 * Movement classification types
 * Generic enough to support skiing, hiking, cycling, etc.
 */
export enum MovementType {
  STATIONARY = "stationary",
  MOVING_UPHILL = "moving_uphill",
  MOVING_DOWNHILL = "moving_downhill",
  MOVING_FLAT = "moving_flat",
  LIFT_LIKE = "lift_like", // Low horizontal speed, sustained altitude gain
}

/**
 * A segment represents a continuous period of movement
 * For skiing: a "run" would be a DOWNHILL segment
 * For hiking: could be an UPHILL or DOWNHILL segment
 */
export interface MovementSegment {
  id: string;
  startTime: number;
  endTime: number;
  startPoint: TrackingPoint;
  endPoint: TrackingPoint;
  movementType: MovementType;
  points: TrackingPoint[];
  distance: number; // meters
  elevationGain: number; // meters
  elevationLoss: number; // meters
  maxSpeed: number; // m/s
  averageSpeed: number; // m/s
  duration: number; // milliseconds
}

/**
 * A tracking session represents one continuous tracking period
 * Can be paused/resumed, contains all points and segments
 */
export interface TrackingSession {
  id: string;
  name: string; // User-provided or auto-generated
  startTime: number;
  endTime: number | null; // null if session is active
  isActive: boolean;
  isPaused: boolean;
  points: TrackingPoint[];
  segments: MovementSegment[];

  // Derived statistics (computed from points and segments)
  totalDistance: number; // meters
  totalElevationGain: number; // meters
  totalElevationLoss: number; // meters
  maxSpeed: number; // m/s
  movingTime: number; // milliseconds
  stoppedTime: number; // milliseconds
  numberOfDescents: number; // Generic "runs" - downhill segments
  averageSpeed: number; // m/s (only when moving)
}

/**
 * Configuration for GPS tracking behavior
 * These thresholds are tuned for high-speed activities like skiing
 * but remain generic enough for other activities
 */
export interface TrackingConfig {
  // Sampling interval - how often we check for new location updates
  // Note: We don't record every update, only when heuristics pass
  samplingIntervalMs: number; // Default: 1000ms (1 second)

  // Minimum speed threshold (m/s) to consider movement
  // Below this, we treat as stationary/noise
  // For skiing: ~0.5 m/s (1.8 km/h) - walking pace
  minSpeedThreshold: number;

  // Minimum distance delta (meters) to record a new point
  // Prevents recording GPS noise when stationary
  minDistanceDelta: number; // Default: 5 meters

  // Maximum time between points (ms) before we consider movement stopped
  // Used for automatic pause detection
  maxTimeBetweenPoints: number; // Default: 30000ms (30 seconds)

  // Accuracy thresholds - reject points with poor accuracy
  maxHorizontalAccuracy: number; // meters, reject if > this
  maxVerticalAccuracy: number | null; // meters, null = don't filter by vertical accuracy

  // Movement classification thresholds
  minVerticalSpeedForUphill: number; // m/s, positive = going up
  minVerticalSpeedForDownhill: number; // m/s, negative = going down
  minHorizontalSpeedForLift: number; // m/s, below this = lift-like movement
  minAltitudeGainForLift: number; // meters, sustained gain indicates lift

  // Segment detection
  minSegmentDuration: number; // milliseconds, minimum duration for a valid segment
  minSegmentDistance: number; // meters, minimum distance for a valid segment

  // High-speed edge case handling
  maxPlausibleSpeed: number; // m/s, maximum physically plausible speed (reject if exceeded)
  maxDistanceDeltaMultiplier: number; // multiplier for max distance based on speed (detect GPS jumps)
  minTimeDelta: number; // ms, minimum time between points (reject if too small - likely duplicate)
  maxTimeDelta: number; // ms, maximum time between points before considering gap (GPS signal loss)

  // Battery optimization (cold weather)
  enableBatteryOptimization: boolean; // Enable battery-aware adaptive sampling
  lowBatteryThreshold: number; // 0-1, battery level below which to reduce sampling
  coldWeatherMode: boolean; // Reduce sampling frequency and relax accuracy in cold weather
  batteryOptimizedSamplingInterval: number; // ms, sampling interval when battery is low
}

/**
 * Default configuration optimized for alpine skiing
 * These values work well for high-speed, high-altitude activities
 * but can be adjusted for other use cases
 */
export const DEFAULT_TRACKING_CONFIG: TrackingConfig = {
  samplingIntervalMs: 1000, // 1 second - balance between accuracy and battery
  minSpeedThreshold: 0.5, // ~1.8 km/h - walking pace, filters GPS noise
  minDistanceDelta: 5, // 5 meters - prevents recording noise when stationary
  maxTimeBetweenPoints: 30000, // 30 seconds - auto-pause if no movement
  maxHorizontalAccuracy: 50, // 50 meters - reject poor GPS signals
  maxVerticalAccuracy: 30, // 30 meters - altitude can be less accurate
  minVerticalSpeedForUphill: 0.3, // 0.3 m/s = ~1 m/s vertical = climbing
  minVerticalSpeedForDownhill: -0.3, // -0.3 m/s = descending
  minHorizontalSpeedForLift: 2.0, // 2 m/s = ~7 km/h - lifts are slow horizontally
  minAltitudeGainForLift: 50, // 50 meters sustained gain = likely a lift
  minSegmentDuration: 10000, // 10 seconds minimum for a segment
  minSegmentDistance: 20, // 20 meters minimum distance for a segment

  // High-speed edge case handling
  // Maximum plausible speed for alpine skiing: ~150 km/h (41.7 m/s)
  // World record is ~255 km/h, but typical max is ~120-130 km/h
  maxPlausibleSpeed: 45, // m/s = ~162 km/h - reject speeds above this as GPS error
  // Maximum distance multiplier: at speed v, max distance in time t is v*t
  // Add 50% buffer for GPS inaccuracy and acceleration
  maxDistanceDeltaMultiplier: 1.5, // Allow 1.5x expected distance to account for GPS error
  minTimeDelta: 100, // ms - reject points too close together (likely duplicates or GPS glitches)
  maxTimeDelta: 5000, // ms - if >5s between points, consider it a GPS gap (signal loss)

  // Battery optimization (cold weather)
  enableBatteryOptimization: true, // Enable battery-aware adaptive sampling
  lowBatteryThreshold: 0.2, // 20% battery - reduce sampling below this
  coldWeatherMode: false, // Set to true manually or detect via temperature if available
  batteryOptimizedSamplingInterval: 2000, // 2 seconds when battery is low (saves ~50% battery)
};
