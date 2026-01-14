/**
 * Session Summary Screen
 *
 * Displays detailed information about a completed tracking session.
 * Features:
 * - Session statistics
 * - Map with full track
 * - List of segments (runs/descents)
 * - Elevation profile (future enhancement)
 */

import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import MapView, { Polyline, Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { useSession } from "../hooks/useSession";
import { formatDistance, formatSpeed, formatDuration, formatElevation } from "../utils/statistics";
import { TrackingSession } from "../types";

interface SessionSummaryScreenProps {
  route: {
    params: {
      sessionId: string;
    };
  };
  navigation: any;
}

export default function SessionSummaryScreen({ route, navigation }: SessionSummaryScreenProps) {
  const { sessionId } = route.params;
  const { session, loadSession, isLoading } = useSession();
  const [mapRegion, setMapRegion] = useState<any>(null);

  useEffect(() => {
    loadSession(sessionId);
  }, [sessionId, loadSession]);

  // Calculate map region from session points
  useEffect(() => {
    if (session && session.points.length > 0) {
      const latitudes = session.points.map((p) => p.latitude);
      const longitudes = session.points.map((p) => p.longitude);

      const minLat = Math.min(...latitudes);
      const maxLat = Math.max(...latitudes);
      const minLon = Math.min(...longitudes);
      const maxLon = Math.max(...longitudes);

      const latDelta = (maxLat - minLat) * 1.2; // Add 20% padding
      const lonDelta = (maxLon - minLon) * 1.2;

      setMapRegion({
        latitude: (minLat + maxLat) / 2,
        longitude: (minLon + maxLon) / 2,
        latitudeDelta: Math.max(latDelta, 0.01),
        longitudeDelta: Math.max(lonDelta, 0.01),
      });
    }
  }, [session]);

  if (isLoading || !session) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text>Loading session...</Text>
      </View>
    );
  }

  const polylineCoordinates = session.points.map((point) => ({
    latitude: point.latitude,
    longitude: point.longitude,
  }));

  return (
    <ScrollView style={styles.container}>
      {/* Map */}
      {mapRegion && (
        <MapView
          style={styles.map}
          provider={PROVIDER_GOOGLE}
          region={mapRegion}
          scrollEnabled={true}
          zoomEnabled={true}
        >
          {polylineCoordinates.length > 1 && (
            <Polyline coordinates={polylineCoordinates} strokeColor="#007AFF" strokeWidth={4} />
          )}
          {session.points.length > 0 && (
            <>
              <Marker
                coordinate={{
                  latitude: session.points[0].latitude,
                  longitude: session.points[0].longitude,
                }}
                title="Start"
                pinColor="green"
              />
              <Marker
                coordinate={{
                  latitude: session.points[session.points.length - 1].latitude,
                  longitude: session.points[session.points.length - 1].longitude,
                }}
                title="End"
                pinColor="red"
              />
            </>
          )}
        </MapView>
      )}

      {/* Session Info */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Session Information</Text>
        <Text style={styles.sessionName}>{session.name}</Text>
        <Text style={styles.sessionDate}>{new Date(session.startTime).toLocaleString()}</Text>
      </View>

      {/* Statistics */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Statistics</Text>
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatDistance(session.totalDistance)}</Text>
            <Text style={styles.statLabel}>Total Distance</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatSpeed(session.maxSpeed)}</Text>
            <Text style={styles.statLabel}>Max Speed</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatElevation(session.totalElevationGain)}</Text>
            <Text style={styles.statLabel}>Elevation Gain</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatElevation(session.totalElevationLoss)}</Text>
            <Text style={styles.statLabel}>Elevation Loss</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>
              {formatDuration(session.endTime ? session.endTime - session.startTime : 0)}
            </Text>
            <Text style={styles.statLabel}>Duration</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatDuration(session.movingTime)}</Text>
            <Text style={styles.statLabel}>Moving Time</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{session.numberOfDescents}</Text>
            <Text style={styles.statLabel}>Descents</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatSpeed(session.averageSpeed)}</Text>
            <Text style={styles.statLabel}>Avg Speed</Text>
          </View>
        </View>
      </View>

      {/* Segments */}
      {session.segments.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Segments ({session.segments.length})</Text>
          {session.segments.map((segment, index) => (
            <View key={segment.id} style={styles.segmentCard}>
              <Text style={styles.segmentTitle}>
                Segment {index + 1} - {segment.movementType.replace("_", " ")}
              </Text>
              <View style={styles.segmentStats}>
                <Text style={styles.segmentStat}>{formatDistance(segment.distance)}</Text>
                <Text style={styles.segmentStat}>{formatSpeed(segment.maxSpeed)}</Text>
                <Text style={styles.segmentStat}>{formatDuration(segment.duration)}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Back Button */}
      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
        <Text style={styles.backButtonText}>Back</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  map: {
    height: 300,
    width: "100%",
  },
  section: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 15,
  },
  sessionName: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 5,
  },
  sessionDate: {
    fontSize: 14,
    color: "#666",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  statCard: {
    width: "48%",
    backgroundColor: "#f5f5f5",
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
    alignItems: "center",
  },
  statValue: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 5,
  },
  statLabel: {
    fontSize: 12,
    color: "#666",
    textAlign: "center",
  },
  segmentCard: {
    backgroundColor: "#f5f5f5",
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  segmentTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 10,
    textTransform: "capitalize",
  },
  segmentStats: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  segmentStat: {
    fontSize: 14,
    color: "#666",
  },
  backButton: {
    margin: 20,
    padding: 15,
    backgroundColor: "#2196F3",
    borderRadius: 10,
    alignItems: "center",
  },
  backButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
