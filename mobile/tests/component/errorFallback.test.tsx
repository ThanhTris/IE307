import React, { useState } from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorFallback } from '../../src/shared/ui/feedback/ErrorFallback';
import { ErrorBoundary as RootErrorBoundary } from '../../src/app/_layout';
import { HelpContext } from '../../src/shared/help/HelpContext';

jest.mock('expo-router', () => ({
  Stack: Object.assign(() => null, { Screen: () => null }),
  useSegments: () => [],
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

class TestBoundary extends React.Component<
  { children: React.ReactNode; onRetryReset: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorFallback
          error={this.state.error}
          screen="room/lobby"
          retry={() => {
            this.props.onRetryReset();
            this.setState({ error: null });
          }}
        />
      );
    }
    return this.props.children;
  }
}

function FlakyChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Sensitive stack trace secret@example.com');
  }
  return <Text>Màn hình bình thường</Text>;
}

function Harness() {
  const [broken, setBroken] = useState(true);
  return (
    <TestBoundary onRetryReset={() => setBroken(false)}>
      <FlakyChild shouldThrow={broken} />
    </TestBoundary>
  );
}

describe('GM-62 ErrorFallback & Error Boundary', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  test('catches render errors without exposing raw stack/message and recovers on retry', async () => {
    const openHelp = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <HelpContext.Provider value={{ open: openHelp }}>
          <Harness />
        </HelpContext.Provider>
      </SafeAreaProvider>,
    );

    expect(screen.getByTestId('error-boundary-fallback')).toBeOnTheScreen();
    expect(screen.getByText('Màn hình gặp sự cố')).toBeOnTheScreen();
    expect(screen.queryByText(/secret@example\.com/)).toBeNull();
    expect(screen.queryByText(/Sensitive stack trace/)).toBeNull();

    // Shared GM-65 help entry is wired from the fallback screen.
    await fireEvent.press(screen.getByRole('button', { name: 'Báo lỗi hoặc cần trợ giúp' }));
    expect(openHelp).toHaveBeenCalledWith(expect.objectContaining({ errorCode: 'UNKNOWN_ERROR', screen: 'room/lobby' }));

    // Pressing Retry reloads the child screen cleanly.
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Màn hình bình thường')).toBeOnTheScreen();
  });

  test('root _layout ErrorBoundary mounts self-contained providers so Help/ReportErrorSheet works even when RootLayout crashes', async () => {
    const retry = jest.fn();
    await render(<RootErrorBoundary error={new Error('root crash')} retry={retry} />);
    expect(screen.getByTestId('error-boundary-fallback')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Báo lỗi hoặc cần trợ giúp' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
