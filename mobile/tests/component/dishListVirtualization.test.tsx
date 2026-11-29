import { fireEvent, render, screen } from '@testing-library/react-native';
import { creditKey, DishImageCreditsScreen } from '../../src/features/account/screens/DishImageCreditsScreen';
import { createDishImageCreditReader } from '../../src/features/account/services/dishImageCredits';

const contractVersion = 'dish-catalogue/roadmap-v2/GM-18.2';
const dishes = Array.from({ length: 253 }, (_, index) => {
  const number = String(index + 1).padStart(3, '0');
  return {
    dishId: `00000000-0000-4000-8000-000000000${number}`,
    name: `Món thử ${number}`,
    artwork: { uri: `https://images.example.test/${number}.jpg`, altText: `Món thử ${number}`, attribution: 'Thông tin ảnh kiểm thử' },
  };
});

const response = (cards: unknown[]) => ({ ok: true, data: {
  contractVersion, projectionVersion: 'GM18.2', previewOnly: false, mealSlot: null, available: cards.length, dishes: cards,
} });

it('mounts only the initial FlatList window and uses UUID keys for 253 test dishes', async () => {
  const callRpc = jest.fn().mockResolvedValue(response(dishes));
  await render(<DishImageCreditsScreen readCredits={createDishImageCreditReader(callRpc)} onBack={jest.fn()} />);

  expect(await screen.findByText('Món thử 001')).toBeOnTheScreen();
  expect(screen.queryByText('Món thử 253')).toBeNull();
  expect(screen.getAllByText(/^Món thử /)).toHaveLength(10);
  const credits = await createDishImageCreditReader(callRpc)();
  expect(credits.ok && credits.data).toHaveLength(253);
  expect(credits.ok && credits.data.map(creditKey)).toEqual(dishes.map(dish => dish.dishId));
  expect(callRpc).toHaveBeenCalledWith('get_dish_catalogue', { payload: { contractVersion } });
});

it('retries an RPC failure and shows an empty catalogue when there are no credited images', async () => {
  const callRpc = jest.fn().mockRejectedValueOnce({ status: 503, body: { messageKey: 'CATALOGUE_NOT_READY' } })
    .mockResolvedValueOnce(response([{ ...dishes[0], artwork: null }]));
  await render(<DishImageCreditsScreen readCredits={createDishImageCreditReader(callRpc)} onBack={jest.fn()} />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText('Danh mục hiện chưa có ảnh món.')).toBeOnTheScreen();
  expect(callRpc).toHaveBeenCalledTimes(2);
});

it('rejects invalid artwork and duplicate UUIDs instead of returning a partial list', async () => {
  const callRpc = jest.fn()
    .mockResolvedValueOnce(response([{ ...dishes[0], artwork: { uri: 'https://images.example.test/a.jpg' } }]))
    .mockResolvedValueOnce(response([dishes[0], dishes[0]]));
  const readCredits = createDishImageCreditReader(callRpc);
  const expected = { ok: false, error: { messageKey: 'MALFORMED_RESPONSE' } };
  await expect(readCredits()).resolves.toEqual(expected);
  await expect(readCredits()).resolves.toEqual(expected);
});
