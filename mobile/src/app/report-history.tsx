import { useRouter } from 'expo-router';
import { ErrorReportHistoryScreen } from '../features/support/screens/ErrorReportHistoryScreen';

/** Open to everyone: reports can be sent without signing in, so the history can be read without it too. */
export default function ReportHistoryRoute() {
  const router = useRouter();
  return <ErrorReportHistoryScreen onBack={() => { if (router.canGoBack()) router.back(); else router.replace('/profile'); }} />;
}
