/**
 * Battery Optimization Utilities
 *
 * Handles battery-aware adaptive sampling for cold-weather conditions.
 * Cold weather significantly impacts battery life and GPS chip performance.
 *
 * Key strategies:
 * - Monitor battery level and adjust sampling frequency
 * - Reduce accuracy requirements when battery is low
 * - Provide cold-weather mode with relaxed settings
 */

import * as Battery from "expo-battery";
import { TrackingConfig } from "../types";

/**
 * Get current battery level (0-1)
 * Returns null if battery API is unavailable
 */
export async function getBatteryLevel(): Promise<number | null> {
  try {
    const batteryLevel = await Battery.getBatteryLevelAsync();
    return batteryLevel;
  } catch (error) {
    console.warn("Battery API unavailable:", error);
    return null;
  }
}

/**
 * Check if battery is low based on threshold
 */
export async function isBatteryLow(threshold: number = 0.2): Promise<boolean> {
  const batteryLevel = await getBatteryLevel();
  if (batteryLevel === null) {
    return false; // Assume not low if we can't check
  }
  return batteryLevel < threshold;
}

/**
 * Get adaptive sampling interval based on battery level and config
 *
 * Returns the sampling interval to use, which may be increased (less frequent)
 * when battery is low to conserve power.
 */
export async function getAdaptiveSamplingInterval(config: TrackingConfig): Promise<number> {
  // If battery optimization is disabled, use default
  if (!config.enableBatteryOptimization) {
    return config.samplingIntervalMs;
  }

  // Check battery level
  const batteryLevel = await getBatteryLevel();

  // If we can't get battery level, use default
  if (batteryLevel === null) {
    return config.samplingIntervalMs;
  }

  // If battery is low, use optimized (longer) interval
  if (batteryLevel < config.lowBatteryThreshold) {
    return config.batteryOptimizedSamplingInterval;
  }

  // Cold weather mode: use longer interval to save battery
  if (config.coldWeatherMode) {
    // Use 1.5x normal interval in cold weather
    return config.samplingIntervalMs * 1.5;
  }

  // Normal battery level - use default interval
  return config.samplingIntervalMs;
}

/**
 * Get adaptive accuracy thresholds based on battery and cold weather
 *
 * Returns modified accuracy thresholds that are more lenient when
 * battery is low or in cold weather (to avoid rejecting valid points
 * when GPS performance is degraded).
 */
export async function getAdaptiveAccuracyThresholds(
  config: TrackingConfig
): Promise<{ horizontal: number; vertical: number | null }> {
  let horizontalMultiplier = 1.0;
  let verticalMultiplier = 1.0;

  // Cold weather mode: relax accuracy requirements
  // GPS chip performance degrades in cold, so we need to be more lenient
  if (config.coldWeatherMode) {
    horizontalMultiplier = 1.5; // 50% more lenient
    verticalMultiplier = 2.0; // 100% more lenient (vertical degrades more)
  }

  // Low battery: slightly relax accuracy to avoid rejecting valid points
  // when GPS might be struggling due to power constraints
  const batteryLevel = await getBatteryLevel();
  if (batteryLevel !== null && batteryLevel < config.lowBatteryThreshold) {
    horizontalMultiplier = Math.max(horizontalMultiplier, 1.2); // 20% more lenient
    verticalMultiplier = Math.max(verticalMultiplier, 1.5); // 50% more lenient
  }

  return {
    horizontal: config.maxHorizontalAccuracy * horizontalMultiplier,
    vertical:
      config.maxVerticalAccuracy !== null ? config.maxVerticalAccuracy * verticalMultiplier : null,
  };
}

/**
 * Check if we should reduce tracking quality to save battery
 *
 * Returns true if we should use lower quality settings (longer intervals,
 * more lenient accuracy) to conserve battery.
 */
export async function shouldOptimizeForBattery(config: TrackingConfig): Promise<boolean> {
  if (!config.enableBatteryOptimization) {
    return false;
  }

  const batteryLevel = await getBatteryLevel();
  if (batteryLevel === null) {
    return config.coldWeatherMode; // Only optimize if cold weather mode is on
  }

  // Optimize if battery is low OR cold weather mode is enabled
  return batteryLevel < config.lowBatteryThreshold || config.coldWeatherMode;
}
