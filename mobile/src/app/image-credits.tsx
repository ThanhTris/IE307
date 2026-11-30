import { useRouter } from 'expo-router';
import { ImageCreditsScreen } from '../features/account/screens/ImageCreditsScreen';

export default function ImageCreditsRoute() {
  const router = useRouter();
  return (
    <ImageCreditsScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
      onNavigate={path => router.replace(path as never)}
      onHome={() => router.replace('/')}
    />
  );
}
