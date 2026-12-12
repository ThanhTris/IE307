import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SheetDialog } from '../../src/shared/ui/dialogs/SheetDialog';
import { lightColors, overlayColors } from '../../src/shared/theme/tokens';

const open = (props: Partial<Parameters<typeof SheetDialog>[0]> = {}) => render(
  <SheetDialog visible title="Rời phòng?" onClose={props.onClose ?? jest.fn()} colors={lightColors} presentation="dialog" {...props}>
    <Text>nội dung</Text>
  </SheetDialog>,
);

test('tapping outside a dialog closes it, like a sheet', async () => {
  const onClose = jest.fn();
  await open({ onClose });
  await fireEvent.press(screen.getByTestId('dialog-dismiss'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('tapping inside the panel does not close it', async () => {
  const onClose = jest.fn();
  await open({ onClose });
  await fireEvent.press(screen.getByText('nội dung'));
  expect(onClose).not.toHaveBeenCalled();
});

test('a dialog can still opt out of tapping outside', async () => {
  await open({ dismissOnBackdrop: false });
  expect(screen.queryByTestId('dialog-dismiss')).toBeNull();
});

test('the veil behind it is the same dark shade for every dialog and sheet', async () => {
  await open();
  const veil = screen.getByTestId('dialog-backdrop').props.style;
  const flat = Array.isArray(veil) ? Object.assign({}, ...veil.flat(Infinity).filter(Boolean)) : veil;
  expect(flat.backgroundColor).toBe(overlayColors.light);
});
