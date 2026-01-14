# Implementation Notes

## Critical Implementation Details

### Background Location Task Setup

The background location task is defined in `TrackingService` constructor. This ensures it's available when background tracking starts. The task receives location updates and forwards them to `handleLocationUpdate`, which then calls the registered callbacks.

**Important**: The background task must be defined before starting background tracking. The singleton pattern ensures this happens only once.

### GPS Heuristics Flow

1. **Location Update Received** → `handleLocationUpdate` in `TrackingService`
2. **Filter Check** → `shouldRecordPoint` (accuracy, distance, speed)
3. **Point Creation** → `createTrackingPoint` (adds derived data)
4. **Movement Classification** → `classifyMovementType`
5. **Callback** → `onPointRecorded` → Hook updates state
6. **Session Update** → `addPointToCurrentSession` → Persisted to AsyncStorage

### Session Persistence Strategy

- Sessions are saved to AsyncStorage after each point is added
- This ensures data isn't lost if app crashes
- For better performance with many sessions, consider SQLite migration
- Session list is maintained separately for quick loading

### Movement Classification Logic

Classification happens at two levels:

1. **Point-level**: Each point is classified based on speed and altitude change
2. **Segment-level**: Points are grouped into segments when movement type changes

Segments are recalculated:

- Periodically during tracking (in `updateSessionWithPoints`)
- When tracking stops (final segmentation)
- When viewing session summary

### Platform-Specific Considerations

#### iOS

- Background location requires "Always" permission
- iOS throttles background updates automatically
- App Review will scrutinize background location usage justification
- Consider adding a settings toggle to disable background tracking

#### Android

- Background location requires "Allow all the time" permission
- Foreground service shows persistent notification (cannot be dismissed)
- More permissive than iOS but still requires user approval
- Notification is required by Android for background location

### Battery Optimization Strategies

1. **Heuristic Filtering**: Only record meaningful points
2. **No Continuous Recording**: Time-based sampling with distance/speed checks
3. **Platform Throttling**: Rely on iOS/Android native throttling
4. **No Wake Locks**: Use platform-native background APIs

### Error Handling

- GPS accuracy issues: Points filtered out automatically
- Permission denial: User-friendly error messages
- Network issues: Not applicable (local-only for now)
- Storage issues: Errors logged, app continues

### Testing Recommendations

1. **Physical Device Required**: GPS tracking doesn't work well in simulators
2. **Test Permission Flows**: Deny permissions, grant later, etc.
3. **Test Background**: Put app in background, verify tracking continues
4. **Test Edge Cases**: No GPS signal, poor accuracy, rapid movement
5. **Battery Testing**: Monitor battery usage during extended sessions

## Code Organization Principles

### Separation of Concerns

- **Services**: Business logic, no UI dependencies
- **Hooks**: React state management, UI coordination
- **Utils**: Pure functions, no side effects
- **Screens**: UI only, delegates to hooks/services

### Type Safety

- All types defined in `types/index.ts`
- Strict TypeScript enabled
- No `any` types (except in MovementType enum conversion - could be improved)

### Comments

- Extensive comments for mobile-specific concepts
- Platform differences clearly documented
- GPS accuracy and battery considerations explained
- Future extension points marked

## Known Limitations

1. **AsyncStorage Performance**: May be slow with many sessions (100+)
2. **Background Task Callback**: Must be set before background tracking starts
3. **No Offline Maps**: Requires internet for map tiles
4. **No Sensor Integration**: Only GPS, no heart rate, cadence, etc.
5. **No Real-time Sync**: Local-only, no backend integration yet

## Migration Paths

### From AsyncStorage to SQLite

1. Install `expo-sqlite`
2. Create migration script to move existing sessions
3. Update `sessionService.ts` to use SQLite
4. Add indexes for performance

### Adding Backend Sync

1. Create `services/apiService.ts`
2. Add sync methods to `sessionService.ts`
3. Implement conflict resolution
4. Add offline queue for failed uploads

### Adding Activity Presets

1. Extend `TrackingConfig` with activity type
2. Create preset configurations
3. Add UI for selecting activity
4. Store activity type with session

## Performance Considerations

### Current Optimizations

- Heuristic filtering reduces stored points
- Segments calculated on-demand
- Statistics computed incrementally
- Map region updates only when needed

### Future Optimizations

- Debounce map updates
- Virtualize session list
- Lazy load session details
- Cache computed statistics

## Security Considerations

### Current State

- No authentication (local-only)
- No encryption of stored data
- No network communication

### For Production

- Encrypt sensitive session data
- Add user authentication
- Secure API communication
- Privacy policy and terms

## Deployment Checklist

### Pre-Deployment

- [ ] Test on physical iOS device
- [ ] Test on physical Android device
- [ ] Verify background tracking works
- [ ] Test permission flows
- [ ] Verify battery usage is acceptable
- [ ] Test with poor GPS conditions
- [ ] Test app backgrounding/foregrounding

### App Store Submission

- [ ] Write App Store description explaining background location
- [ ] Prepare screenshots showing location usage
- [ ] Add privacy policy
- [ ] Test on multiple devices
- [ ] Verify no crashes in production build

### Post-Deployment

- [ ] Monitor crash reports
- [ ] Monitor battery usage reports
- [ ] Collect user feedback
- [ ] Monitor permission grant rates
