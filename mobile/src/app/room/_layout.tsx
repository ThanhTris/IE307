import { useEffect } from 'react';
import { Stack, useGlobalSearchParams, useNavigation, usePathname, type ErrorBoundaryProps } from 'expo-router';
import { useRoomRepository } from '../../bootstrap/RoomRepositoryProvider';
import { usePendingRoomTracking } from '../../features/rooms/hooks/usePendingRoomTracking';
import { ErrorFallback } from '../../shared/ui/feedback/ErrorFallback';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorFallback error={error} retry={retry} screen="room" />;
}

export default function RoomLayout() {
  const navigation = useNavigation();
  const userId = useRoomRepository().user?.id;
  const { roomId } = useGlobalSearchParams<{ roomId?: string }>();
  usePendingRoomTracking(usePathname(), userId, typeof roomId === 'string' ? roomId : undefined);
  // Swiping right on a flashcard is "Ăn được": while voting, iOS must not read it as the swipe-back of the whole room group.
  // The only back swipe in the room group is the app's own edge swipe on the join page, so this group has none of iOS's.
  useEffect(() => { navigation.setOptions({ gestureEnabled: false, fullScreenGestureEnabled: false }); }, [navigation]);
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false, animation: 'none' }}>
    <Stack.Screen name="vote" options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
    <Stack.Screen name="final-round" options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
  </Stack>;
}
