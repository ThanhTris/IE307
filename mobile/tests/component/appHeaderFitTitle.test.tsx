import { render, screen } from '@testing-library/react-native';
import { AppHeader } from '../../src/shared/ui/layout/AppHeader';

describe('AppHeader fitTitle', () => {
  test('keeps a back-header title on one line and lets it shrink at large text sizes', async () => {
    await render(<AppHeader variant="back" title="Xác nhận phòng" fitTitle allowTitleWrap centeredTitle />);
    const title = screen.getByText('Xác nhận phòng');
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.adjustsFontSizeToFit).toBe(true);
    expect(title.props.minimumFontScale).toBe(0.6);
  });

  test('without fitTitle the wrap option still works', async () => {
    await render(<AppHeader variant="back" title="Tham gia phòng" allowTitleWrap />);
    const title = screen.getByText('Tham gia phòng');
    expect(title.props.numberOfLines).toBeUndefined();
    expect(title.props.adjustsFontSizeToFit).toBe(false);
  });
});
