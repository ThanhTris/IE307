import { foldVietnamese, listingLetter } from '../../src/shared/lib/vietnameseText';

test('names compare without accents, including Đ', () => {
  expect(foldVietnamese(' Hoàng ')).toBe('hoang');
  expect(foldVietnamese('Đức Anh')).toBe('duc anh');
  // The same name typed with a combining accent matches the precomposed one.
  expect(foldVietnamese('Hoàng')).toBe(foldVietnamese('Hoàng'));
});

test('tone marks do not change the A-Z letter, but Ă Â Đ Ê Ô Ơ Ư stay their own', () => {
  expect(['Ái', 'An', 'Ánh', 'Ạ'].map(listingLetter)).toEqual(['A', 'A', 'A', 'A']);
  expect(['Ăn', 'Âu', 'Đức', 'Ê', 'Ông', 'Ơn', 'Ưng', 'Đào'].map(listingLetter)).toEqual(['Ă', 'Â', 'Đ', 'Ê', 'Ô', 'Ơ', 'Ư', 'Đ']);
  expect(listingLetter('  ')).toBe('');
});
