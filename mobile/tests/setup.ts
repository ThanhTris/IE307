import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  nativeCrash: jest.fn(),
}));

jest.mock('expo-image', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Image } = jest.requireActual<typeof import('react-native')>('react-native');
  const MockImage = ({ contentFit, cachePolicy, transition, ...rest }: Record<string, unknown>) =>
    createElement(Image, { ...rest, contentFit, cachePolicy, transition, resizeMode: contentFit === 'contain' ? 'contain' : 'cover' } as never);
  return { Image: Object.assign(MockImage, { prefetch: () => Promise.resolve(true) }) };
});

// The React Native preset reports a font scale of 2. Tests run at the normal size unless they ask for large text.
beforeEach(() => {
  const { Dimensions } = jest.requireActual<typeof import('react-native')>('react-native');
  Dimensions.set({ window: { ...Dimensions.get('window'), fontScale: 1 } });
});
