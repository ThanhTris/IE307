import { render, screen } from '@testing-library/react-native';

import { ProfileLegalLinks } from '../../src/features/account/components/ProfileLegalLinks';

// On a device expoConfig comes from the build; Jest has none, so it is supplied here.
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '9.8.7' } } }));

test('the profile shows the app version', async () => {
  await render(<ProfileLegalLinks />);
  expect(screen.getByText('Phiên bản 9.8.7')).toBeOnTheScreen();
});
