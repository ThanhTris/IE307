import * as ExpoLocation from 'expo-location';
import { Platform } from 'react-native';
import { createPlacesRepository } from '../../src/features/result/services/placesRepository';

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const request = { resultId: 'res_01', winnerDishId: 'dish_01', dishName: 'Phở bò' };
const position = { coords: { latitude: 10.87, longitude: 106.8, accuracy: 20 } };
const originalOs = Platform.OS;

beforeEach(() => {
  Platform.OS = 'android';
  jest.mocked(ExpoLocation.getForegroundPermissionsAsync).mockResolvedValue({ status: 'granted', granted: true } as never);
  jest.mocked(ExpoLocation.getCurrentPositionAsync).mockResolvedValue(position as never);
});
afterEach(() => { Platform.OS = originalOs; jest.useRealTimers(); jest.resetAllMocks(); });

// The result screen builds this repository itself, so the default must be able to read a real position.
test('the default repository reads the position through expo-location', async () => {
  const reply = await createPlacesRepository({ isDevSimulated: false, apiKey: '' }).fetchNearbyPlaces(request);

  expect(ExpoLocation.getCurrentPositionAsync).toHaveBeenCalled();
  // Without a Places key the search stops after the position, not before it.
  expect(reply.ok && reply.data.status).toBe('unsupported');
});

test('a refused permission is reported as denied and asked through expo-location', async () => {
  jest.mocked(ExpoLocation.getForegroundPermissionsAsync).mockResolvedValue({ status: 'denied', granted: false } as never);
  jest.mocked(ExpoLocation.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'denied', granted: false } as never);
  const repository = createPlacesRepository({ isDevSimulated: false, apiKey: '' });

  await expect(repository.requestLocationPermission()).resolves.toBe('denied');
  const reply = await repository.fetchNearbyPlaces(request);

  expect(reply.ok && reply.data.status).toBe('denied');
});

test('a position that never arrives ends as a retryable error', async () => {
  jest.useFakeTimers();
  jest.mocked(ExpoLocation.getCurrentPositionAsync).mockReturnValue(new Promise(() => undefined) as never);
  const reply = createPlacesRepository({ isDevSimulated: false, apiKey: '' }).fetchNearbyPlaces(request);

  await jest.advanceTimersByTimeAsync(15_000);

  await expect(reply).resolves.toMatchObject({ ok: true, data: { status: 'error' } });
});
