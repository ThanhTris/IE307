/** Lower case, without any accent: "Hoàng" and "hoang", "Đức" and "duc" compare equal. For searching names. */
export function foldVietnamese(value: string): string {
  return value.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
}

const TONE_MARKS = /[̣̀́̃̉]/g;

/**
 * The letter a name is filed under in an A–Z list. Tone marks do not change it (Á, À, Ạ file under A), but the letters
 * Vietnamese counts apart do (Ă, Â, Đ, Ê, Ô, Ơ, Ư).
 */
export function listingLetter(value: string): string {
  const first = Array.from(value.trim().normalize('NFC'))[0];
  return first ? first.normalize('NFD').replace(TONE_MARKS, '').normalize('NFC').toLocaleUpperCase('vi') : '';
}
