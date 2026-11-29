import { useRouter } from 'expo-router';
import { useRoomRepository } from '../../bootstrap/RoomRepositoryProvider';
import { RequireActiveSession } from '../../features/auth/components/RequireActiveSession';
import { DishImageCreditsScreen } from '../../features/account/screens/DishImageCreditsScreen';

export default function DishImageCreditsRoute() {
  const router = useRouter();
  const { user, readDishImageCredits } = useRoomRepository();
  return <RequireActiveSession onHome={() => router.replace('/')}>
    <DishImageCreditsScreen key={user?.id + ':' + user?.isGuest} readCredits={readDishImageCredits}
      onBack={() => { if (router.canGoBack()) router.back(); else router.replace('/profile'); }} />
  </RequireActiveSession>;
}
