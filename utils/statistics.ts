/**
 * Statistics calculation utilities
 *
 * Computes derived metrics from tracking points and segments.
 * These metrics are displayed to the user and stored with sessions.
 */

import { MovementSegment, TrackingPoint, TrackingSession } from "../types";

/**
 * Calculate total distance from a list of points
 * Sums up all distanceFromPrevious values
 */
export function calculateTotalDistance(points: TrackingPoint[]): number {
  return points.reduce((sum, point) => sum + point.distanceFromPrevious, 0);
}

/**
 * Calculate total elevation gain and loss
 * Only counts positive altitude changes as gain, negative as loss
 */
export function calculateElevationStats(points: TrackingPoint[]): {
  gain: number;
  loss: number;
} {
  let gain = 0;
  let loss = 0;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];

    if (prev.altitude !== null && curr.altitude !== null) {
      const delta = curr.altitude - prev.altitude;
      if (delta > 0) {
        gain += delta;
      } else {
        loss += Math.abs(delta);
      }
    }
  }

  return { gain, loss };
}

/**
 * Calculate max speed from points
 */
export function calculateMaxSpeed(points: TrackingPoint[]): number {
  const speeds = points.map((p) => p.speed).filter((s) => s > 0);
  return speeds.length > 0 ? Math.max(...speeds) : 0;
}

/**
 * Calculate average speed (only when moving)
 */
export function calculateAverageSpeed(points: TrackingPoint[]): number {
  const movingPoints = points.filter((p) => p.isMoving && p.speed > 0);
  if (movingPoints.length === 0) {
    return 0;
  }

  const totalSpeed = movingPoints.reduce((sum, p) => sum + p.speed, 0);
  return totalSpeed / movingPoints.length;
}

/**
 * Calculate moving time vs stopped time
 */
export function calculateTimeStats(points: TrackingPoint[]): {
  movingTime: number;
  stoppedTime: number;
} {
  let movingTime = 0;
  let stoppedTime = 0;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const timeDelta = curr.timeDelta;

    if (curr.isMoving) {
      movingTime += timeDelta;
    } else {
      stoppedTime += timeDelta;
    }
  }

  return { movingTime, stoppedTime };
}

/**
 * Count number of descent segments (generic "runs")
 * For skiing, this would be the number of runs
 */
export function countDescents(segments: MovementSegment[]): number {
  return segments.filter((s) => s.movementType === "moving_downhill").length;
}

/**
 * Calculate all statistics for a session
 * This is the main function that computes all derived metrics
 */
export function calculateSessionStatistics(
  points: TrackingPoint[],
  segments: MovementSegment[]
): Omit<
  TrackingSession,
  "id" | "name" | "startTime" | "endTime" | "isActive" | "isPaused" | "points" | "segments"
> {
  const totalDistance = calculateTotalDistance(points);
  const { gain, loss } = calculateElevationStats(points);
  const maxSpeed = calculateMaxSpeed(points);
  const { movingTime, stoppedTime } = calculateTimeStats(points);
  const numberOfDescents = countDescents(segments);
  const averageSpeed = calculateAverageSpeed(points);

  return {
    totalDistance,
    totalElevationGain: gain,
    totalElevationLoss: loss,
    maxSpeed,
    movingTime,
    stoppedTime,
    numberOfDescents,
    averageSpeed,
  };
}

/**
 * Format distance for display
 * Returns string like "1.5 km" or "250 m"
 */
export function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

/**
 * Format speed for display
 * Returns string like "45.2 km/h" or "12.5 m/s"
 */
export function formatSpeed(metersPerSecond: number, useKmh: boolean = true): string {
  if (useKmh) {
    const kmh = metersPerSecond * 3.6;
    return `${kmh.toFixed(1)} km/h`;
  }
  return `${metersPerSecond.toFixed(1)} m/s`;
}

/**
 * Format duration for display
 * Returns string like "1h 23m" or "45s"
 */
export function formatDuration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  const remainingMinutes = minutes % 60;
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${remainingMinutes}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${remainingSeconds}s`;
  } else {
    return `${remainingSeconds}s`;
  }
}

/**
 * Format elevation for display
 * Returns string like "1,250 m" or "500 m"
 */
export function formatElevation(meters: number): string {
  return `${Math.round(meters)} m`;
}
