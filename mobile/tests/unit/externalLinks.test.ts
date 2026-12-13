import { Linking } from 'react-native';
import {
  buildExternalUrl,
  buildGoogleMapsUrl,
  buildTikTokUrl,
  buildYouTubeUrl,
  isValidExternalUrl,
  openExternalAction,
} from '../../src/features/result/services/externalLinks';

describe('GM-30 externalLinks — Results Maps & External Action Integration', () => {
  describe('isValidExternalUrl & Security Allowlist', () => {
    test('allows official Google Maps, TikTok, and YouTube URLs', () => {
      expect(isValidExternalUrl('https://www.google.com/maps/search/?api=1&query=Ph%E1%BB%9F')).toBe(true);
      expect(isValidExternalUrl('https://maps.google.com/?q=10.7,106.7')).toBe(true);
      expect(isValidExternalUrl('https://www.tiktok.com/search?q=Ph%E1%BB%9F')).toBe(true);
      expect(isValidExternalUrl('https://www.youtube.com/results?search_query=m%C3%B3n+Ph%E1%BB%9F')).toBe(true);
    });

    test('no longer allows geo URIs (ADR-033)', () => {
      expect(isValidExternalUrl('geo:10.7769,106.7009')).toBe(false);
    });

    test('rejects disallowed schemes and domains', () => {
      expect(isValidExternalUrl('http://www.google.com/maps')).toBe(false); // only https
      expect(isValidExternalUrl('javascript:alert(1)')).toBe(false);
      expect(isValidExternalUrl('data:text/html,test')).toBe(false);
      expect(isValidExternalUrl('https://evil-maps.com/search')).toBe(false);
      expect(isValidExternalUrl('https://facebook.com')).toBe(false);
    });

    test('rejects URLs containing embedded credentials or suspicious token params', () => {
      expect(isValidExternalUrl('https://user:pass@www.google.com/maps')).toBe(false);
      expect(isValidExternalUrl('https://www.google.com/maps?token=secret_123')).toBe(false);
      expect(isValidExternalUrl('https://www.youtube.com/results?search_query=test&access_token=bad')).toBe(false);
      expect(isValidExternalUrl('https://www.tiktok.com/search?password=123')).toBe(false);
    });

    test('rejects malformed and empty URLs', () => {
      expect(isValidExternalUrl('')).toBe(false);
      expect(isValidExternalUrl('not_a_url')).toBe(false);
      expect(isValidExternalUrl('https://')).toBe(false);
    });
  });

  describe('URL Builders', () => {

    test('buildGoogleMapsUrl searches for quán + dishName', () => {
      const url = buildGoogleMapsUrl({
        resultId: 'res_01',
        dishId: 'dish_01',
        dishName: 'Cơm Tấm Sườn Bì Chả',
      });

      expect(url).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('quán Cơm Tấm Sườn Bì Chả')}`);
    });

    test('buildTikTokUrl formats search query correctly', () => {
      const url = buildTikTokUrl({
        resultId: 'res_01',
        dishId: 'dish_01',
        dishName: 'Bún Đậu Mắm Tôm',
      });
      expect(url).toBe(`https://www.tiktok.com/search?q=${encodeURIComponent('Bún Đậu Mắm Tôm')}`);
    });

    test('buildYouTubeUrl formats món search query correctly', () => {
      const url = buildYouTubeUrl({
        resultId: 'res_01',
        dishId: 'dish_01',
        dishName: 'Lẩu Thái',
      });
      expect(url).toBe(`https://www.youtube.com/results?search_query=${encodeURIComponent('món Lẩu Thái')}`);
    });

    test('buildExternalUrl delegates to the correct builder', () => {
      const target = { resultId: 'res_01', dishId: 'dish_01', dishName: 'Gỏi Cuốn' };
      expect(buildExternalUrl('maps', target)).toBe(buildGoogleMapsUrl(target));
      expect(buildExternalUrl('tiktok', target)).toBe(buildTikTokUrl(target));
      expect(buildExternalUrl('youtube', target)).toBe(buildYouTubeUrl(target));
    });
  });

  describe('openExternalAction', () => {
    test('opens allowed URL via opener callback', async () => {
      const opener = jest.fn().mockResolvedValue(true);
      const res = await openExternalAction(
        'maps',
        { resultId: 'r1', dishId: 'd1', dishName: 'Phở' },
        opener
      );

      expect(res).toEqual({
        ok: true,
        url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('quán Phở')}`,
      });
      expect(opener).toHaveBeenCalledTimes(1);
    });

    test('returns error when opener returns false', async () => {
      const opener = jest.fn().mockResolvedValue(false);
      const res = await openExternalAction(
        'tiktok',
        { resultId: 'r1', dishId: 'd1', dishName: 'Bún Bò' },
        opener
      );

      expect(res).toEqual({ ok: false, error: 'CANNOT_OPEN_URL' });
    });

    test('returns error when opener throws', async () => {
      const opener = jest.fn().mockRejectedValue(new Error('ActivityNotFoundException'));
      const res = await openExternalAction(
        'youtube',
        { resultId: 'r1', dishId: 'd1', dishName: 'Cà Phê Trứng' },
        opener
      );

      expect(res).toEqual({ ok: false, error: 'ActivityNotFoundException' });
    });

    test.each(['maps', 'youtube'] as const)('%s opens even when canOpenURL says no (Android package visibility)', async action => {
      const canOpenSpy = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
      const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as any);

      const res = await openExternalAction(action, { resultId: 'r1', dishId: 'd1', dishName: 'Cơm đậu hủ sốt cà' });
      expect(res.ok).toBe(true);
      expect(canOpenSpy).not.toHaveBeenCalled();
      expect(openSpy).toHaveBeenCalledWith(res.url);

      canOpenSpy.mockRestore();
      openSpy.mockRestore();
    });

    test('a link nothing can open reports the failure', async () => {
      const openSpy = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('ActivityNotFoundException'));

      const res = await openExternalAction('youtube', { resultId: 'r1', dishId: 'd1', dishName: 'Bún bò' });
      expect(res).toEqual({ ok: false, error: 'ActivityNotFoundException' });

      openSpy.mockRestore();
    });

    test('TikTok opens the app search without asking canOpenURL first', async () => {
      const canOpenSpy = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
      const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as any);

      const res = await openExternalAction('tiktok', { resultId: 'r1', dishId: 'd1', dishName: 'Bún bò' });
      expect(res).toEqual({ ok: true, url: `snssdk1180://search?keyword=${encodeURIComponent('Bún bò')}` });
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(canOpenSpy).not.toHaveBeenCalled();

      canOpenSpy.mockRestore();
      openSpy.mockRestore();
    });

    test('TikTok falls back to the web search when the app is not installed', async () => {
      const canOpenSpy = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
      const openSpy = jest.spyOn(Linking, 'openURL').mockImplementation(async url => {
        if (url.startsWith('snssdk')) throw new Error('ActivityNotFoundException');
        return undefined as any;
      });

      const res = await openExternalAction('tiktok', { resultId: 'r1', dishId: 'd1', dishName: 'Bún bò' });
      expect(res).toEqual({ ok: true, url: `https://www.tiktok.com/search?q=${encodeURIComponent('Bún bò')}` });
      expect(openSpy).toHaveBeenCalledTimes(3);

      canOpenSpy.mockRestore();
      openSpy.mockRestore();
    });
  });
});
