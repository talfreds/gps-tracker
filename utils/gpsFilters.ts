/**
 * GPS filtering utilities
 *
 * GPS sensors produce noisy data, especially in challenging conditions:
 * - Cold weather (battery performance)
 * - Urban canyons (signal reflection)
 * - Dense tree cover (signal attenuation)
 * - High speed (rapid position changes)
 *
 * These filters help ensure we only record meaningful, accurate data points.
 */

import { GPSPoint, TrackingConfig, TrackingPoint } from "../types";

/**
 * Calculate distance between two GPS points using Haversine formula
 * Returns distance in meters
 *
 * This is the standard formula for calculating distances on a sphere.
 * For short distances (< 1km), this is very accurate.
 * For longer distances, we could use more sophisticated formulas,
 * but for our use case (tracking activities), this is sufficient.
 */
export function calculateDistance(
  point1: { latitude: number; longitude: number },
  point2: { latitude: number; longitude: number }
): number {
  const R = 6371000; // Earth's radius in meters
  const dLat = toRadians(point2.latitude - point1.latitude);
  const dLon = toRadians(point2.longitude - point1.longitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(point1.latitude)) *
      Math.cos(toRadians(point2.latitude)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Convert degrees to radians
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Check if a GPS point meets accuracy requirements
 *
 * GPS accuracy can vary significantly:
 * - Good conditions: 3-5 meters horizontal accuracy
 * - Poor conditions: 50+ meters horizontal accuracy
 * - Vertical accuracy is typically 2-3x worse than horizontal
 * - At high speeds, accuracy can degrade further
 *
 * We reject points with poor accuracy to avoid recording incorrect positions.
 * For high-speed activities, we use speed-adaptive accuracy thresholds.
 */
export function isPointAccurate(
  point: GPSPoint,
  config: TrackingConfig,
  previousPoint: TrackingPoint | null = null
): boolean {
  // Reject if accuracy is unavailable and we require it
  if (point.horizontalAccuracy < 0) {
    return false;
  }

  // HIGH-SPEED EDGE CASE: Speed-adaptive accuracy threshold
  // At high speeds, GPS accuracy degrades, so we relax the threshold
  // This prevents rejecting valid points during fast descents
  let accuracyThreshold = config.maxHorizontalAccuracy;

  if (previousPoint && previousPoint.speed > 0) {
    // At speeds > 20 m/s (72 km/h), relax accuracy by 50%
    // At speeds > 30 m/s (108 km/h), relax accuracy by 100% (double threshold)
    if (previousPoint.speed > 30) {
      accuracyThreshold = config.maxHorizontalAccuracy * 2;
    } else if (previousPoint.speed > 20) {
      accuracyThreshold = config.maxHorizontalAccuracy * 1.5;
    }
  }

  // Also check current point speed if available
  if (point.speed > 0) {
    if (point.speed > 30) {
      accuracyThreshold = Math.max(accuracyThreshold, config.maxHorizontalAccuracy * 2);
    } else if (point.speed > 20) {
      accuracyThreshold = Math.max(accuracyThreshold, config.maxHorizontalAccuracy * 1.5);
    }
  }

  // Reject if horizontal accuracy is too poor
  if (point.horizontalAccuracy > 0 && point.horizontalAccuracy > accuracyThreshold) {
    return false;
  }

  // HIGH-SPEED EDGE CASE: Relax vertical accuracy for high speeds
  // Vertical accuracy degrades faster than horizontal at high speeds
  let verticalAccuracyThreshold = config.maxVerticalAccuracy;

  if (previousPoint && previousPoint.speed > 0) {
    // At high speeds, relax vertical accuracy more aggressively
    if (previousPoint.speed > 30) {
      verticalAccuracyThreshold = config.maxVerticalAccuracy
        ? config.maxVerticalAccuracy * 3
        : null;
    } else if (previousPoint.speed > 20) {
      verticalAccuracyThreshold = config.maxVerticalAccuracy
        ? config.maxVerticalAccuracy * 2
        : null;
    }
  }

  // Reject if vertical accuracy is too poor (if we care about altitude)
  if (
    verticalAccuracyThreshold !== null &&
    point.verticalAccuracy !== null &&
    point.verticalAccuracy > 0 &&
    point.verticalAccuracy > verticalAccuracyThreshold
  ) {
    return false;
  }

  return true;
}

/**
 * Check if we should record a new point based on heuristics
 *
 * This is the core filtering logic that prevents:
 * 1. Recording GPS noise when stationary
 * 2. Recording too many points when moving slowly
 * 3. Wasting battery on unnecessary recordings
 * 4. Recording GPS errors (jumps, unrealistic speeds)
 *
 * We only record when:
 * - Point is accurate enough
 * - Either speed is above threshold OR distance moved is significant
 * - Speed is within plausible limits (high-speed edge case)
 * - Distance delta is within expected range (GPS jump detection)
 */
export function shouldRecordPoint(
  newPoint: GPSPoint,
  previousPoint: TrackingPoint | null,
  config: TrackingConfig
): boolean {
  // Always record first point if accurate
  if (!previousPoint) {
    return isPointAccurate(newPoint, config, null);
  }

  // Reject inaccurate points (with speed-adaptive accuracy)
  if (!isPointAccurate(newPoint, config, previousPoint)) {
    return false;
  }

  // HIGH-SPEED EDGE CASE: Maximum speed sanity check
  // Reject speeds that are physically implausible (GPS error)
  // For alpine skiing, max realistic speed is ~150 km/h (41.7 m/s)
  // World record is higher, but typical max is 120-130 km/h
  if (newPoint.speed > 0 && newPoint.speed > config.maxPlausibleSpeed) {
    console.warn(
      `Rejecting point with implausible speed: ${(newPoint.speed * 3.6).toFixed(1)} km/h`
    );
    return false;
  }

  // Calculate time delta
  const timeDelta = Math.abs(newPoint.timestamp - previousPoint.timestamp);

  // HIGH-SPEED EDGE CASE: Reject points too close together (likely duplicates or GPS glitches)
  if (timeDelta < config.minTimeDelta) {
    return false;
  }

  // HIGH-SPEED EDGE CASE: Detect GPS signal loss (large time gaps)
  // If time delta is very large, we might have lost GPS signal
  // Still record the point but mark it for potential interpolation later
  if (timeDelta > config.maxTimeDelta) {
    // This is a gap - we'll record it but it indicates signal loss
    // The session service can handle this by interpolating or marking as low accuracy
    console.warn(
      `Large time gap detected: ${(timeDelta / 1000).toFixed(1)}s - possible GPS signal loss`
    );
  }

  // Calculate distance from previous point
  const distance = calculateDistance(
    { latitude: previousPoint.latitude, longitude: previousPoint.longitude },
    { latitude: newPoint.latitude, longitude: newPoint.longitude }
  );

  // HIGH-SPEED EDGE CASE: GPS jump detection
  // At high speeds, GPS can produce "jumps" (sudden large position changes)
  // Calculate expected maximum distance based on speed and time
  // Reject if distance is unreasonably large (GPS error)
  if (previousPoint.speed > 0 && timeDelta > 0) {
    const timeDeltaSeconds = timeDelta / 1000;
    // Expected max distance = speed * time + buffer for acceleration and GPS error
    const expectedMaxDistance =
      previousPoint.speed * timeDeltaSeconds * config.maxDistanceDeltaMultiplier;

    // Also account for current speed if available
    const currentSpeedContribution =
      newPoint.speed > 0 ? newPoint.speed * timeDeltaSeconds * 0.5 : 0;
    const totalExpectedMax = expectedMaxDistance + currentSpeedContribution;

    // If distance is way beyond expected, it's likely a GPS jump
    // Allow some buffer (2x) for GPS inaccuracy, but reject extreme jumps
    if (distance > totalExpectedMax * 2 && distance > 100) {
      // Only reject if it's a significant jump (>100m) and way beyond expected
      console.warn(
        `Rejecting GPS jump: distance=${distance.toFixed(
          1
        )}m, expected max=${totalExpectedMax.toFixed(1)}m, speed=${(
          previousPoint.speed * 3.6
        ).toFixed(1)} km/h`
      );
      return false;
    }
  }

  // Record if we've moved a significant distance
  // This handles cases where speed might be unreliable (e.g., GPS signal loss)
  if (distance >= config.minDistanceDelta) {
    return true;
  }

  // Record if speed is above threshold
  // Speed is more reliable than distance for detecting movement
  if (newPoint.speed > 0 && newPoint.speed >= config.minSpeedThreshold) {
    return true;
  }

  // Don't record - likely GPS noise or stationary
  return false;
}

/**
 * Calculate time delta between two points in milliseconds
 */
export function calculateTimeDelta(
  point1: { timestamp: number },
  point2: { timestamp: number }
): number {
  return Math.abs(point2.timestamp - point1.timestamp);
}

/**
 * Create a TrackingPoint from a GPSPoint with derived data
 */
export function createTrackingPoint(
  gpsPoint: GPSPoint,
  previousPoint: TrackingPoint | null
): TrackingPoint {
  const distanceFromPrevious = previousPoint
    ? calculateDistance(
        { latitude: previousPoint.latitude, longitude: previousPoint.longitude },
        { latitude: gpsPoint.latitude, longitude: gpsPoint.longitude }
      )
    : 0;

  const timeDelta = previousPoint ? calculateTimeDelta(previousPoint, gpsPoint) : 0;

  // Initial classification - will be refined by movement classification
  // For now, we consider it moving if speed > 0 or distance > 0
  const isMoving = gpsPoint.speed > 0 || distanceFromPrevious > 0;

  return {
    ...gpsPoint,
    distanceFromPrevious,
    timeDelta,
    isMoving,
    movementType: "stationary" as any, // Will be set by movement classification
  };
}
