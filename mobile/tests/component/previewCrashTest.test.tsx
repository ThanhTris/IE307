import { fireEvent, render, screen } from '@testing-library/react-native';
import { Component, type ReactNode } from 'react';
import { Text } from 'react-native';
import { PreviewCrashTest } from '../../src/features/account/components/PreviewCrashTest';

class Boundary extends Component<{ children: ReactNode }, { message?: string }> {
  state: { message?: string } = {};
  static getDerivedStateFromError(error: Error) { return { message: error.message }; }
  render() { return this.state.message ? <Text>{this.state.message}</Text> : this.props.children; }
}

const previous = process.env.EXPO_PUBLIC_APP_ENV;
afterEach(() => {
  if (previous === undefined) delete process.env.EXPO_PUBLIC_APP_ENV; else process.env.EXPO_PUBLIC_APP_ENV = previous;
  delete process.env.EXPO_PUBLIC_ALLOW_TEST_CRASH;
});

test.each(['production', 'development'])('a %s build has no test crash button', async env => {
  process.env.EXPO_PUBLIC_APP_ENV = env;
  process.env.EXPO_PUBLIC_ALLOW_TEST_CRASH = '1';
  await render(<PreviewCrashTest />);
  expect(screen.queryByTestId('preview-crash-test-btn')).toBeNull();
  expect(screen.queryByTestId('preview-native-crash-btn')).toBeNull();
});

test('the native crash button needs the opt-in flag on top of the preview build', async () => {
  process.env.EXPO_PUBLIC_APP_ENV = 'staging';
  await render(<PreviewCrashTest />);
  expect(screen.queryByTestId('preview-native-crash-btn')).toBeNull();
  process.env.EXPO_PUBLIC_ALLOW_TEST_CRASH = '1';
  await render(<PreviewCrashTest />);
  expect(screen.getByTestId('preview-native-crash-btn')).toBeOnTheScreen();
});

test('the preview build crashes on the button so the error boundary can report it', async () => {
  process.env.EXPO_PUBLIC_APP_ENV = 'staging';
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  await render(<Boundary><PreviewCrashTest /></Boundary>);
  await fireEvent.press(screen.getByTestId('preview-crash-test-btn'));
  expect(screen.getByText('GM-62 test crash from the preview build')).toBeOnTheScreen();
  quiet.mockRestore();
});
