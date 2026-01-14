/**
 * Movement classification utilities
 *
 * This module classifies movement patterns to support activity-specific features.
 * The logic is generic but tuned for high-speed activities like skiing.
 *
 * Key concepts:
 * - Moving vs Stationary: Based on speed and distance thresholds
 * - Uphill vs Downhill: Based on altitude change and vertical speed
 * - Lift-like movement: Low horizontal speed + sustained altitude gain
 * - Run segmentation: Automatic detection of discrete movement periods
 */

import { MovementSegment, MovementType, TrackingConfig, TrackingPoint } from "../types";

/**
 * Classify movement type for a single point
 *
 * This uses the point's speed, altitude change, and context from previous points
 * to determine what kind of movement is occurring.
 */
export function classifyMovementType(
  point: TrackingPoint,
  previousPoint: TrackingPoint | null,
  config: TrackingConfig
): MovementType {
  // If no previous point, we can't classify yet
  if (!previousPoint) {
    return MovementType.STATIONARY;
  }

  // Calculate vertical speed (altitude change per second)
  const timeDeltaSeconds = point.timeDelta / 1000;
  const altitudeDelta =
    point.altitude !== null && previousPoint.altitude !== null
      ? point.altitude - previousPoint.altitude
      : 0;
  const verticalSpeed = timeDeltaSeconds > 0 ? altitudeDelta / timeDeltaSeconds : 0;

  // Stationary if speed is below threshold
  if (point.speed < config.minSpeedThreshold) {
    return MovementType.STATIONARY;
  }

  // Check for lift-like movement
  // Lifts have: low horizontal speed + sustained positive altitude gain
  if (
    point.speed < config.minHorizontalSpeedForLift &&
    verticalSpeed > config.minVerticalSpeedForUphill &&
    altitudeDelta > 0
  ) {
    return MovementType.LIFT_LIKE;
  }

  // Classify based on vertical speed
  if (verticalSpeed > config.minVerticalSpeedForUphill) {
    return MovementType.MOVING_UPHILL;
  } else if (verticalSpeed < config.minVerticalSpeedForDownhill) {
    return MovementType.MOVING_DOWNHILL;
  } else {
    return MovementType.MOVING_FLAT;
  }
}

/**
 * Detect if movement has stopped (for auto-pause)
 *
 * If too much time has passed since the last point, we consider movement stopped.
 * This handles cases where GPS signal is lost or user is truly stationary.
 */
export function isMovementStopped(
  lastPoint: TrackingPoint | null,
  currentTime: number,
  config: TrackingConfig
): boolean {
  if (!lastPoint) {
    return false;
  }

  const timeSinceLastPoint = currentTime - lastPoint.timestamp;
  return timeSinceLastPoint > config.maxTimeBetweenPoints;
}

/**
 * Segment tracking points into discrete movement periods
 *
 * A segment represents a continuous period of similar movement.
 * For skiing: segments would be individual runs (downhill) or lift rides (uphill).
 * For hiking: segments could be uphill climbs, flat sections, or descents.
 *
 * Segments are created when:
 * 1. Movement type changes significantly
 * 2. There's a gap in movement (stationary period)
 * 3. Movement resumes after a pause
 */
export function segmentMovement(
  points: TrackingPoint[],
  config: TrackingConfig
): MovementSegment[] {
  if (points.length === 0) {
    return [];
  }

  const segments: MovementSegment[] = [];
  let currentSegment: TrackingPoint[] = [];
  let currentMovementType: MovementType = MovementType.STATIONARY;

  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const previousPoint = i > 0 ? points[i - 1] : null;

    // Classify this point's movement
    const movementType = classifyMovementType(point, previousPoint, config);

    // Start a new segment if:
    // 1. Movement type changes significantly (not just stationary <-> moving)
    // 2. We're starting from stationary
    const shouldStartNewSegment =
      currentSegment.length === 0 ||
      (movementType !== currentMovementType &&
        movementType !== MovementType.STATIONARY &&
        currentMovementType !== MovementType.STATIONARY) ||
      (movementType !== MovementType.STATIONARY && currentMovementType === MovementType.STATIONARY);

    if (shouldStartNewSegment && currentSegment.length > 0) {
      // Finalize previous segment
      const segment = createSegmentFromPoints(currentSegment, currentMovementType, config);
      if (segment) {
        segments.push(segment);
      }
      currentSegment = [];
    }

    // Add point to current segment (if not stationary)
    if (movementType !== MovementType.STATIONARY) {
      currentSegment.push(point);
      currentMovementType = movementType;
    } else if (currentSegment.length > 0) {
      // If we hit stationary but have points, finalize segment
      const segment = createSegmentFromPoints(currentSegment, currentMovementType, config);
      if (segment) {
        segments.push(segment);
      }
      currentSegment = [];
      currentMovementType = MovementType.STATIONARY;
    }
  }

  // Finalize last segment if exists
  if (currentSegment.length > 0) {
    const segment = createSegmentFromPoints(currentSegment, currentMovementType, config);
    if (segment) {
      segments.push(segment);
    }
  }

  return segments;
}

/**
 * Create a MovementSegment from a list of points
 *
 * Calculates all derived metrics for the segment.
 */
function createSegmentFromPoints(
  points: TrackingPoint[],
  movementType: MovementType,
  config: TrackingConfig
): MovementSegment | null {
  if (points.length === 0) {
    return null;
  }

  const startPoint = points[0];
  const endPoint = points[points.length - 1];

  // Calculate duration
  const duration = endPoint.timestamp - startPoint.timestamp;

  // Reject segments that are too short
  if (duration < config.minSegmentDuration) {
    return null;
  }

  // Calculate total distance
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    distance += points[i].distanceFromPrevious;
  }

  // Reject segments that are too short in distance
  if (distance < config.minSegmentDistance) {
    return null;
  }

  // Calculate elevation gain/loss
  let elevationGain = 0;
  let elevationLoss = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (prev.altitude !== null && curr.altitude !== null) {
      const delta = curr.altitude - prev.altitude;
      if (delta > 0) {
        elevationGain += delta;
      } else {
        elevationLoss += Math.abs(delta);
      }
    }
  }

  // Calculate speeds
  const speeds = points.map((p) => p.speed).filter((s) => s > 0);
  const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;
  const averageSpeed =
    speeds.length > 0 ? speeds.reduce((sum, s) => sum + s, 0) / speeds.length : 0;

  return {
    id: `${startPoint.timestamp}-${endPoint.timestamp}`,
    startTime: startPoint.timestamp,
    endTime: endPoint.timestamp,
    startPoint,
    endPoint,
    movementType,
    points: [...points],
    distance,
    elevationGain,
    elevationLoss,
    maxSpeed,
    averageSpeed,
    duration,
  };
}

/**
 * Update movement classification for all points in a list
 *
 * This should be called after new points are added to ensure
 * all points have correct movement type classifications.
 */
export function updateMovementClassification(
  points: TrackingPoint[],
  config: TrackingConfig
): TrackingPoint[] {
  return points.map((point, index) => {
    const previousPoint = index > 0 ? points[index - 1] : null;
    const movementType = classifyMovementType(point, previousPoint, config);
    return {
      ...point,
      movementType,
      isMoving: movementType !== MovementType.STATIONARY,
    };
  });
}
