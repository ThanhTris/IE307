import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppButton } from '../../src/shared/ui';
import { getThemeColors } from '../../src/shared/theme/tokens';

const colors = getThemeColors('light');
const boxStyle = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style);

test.each([['text', colors.primary], ['dangerText', colors.danger]] as const)(
  '%s is tappable words: no box, a 48dp target, still announced as a button', async (variant, color) => {
    const onPress = jest.fn();
    await render(<AppButton label="Quên mật khẩu?" variant={variant} align="end" onPress={onPress} colors={colors} />);
    expect(boxStyle('Quên mật khẩu?')).toMatchObject({ minHeight: 48, borderWidth: 0, backgroundColor: 'transparent', alignSelf: 'flex-end' });
    expect(StyleSheet.flatten(screen.getByText('Quên mật khẩu?').props.style).color).toBe(color);
    await fireEvent.press(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

test('a disabled text action is centred by default and cannot be pressed', async () => {
  const onPress = jest.fn();
  await render(<AppButton label="Gửi lại mã" variant="text" disabled onPress={onPress} colors={colors} />);
  expect(screen.getByRole('button', { name: 'Gửi lại mã' })).toBeDisabled();
  expect(boxStyle('Gửi lại mã').alignSelf).toBe('center');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi lại mã' }));
  expect(onPress).not.toHaveBeenCalled();
});
