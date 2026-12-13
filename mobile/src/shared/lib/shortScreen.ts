import { useWindowDimensions } from 'react-native';

/** Under this window height (a rotated phone, a small tablet held sideways) tall content no longer fits and has to scroll. */
export const SHORT_SCREEN_HEIGHT = 640;

export const useShortScreen = () => useWindowDimensions().height < SHORT_SCREEN_HEIGHT;
