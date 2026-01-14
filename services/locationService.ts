/**
 * Location Service
 *
 * Handles all GPS location functionality including:
 * - Permission requests (foreground and background)
 * - Location updates (foreground and background)
 * - Platform-specific configuration
 *
 * IMPORTANT PLATFORM NOTES:
 *
 * iOS:
 * - Background location requires "Always" permission
 * - Uses background location tasks (expo-task-manager)
 * - App Review is strict: must justify background location usage
 * - Background updates are throttled by iOS to save battery
 *
 * Android:
 * - Background location requires "Allow all the time" permission
 * - Uses foreground service for reliable background tracking
 * - Foreground service shows persistent notification (required by Android)
 * - More permissive than iOS but still requires user approval
 */

import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { GPSPoint } from "../types";

/**
 * Task name for background location tracking
 * Must be unique and match the task name in app.json
 */
const BACKGROUND_LOCATION_TASK = "background-location-task";

/**
 * Check and request location permissions
 *
 * Returns true if permissions are granted, false otherwise
 *
 * On iOS, we need to request "Always" permission for background tracking.
 * On Android, we need "Allow all the time" permission.
 *
 * The permission flow:
 * 1. First request "When in use" (foreground)
 * 2. Then request "Always" (background) - iOS shows system dialog
 * 3. Android shows separate dialog for background permission
 */
export async function requestLocationPermissions(): Promise<boolean> {
  try {
    // First, check if we already have permissions
    const { status: foregroundStatus } = await Location.getForegroundPermissionsAsync();

    if (foregroundStatus !== "granted") {
      // Request foreground permission first
      const { status: newForegroundStatus } = await Location.requestForegroundPermissionsAsync();

      if (newForegroundStatus !== "granted") {
        console.warn("Foreground location permission denied");
        return false;
      }
    }

    // Now request background permission
    // On iOS, this shows a system dialog that cannot be customized
    // On Android, this shows a separate permission dialog
    const { status: backgroundStatus } = await Location.getBackgroundPermissionsAsync();

    if (backgroundStatus !== "granted") {
      const { status: newBackgroundStatus } = await Location.requestBackgroundPermissionsAsync();

      if (newBackgroundStatus !== "granted") {
        console.warn("Background location permission denied");
        // We can still track in foreground, so return true
        // The caller should handle this case
        return false;
      }
    }

    return true;
  } catch (error) {
    console.error("Error requesting location permissions:", error);
    return false;
  }
}

/**
 * Check if location permissions are granted
 * Returns object with foreground and background status
 */
export async function checkLocationPermissions(): Promise<{
  foreground: boolean;
  background: boolean;
}> {
  try {
    const foreground = await Location.getForegroundPermissionsAsync();
    const background = await Location.getBackgroundPermissionsAsync();

    return {
      foreground: foreground.status === "granted",
      background: background.status === "granted",
    };
  } catch (error) {
    console.error("Error checking location permissions:", error);
    return { foreground: false, background: false };
  }
}

/**
 * Start location tracking in foreground
 *
 * This is the primary method for foreground tracking.
 * Returns a subscription that can be used to stop tracking.
 *
 * Configuration:
 * - accuracy: Location.Accuracy.BestForNavigation (highest accuracy)
 * - timeInterval: How often to check for updates (not guaranteed)
 * - distanceInterval: Minimum distance change to trigger update
 *
 * Note: iOS and Android handle these intervals differently.
 * iOS is more strict about battery usage and may throttle updates.
 */
export async function startForegroundTracking(
  onLocationUpdate: (location: GPSPoint) => void,
  options: {
    timeInterval?: number;
    distanceInterval?: number;
  } = {}
): Promise<Location.LocationSubscription | null> {
  try {
    const hasPermissions = await requestLocationPermissions();
    if (!hasPermissions) {
      console.error("Location permissions not granted");
      return null;
    }

    // Configure location options
    // BestForNavigation is the highest accuracy setting
    // This is important for activities like skiing where accuracy matters
    const locationOptions: Location.LocationOptions = {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: options.timeInterval ?? 1000, // 1 second
      distanceInterval: options.distanceInterval ?? 0, // No minimum distance
      // Enable high accuracy mode (uses more battery but better for activities)
      mayShowUserSettingsDialog: true,
    };

    // Start watching position
    const subscription = await Location.watchPositionAsync(locationOptions, (location) => {
      // Convert Expo Location object to our GPSPoint format
      const gpsPoint: GPSPoint = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        altitude: location.coords.altitude ?? null,
        horizontalAccuracy: location.coords.accuracy ?? -1,
        verticalAccuracy: location.coords.altitudeAccuracy ?? null,
        speed: location.coords.speed ?? -1,
        timestamp: location.timestamp,
      };

      onLocationUpdate(gpsPoint);
    });

    return subscription;
  } catch (error) {
    console.error("Error starting foreground tracking:", error);
    return null;
  }
}

/**
 * Stop foreground location tracking
 */
export function stopForegroundTracking(subscription: Location.LocationSubscription | null): void {
  if (subscription) {
    subscription.remove();
  }
}

/**
 * Start background location tracking
 *
 * BACKGROUND TRACKING IMPLEMENTATION:
 *
 * iOS:
 * - Uses expo-task-manager to define a background task
 * - Task runs when location updates are available
 * - iOS throttles background updates to save battery
 * - Updates may be delayed or batched
 *
 * Android:
 * - Uses foreground service (required for reliable background tracking)
 * - Foreground service shows a persistent notification
 * - More reliable than iOS but requires notification
 *
 * IMPORTANT: Background tracking must be defined in app.json
 * and the task must be registered before starting.
 */
export async function startBackgroundTracking(
  onLocationUpdate: (location: GPSPoint) => void
): Promise<boolean> {
  try {
    const hasPermissions = await requestLocationPermissions();
    if (!hasPermissions) {
      console.error("Location permissions not granted");
      return false;
    }

    // Check if task is already defined
    const isTaskDefined = TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK);

    if (!isTaskDefined) {
      console.error("Background location task not defined. Make sure it is registered in the app.");
      return false;
    }

    // Start background location updates
    // Note: For battery optimization, we could use lower accuracy in background
    // but BestForNavigation is important for skiing accuracy
    // Battery optimization is handled via sampling interval in foreground
    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000, // 1 second - iOS may throttle this
      distanceInterval: 0, // No minimum distance
      // Android-specific: foreground service configuration
      foregroundService: {
        notificationTitle: "GPS Tracking Active",
        notificationBody: "Tracking your location in the background",
        notificationColor: "#000000",
      },
      // Pauses updates automatically when app is inactive (iOS)
      pausesUpdatesAutomatically: false,
      // Deferred updates for battery efficiency (iOS)
      // In cold weather or low battery, we could increase this to save battery
      deferredUpdatesInterval: 0, // 0 = no deferral (can be increased for battery savings)
    });

    return true;
  } catch (error) {
    console.error("Error starting background tracking:", error);
    return false;
  }
}

/**
 * Stop background location tracking
 */
export async function stopBackgroundTracking(): Promise<void> {
  try {
    const isTaskDefined = TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK);
    if (isTaskDefined) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch (error) {
    console.error("Error stopping background tracking:", error);
  }
}

/**
 * Define the background location task
 *
 * This must be called before starting background tracking.
 * The task receives location updates and calls the callback.
 *
 * NOTE: This should be called at the app level (in App.tsx or index.ts)
 * before any screens try to use background tracking.
 */
export function defineBackgroundLocationTask(onLocationUpdate: (location: GPSPoint) => void): void {
  TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      console.error("Background location task error:", error);
      return;
    }

    if (data) {
      const { locations } = data as { locations: Location.LocationObject[] };

      // Process each location update
      locations.forEach((location) => {
        const gpsPoint: GPSPoint = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          altitude: location.coords.altitude ?? null,
          horizontalAccuracy: location.coords.accuracy ?? -1,
          verticalAccuracy: location.coords.altitudeAccuracy ?? null,
          speed: location.coords.speed ?? -1,
          timestamp: location.timestamp,
        };

        onLocationUpdate(gpsPoint);
      });
    }
  });
}

/**
 * Get current location (one-time)
 * Useful for initializing map view
 */
export async function getCurrentLocation(): Promise<GPSPoint | null> {
  try {
    const hasPermissions = await checkLocationPermissions();
    if (!hasPermissions.foreground) {
      return null;
    }

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.BestForNavigation,
    });

    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      altitude: location.coords.altitude ?? null,
      horizontalAccuracy: location.coords.accuracy ?? -1,
      verticalAccuracy: location.coords.altitudeAccuracy ?? null,
      speed: location.coords.speed ?? -1,
      timestamp: location.timestamp,
    };
  } catch (error) {
    console.error("Error getting current location:", error);
    return null;
  }
}
