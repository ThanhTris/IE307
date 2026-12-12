import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppButton } from '../../src/shared/ui';
import { getThemeColors } from '../../src/shared/theme/tokens';

const colors = getThemeColors('light');
const boxStyle = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style);

test.each([['text', colors.link], ['dangerText', colors.danger]] as const)(
  '%s is tappable words: no box, a 48dp target, still announced as a button', async (variant, color) => {
    const onPress = jest.fn();
    await render(<AppButton label="Quên mật khẩu?" variant={variant} align="end" onPress={onPress} colors={colors} />);
    expect(boxStyle('Quên mật khẩu?')).toMatchObject({ minHeight: 48, borderWidth: 0, backgroundColor: 'transparent', alignSelf: 'flex-end' });
    expect(StyleSheet.flatten(screen.getByText('Quên mật khẩu?').props.style).color).toBe(color);
    await fireEvent.press(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

// WCAG 4.5:1 for words of this size on the page background, in both themes.
test.each(['light', 'dark'] as const)('text actions are readable on the %s background', mode => {
  const theme = getThemeColors(mode);
  const luminance = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, index) => sum + c * [0.2126, 0.7152, 0.0722][index]!, 0);
  const [high, low] = [luminance(theme.link), luminance(theme.bg)].sort((a, b) => b - a) as [number, number];
  expect((high + 0.05) / (low + 0.05)).toBeGreaterThanOrEqual(4.5);
});

test('a disabled text action is centred by default and cannot be pressed', async () => {
  const onPress = jest.fn();
  await render(<AppButton label="Gửi lại mã" variant="text" disabled onPress={onPress} colors={colors} />);
  expect(screen.getByRole('button', { name: 'Gửi lại mã' })).toBeDisabled();
  expect(boxStyle('Gửi lại mã').alignSelf).toBe('center');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi lại mã' }));
  expect(onPress).not.toHaveBeenCalled();
});

test.each([['disabled', { disabled: true }], ['busy', { loading: true }]] as const)('a %s main button on the dark theme is a solid grey, not a faded green', async (_, state) => {
  const dark = getThemeColors('dark');
  await render(<AppButton label="Tạo phòng" colors={dark} {...state} />);
  expect(boxStyle('Tạo phòng')).toMatchObject({ backgroundColor: dark.disabledFill, opacity: 1 });
});

test('a disabled main button on the light theme stays the faded main colour', async () => {
  await render(<AppButton label="Tạo phòng" colors={colors} disabled />);
  expect(boxStyle('Tạo phòng')).toMatchObject({ backgroundColor: colors.primary, opacity: 0.55 });
});
