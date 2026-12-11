import { phoneKey, phoneSearchTerm, phoneVariants } from './phone.helper';

describe('phone helper', () => {
  it('gives the same key for every way of writing a Sri Lankan number', () => {
    for (const p of ['0771234567', '077 123 4567', '+94771234567', '94771234567', '0094771234567', '077-123-4567']) {
      expect(phoneKey(p)).toBe('771234567');
    }
  });
  it('lists the stored variants for an exact lookup', () => {
    expect(phoneVariants('077 123 4567')).toEqual(expect.arrayContaining(['771234567', '0771234567', '94771234567', '+94771234567']));
    expect(phoneVariants('12')).toEqual(['12']);
    expect(phoneVariants('')).toEqual([]);
  });
  it('only phone-looking queries become a phone search', () => {
    expect(phoneSearchTerm('0771234567')).toBe('771234567');
    expect(phoneSearchTerm('+94 77 123')).toBe('77123');
    expect(phoneSearchTerm('nimal')).toBeNull();
    expect(phoneSearchTerm('12')).toBeNull();
  });
});
