/**
 * Tracking Screen
 * 
 * Main screen for GPS tracking.
 * Features:
 * - Map view with live tracking polyline
 * - Start/Stop tracking button
 * - Pause/Resume functionality
 * - Real-time statistics display
 * - Current location marker
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import MapView, { Polyline, Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useLocationTracking } from '../hooks/useLocationTracking';
import { getCurrentLocation } from '../services/locationService';
import { formatDistance, formatSpeed, formatDuration } from '../utils/statistics';
import { GPSPoint } from '../types';

interface TrackingScreenProps {
  navigation: any;
}

export default function TrackingScreen({ navigation }: TrackingScreenProps) {
  const {
    isTracking,
    isPaused,
    currentSession,
    points,
    startTracking,
    stopTracking,
    pauseTracking,
    resumeTracking,
    isLoading,
  } = useLocationTracking();
  
  const [mapRegion, setMapRegion] = useState({
    latitude: 37.78825,
    longitude: -122.4324,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  });
  const [currentLocation, setCurrentLocation] = useState<GPSPoint | null>(null);
  
  // Load current location on mount
  useEffect(() => {
    getCurrentLocation().then((location) => {
      if (location) {
        setCurrentLocation(location);
        setMapRegion({
          latitude: location.latitude,
          longitude: location.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
      }
    });
  }, []);
  
  // Update map region when new points are added
  useEffect(() => {
    if (points.length > 0) {
      const lastPoint = points[points.length - 1];
      setMapRegion((prev) => ({
        ...prev,
        latitude: lastPoint.latitude,
        longitude: lastPoint.longitude,
      }));
    }
  }, [points]);
  
  const handleStartTracking = async () => {
    const started = await startTracking();
    if (!started) {
      Alert.alert(
        'Error',
        'Failed to start tracking. Please check location permissions.'
      );
    }
  };
  
  const handleStopTracking = async () => {
    Alert.alert(
      'Stop Tracking',
      'Are you sure you want to stop tracking?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop',
          style: 'destructive',
          onPress: async () => {
            await stopTracking();
            if (currentSession) {
              navigation.navigate('SessionSummary', { sessionId: currentSession.id });
            }
          },
        },
      ]
    );
  };
  
  const handlePauseResume = async () => {
    if (isPaused) {
      await resumeTracking();
    } else {
      await pauseTracking();
    }
  };
  
  // Convert points to map coordinates
  const polylineCoordinates = points.map((point) => ({
    latitude: point.latitude,
    longitude: point.longitude,
  }));
  
  return (
    <View style={styles.container}>
      {/* Map View */}
      <MapView
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        region={mapRegion}
        showsUserLocation={true}
        showsMyLocationButton={true}
        followsUserLocation={isTracking && !isPaused}
      >
        {/* Draw polyline of tracked path */}
        {polylineCoordinates.length > 1 && (
          <Polyline
            coordinates={polylineCoordinates}
            strokeColor="#007AFF"
            strokeWidth={4}
          />
        )}
        
        {/* Markers for start and end points */}
        {points.length > 0 && (
          <>
            <Marker
              coordinate={{
                latitude: points[0].latitude,
                longitude: points[0].longitude,
              }}
              title="Start"
              pinColor="green"
            />
            {!isTracking && points.length > 1 && (
              <Marker
                coordinate={{
                  latitude: points[points.length - 1].latitude,
                  longitude: points[points.length - 1].longitude,
                }}
                title="End"
                pinColor="red"
              />
            )}
          </>
        )}
      </MapView>
      
      {/* Statistics Overlay */}
      {currentSession && (
        <View style={styles.statsOverlay}>
          <Text style={styles.statsTitle}>Session Stats</Text>
          <View style={styles.statsRow}>
            <Text style={styles.statLabel}>Distance:</Text>
            <Text style={styles.statValue}>
              {formatDistance(currentSession.totalDistance)}
            </Text>
          </View>
          <View style={styles.statsRow}>
            <Text style={styles.statLabel}>Max Speed:</Text>
            <Text style={styles.statValue}>
              {formatSpeed(currentSession.maxSpeed)}
            </Text>
          </View>
          <View style={styles.statsRow}>
            <Text style={styles.statLabel}>Elevation Gain:</Text>
            <Text style={styles.statValue}>
              {currentSession.totalElevationGain.toFixed(0)} m
            </Text>
          </View>
          <View style={styles.statsRow}>
            <Text style={styles.statLabel}>Duration:</Text>
            <Text style={styles.statValue}>
              {formatDuration(
                currentSession.endTime
                  ? currentSession.endTime - currentSession.startTime
                  : Date.now() - currentSession.startTime
              )}
            </Text>
          </View>
        </View>
      )}
      
      {/* Control Buttons */}
      <View style={styles.controls}>
        {!isTracking ? (
          <TouchableOpacity
            style={[styles.button, styles.startButton]}
            onPress={handleStartTracking}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Start Tracking</Text>
            )}
          </TouchableOpacity>
        ) : (
          <View style={styles.trackingControls}>
            <TouchableOpacity
              style={[styles.button, styles.pauseButton]}
              onPress={handlePauseResume}
            >
              <Text style={styles.buttonText}>
                {isPaused ? 'Resume' : 'Pause'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.stopButton]}
              onPress={handleStopTracking}
            >
              <Text style={styles.buttonText}>Stop</Text>
            </TouchableOpacity>
          </View>
        )}
        
        {/* Navigation to History */}
        <TouchableOpacity
          style={[styles.button, styles.historyButton]}
          onPress={() => navigation.navigate('History')}
        >
          <Text style={styles.buttonText}>History</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  statsOverlay: {
    position: 'absolute',
    top: 50,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    padding: 15,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  statsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  controls: {
    position: 'absolute',
    bottom: 30,
    left: 20,
    right: 20,
    flexDirection: 'column',
    gap: 10,
  },
  trackingControls: {
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  startButton: {
    backgroundColor: '#4CAF50',
  },
  pauseButton: {
    backgroundColor: '#FF9800',
    flex: 1,
  },
  stopButton: {
    backgroundColor: '#F44336',
    flex: 1,
  },
  historyButton: {
    backgroundColor: '#2196F3',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
