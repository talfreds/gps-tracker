# GPS Tracker - Production-Quality Mobile Tracking Application

A production-ready GPS tracking mobile application built with React Native and Expo. Designed to be generic but optimized for high-speed activities like alpine skiing, with the flexibility to be specialized for hiking, cycling, running, or other activities.

## Features

### Core Functionality
- **High-Accuracy GPS Tracking**: Uses Expo Location with BestForNavigation accuracy
- **Foreground & Background Tracking**: Properly configured for both iOS and Android
- **Intelligent Point Recording**: Heuristics-based filtering to avoid GPS noise and save battery
- **Movement Classification**: Automatic detection of uphill, downhill, flat, and lift-like movement
- **Run Segmentation**: Automatic segmentation of movement into discrete periods (e.g., ski runs)
- **Session Management**: Start/stop/pause/resume tracking sessions with local persistence
- **Derived Metrics**: Distance, elevation gain/loss, speed, time, and more

### UI Features
- **Live Map View**: Real-time tracking with polyline drawing
- **Session Statistics**: Real-time stats overlay during tracking
- **Session Summary**: Detailed view of completed sessions with map and metrics
- **Session History**: List of all past sessions with quick stats

## Architecture

### Project Structure
```
GPS_TRACKER/
├── services/          # Core business logic
│   ├── locationService.ts    # GPS permissions and location updates
│   ├── trackingService.ts    # Tracking orchestration with heuristics
│   └── sessionService.ts     # Session management and persistence
├── hooks/             # React hooks
│   ├── useLocationTracking.ts  # Main tracking hook
│   └── useSession.ts           # Session data management hook
├── utils/             # Utility functions
│   ├── gpsFilters.ts           # GPS accuracy and noise filtering
│   ├── movementClassification.ts  # Movement type classification
│   └── statistics.ts           # Metrics calculation
├── screens/           # UI screens
│   ├── TrackingScreen.tsx      # Main tracking screen with map
│   ├── SessionSummaryScreen.tsx # Session details view
│   └── HistoryScreen.tsx        # Session history list
├── types/             # TypeScript type definitions
│   └── index.ts
└── App.tsx            # Main app component with navigation
```

### Key Design Decisions

#### GPS Accuracy & Battery Optimization
- **Not Continuous Recording**: Points are only recorded when heuristics pass:
  - Minimum speed threshold (0.5 m/s = ~1.8 km/h)
  - Minimum distance delta (5 meters)
  - Accuracy filtering (rejects points with >50m horizontal accuracy)
- **Sampling Interval**: 1 second (configurable)
- **No Wake Locks**: Relies on platform-native background location APIs

#### Movement Classification
The app uses generic movement classification that works for various activities:
- **Stationary**: Speed < threshold
- **Moving Uphill**: Positive vertical speed > 0.3 m/s
- **Moving Downhill**: Negative vertical speed < -0.3 m/s
- **Lift-like**: Low horizontal speed (< 2 m/s) + sustained altitude gain
- **Flat**: Movement without significant vertical change

#### Background Tracking
- **iOS**: Uses background location tasks (expo-task-manager). iOS throttles updates to save battery.
- **Android**: Uses foreground service with persistent notification (required by Android).

## Setup Instructions

### Prerequisites
- Node.js 18+ and npm
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator (macOS) or Android Emulator, or Expo Go app on physical device

### Installation

1. **Install dependencies** (already done if you ran the setup):
```bash
npm install
```

2. **Configure for your platform**:

   For **iOS development**, you may need to:
   - Configure `app.json` with your bundle identifier
   - Set up Apple Developer account for background location permissions

   For **Android development**:
   - The permissions are already configured in `app.json`
   - Background location requires "Allow all the time" permission (user must grant)

3. **Start the development server**:
```bash
npm start
```

4. **Run on device/simulator**:
```bash
# iOS (requires macOS)
npm run ios

# Android
npm run android

# Or scan QR code with Expo Go app
```

### Important Configuration Notes

#### Background Location Permissions
The app requests both foreground and background location permissions. On first launch:
- **iOS**: You'll see two permission dialogs:
  1. "When in Use" permission
  2. "Always Allow" permission (required for background)
- **Android**: You'll see permission dialogs that may require navigating to system settings for "Allow all the time"

#### App Store Review Considerations
For iOS App Store submission:
- Background location usage must be justified in App Store Connect
- The app should clearly explain why background location is needed
- Consider adding a settings screen to let users disable background tracking

## Usage

### Starting a Tracking Session
1. Open the app
2. Grant location permissions when prompted
3. Tap "Start Tracking"
4. The map will show your current location and draw a polyline as you move

### During Tracking
- View real-time statistics in the overlay
- Tap "Pause" to temporarily stop recording (GPS continues, points not recorded)
- Tap "Resume" to continue recording
- The map automatically follows your location

### Stopping a Session
1. Tap "Stop"
2. Confirm in the dialog
3. You'll be taken to the Session Summary screen

### Viewing History
- Tap "History" from the tracking screen
- View all past sessions with quick stats
- Tap a session to see full details
- Swipe or use delete button to remove sessions

## Configuration

### Adjusting Tracking Parameters
Edit `types/index.ts` to modify `DEFAULT_TRACKING_CONFIG`:

```typescript
export const DEFAULT_TRACKING_CONFIG: TrackingConfig = {
  samplingIntervalMs: 1000,        // How often to check for updates
  minSpeedThreshold: 0.5,          // Minimum speed to consider moving
  minDistanceDelta: 5,              // Minimum distance to record point
  maxTimeBetweenPoints: 30000,      // Auto-pause threshold
  maxHorizontalAccuracy: 50,       // Reject points with poor accuracy
  // ... more settings
};
```

### Activity-Specific Tuning
For different activities, adjust thresholds:

**Skiing** (current defaults):
- High speed threshold tolerance
- Aggressive noise filtering
- Fast segment detection

**Hiking**:
- Lower speed threshold (0.3 m/s)
- More lenient accuracy (100m)
- Longer segment minimums

**Cycling**:
- Medium speed threshold (1.0 m/s)
- Standard accuracy (50m)
- Focus on distance-based segmentation

## Technical Details

### GPS Heuristics Explained

#### Why Not Record Every Point?
GPS sensors produce noisy data, especially in challenging conditions:
- Cold weather affects battery and GPS chip performance
- Urban canyons cause signal reflection (multipath)
- Dense tree cover attenuates signals
- High speed makes position changes rapid

#### Recording Criteria
A point is recorded if:
1. **Accuracy Check**: Horizontal accuracy < 50m (configurable)
2. **Distance Check**: Moved > 5m since last point, OR
3. **Speed Check**: Speed > 0.5 m/s

This prevents:
- Recording GPS noise when stationary
- Wasting battery on unnecessary recordings
- Storing inaccurate positions

### Background Tracking Implementation

#### iOS
- Uses `expo-task-manager` to define background location task
- Task name: `background-location-task`
- iOS automatically throttles updates to save battery
- Updates may be delayed or batched by iOS

#### Android
- Uses foreground service (required for reliable background tracking)
- Shows persistent notification: "GPS Tracking Active"
- More reliable than iOS but requires notification
- User can dismiss notification but service continues

### Data Persistence

Currently uses **AsyncStorage** for simplicity:
- Sessions stored as JSON
- Key format: `session:{sessionId}`
- Session list: `sessions:list`

**Future Migration Path**: For production with many sessions, consider:
- `expo-sqlite` for better performance
- IndexedDB for web support
- Backend sync for cloud storage

## Extension Points

### Backend Integration
The codebase is designed for easy backend integration:

1. **Session Sync**: Add API calls in `sessionService.ts`
2. **Real-time Updates**: WebSocket support in `trackingService.ts`
3. **User Authentication**: Add auth context/provider
4. **Social Features**: Extend session types with sharing capabilities

### Future Enhancements
- **Elevation Profile**: Graph showing altitude over time
- **Speed Profile**: Graph showing speed over distance
- **Export**: GPX/KML export for external tools
- **Offline Maps**: Cache map tiles for offline use
- **Custom Activities**: Activity-specific presets
- **Social Sharing**: Share sessions with friends
- **Challenges**: Compete with other users

## Troubleshooting

### Location Permissions Not Working
- **iOS**: Check Info.plist permissions in `app.json`
- **Android**: Verify permissions in `app.json` and check device settings
- **Expo Go**: Some background features may not work in Expo Go; use development build

### Background Tracking Not Working
- **iOS**: Background location requires "Always" permission
- **Android**: Foreground service notification must be visible
- **Testing**: Background tracking is difficult to test in simulator; use physical device

### Poor GPS Accuracy
- Check device GPS settings (High Accuracy mode on Android)
- Ensure device has clear view of sky
- Cold weather can affect GPS performance
- Urban canyons and dense tree cover reduce accuracy

### Battery Drain
- The app uses heuristics to minimize battery usage
- Background tracking will use more battery (expected)
- Consider reducing `samplingIntervalMs` if battery is critical
- iOS automatically throttles background updates

## Development Notes

### Code Quality
- **TypeScript**: Strict mode enabled
- **Comments**: Extensive inline documentation for mobile-specific concepts
- **Error Handling**: Defensive handling of GPS inaccuracies
- **Platform Awareness**: iOS and Android differences clearly documented

### Testing Recommendations
1. **Physical Device**: GPS tracking requires real device (simulators have limited GPS)
2. **Different Conditions**: Test in various environments (urban, rural, cold weather)
3. **Background Testing**: Test background tracking by putting app in background
4. **Permission Flow**: Test permission denial scenarios
5. **Battery Impact**: Monitor battery usage during extended tracking

## License

This project is provided as-is for educational and development purposes.

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review inline code comments
3. Consult Expo Location documentation
4. Review React Native Maps documentation

---

**Built with**: React Native, Expo, TypeScript, React Navigation, React Native Maps
