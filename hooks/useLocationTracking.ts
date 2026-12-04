import { useEffect, useState } from 'react';
import { locationTrackingService, LocationPoint, TrackingState } from '@/utils/locationTracking';

export function useLocationTracking() {
  const [trackingState, setTrackingState] = useState<TrackingState>(() =>
    locationTrackingService.getState()
  );

  useEffect(() => {
    const unsubscribe = locationTrackingService.subscribe((newState) => {
      setTrackingState(newState);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  return {
    ...trackingState,
    startTracking: (shiftId: number, startKm: number, initialPoints?: LocationPoint[], kind?: 'trip' | 'work_shift' | 'manual_trip') =>
      locationTrackingService.startTracking(shiftId, startKm, initialPoints, kind),
    stopTracking: () => locationTrackingService.stopTracking(),
  };
}
