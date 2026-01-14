/**
 * History Screen
 *
 * Displays list of all past tracking sessions.
 * Features:
 * - List of sessions sorted by date
 * - Quick stats preview
 * - Navigate to session summary
 * - Delete sessions
 */

import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useSession } from "../hooks/useSession";
import { TrackingSession } from "../types";
import { formatDistance, formatSpeed, formatDuration } from "../utils/statistics";

interface HistoryScreenProps {
  navigation: any;
}

export default function HistoryScreen({ navigation }: HistoryScreenProps) {
  const { sessions, loadAllSessions, deleteSession, isLoading } = useSession();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadAllSessions();
  }, [loadAllSessions]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAllSessions();
    setRefreshing(false);
  };

  const handleSessionPress = (session: TrackingSession) => {
    navigation.navigate("SessionSummary", { sessionId: session.id });
  };

  const handleDeleteSession = (session: TrackingSession) => {
    Alert.alert("Delete Session", `Are you sure you want to delete "${session.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteSession(session.id);
        },
      },
    ]);
  };

  const renderSessionItem = ({ item }: { item: TrackingSession }) => {
    const duration = item.endTime ? item.endTime - item.startTime : Date.now() - item.startTime;

    return (
      <TouchableOpacity style={styles.sessionCard} onPress={() => handleSessionPress(item)}>
        <View style={styles.sessionHeader}>
          <Text style={styles.sessionName}>{item.name}</Text>
          <TouchableOpacity onPress={() => handleDeleteSession(item)} style={styles.deleteButton}>
            <Text style={styles.deleteButtonText}>×</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sessionDate}>{new Date(item.startTime).toLocaleString()}</Text>

        <View style={styles.sessionStats}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{formatDistance(item.totalDistance)}</Text>
            <Text style={styles.statLabel}>Distance</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{formatSpeed(item.maxSpeed)}</Text>
            <Text style={styles.statLabel}>Max Speed</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{formatDuration(duration)}</Text>
            <Text style={styles.statLabel}>Duration</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{item.numberOfDescents}</Text>
            <Text style={styles.statLabel}>Descents</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (isLoading && sessions.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text>Loading sessions...</Text>
      </View>
    );
  }

  if (sessions.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No sessions yet</Text>
        <Text style={styles.emptySubtext}>Start tracking to create your first session</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>Go to Tracking</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={sessions}
        renderItem={renderSessionItem}
        keyExtractor={(item) => item.id}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        contentContainerStyle={styles.listContent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 14,
    color: "#666",
    marginBottom: 20,
    textAlign: "center",
  },
  listContent: {
    padding: 10,
  },
  sessionCard: {
    backgroundColor: "#fff",
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  sessionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 5,
  },
  sessionName: {
    fontSize: 18,
    fontWeight: "600",
    flex: 1,
  },
  deleteButton: {
    width: 30,
    height: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  deleteButtonText: {
    fontSize: 24,
    color: "#F44336",
    fontWeight: "bold",
  },
  sessionDate: {
    fontSize: 12,
    color: "#666",
    marginBottom: 10,
  },
  sessionStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  statItem: {
    alignItems: "center",
  },
  statValue: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 10,
    color: "#666",
  },
  backButton: {
    marginTop: 20,
    padding: 15,
    backgroundColor: "#2196F3",
    borderRadius: 10,
    minWidth: 150,
    alignItems: "center",
  },
  backButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
