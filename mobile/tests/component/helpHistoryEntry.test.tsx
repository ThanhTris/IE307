import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { HelpProvider } from '../../src/features/support/HelpProvider';
import { useHelp } from '../../src/shared/help/HelpContext';
import { ToastProvider } from '../../src/shared/ui/feedback/Toast';
import { AppButton } from '../../src/shared/ui';
import { lightColors } from '../../src/shared/theme/tokens';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const Opener = () => { const help = useHelp(); return <AppButton label="mở trợ giúp" onPress={() => help?.open()} colors={lightColors} />; };
const mount = (canOpenHistory?: boolean) => render(
  <SafeAreaProvider initialMetrics={metrics}><ToastProvider>
    <HelpProvider segments={['profile']} canOpenHistory={canOpenHistory}><Opener /></HelpProvider>
  </ToastProvider></SafeAreaProvider>,
);

test('Trợ giúp offers "Lịch sử báo lỗi" and opens that page', async () => {
  await mount();
  await fireEvent.press(screen.getByRole('button', { name: 'mở trợ giúp' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Lịch sử báo lỗi' }));
  expect(router.push).toHaveBeenCalledWith('/report-history');
});

test('on the root error screen there is no navigation, so Trợ giúp does not offer the history page', async () => {
  (router.push as jest.Mock).mockClear();
  await mount(false);
  await fireEvent.press(screen.getByRole('button', { name: 'mở trợ giúp' }));
  expect(screen.getByRole('button', { name: 'Báo lỗi' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Lịch sử báo lỗi' })).toBeNull();
  expect(router.push).not.toHaveBeenCalled();
});
