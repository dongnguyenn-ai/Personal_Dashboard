import { describe, expect, it } from 'vitest';
import { normalizeHexColor, orderEventTypeIds } from '@/lib/utils';

describe('normalizeHexColor', () => {
  it('chuẩn hóa mã hex 6 ký tự có hoặc không có dấu #', () => {
    expect(normalizeHexColor('#2f6f5e')).toBe('#2F6F5E');
    expect(normalizeHexColor('2F6F5E')).toBe('#2F6F5E');
    expect(normalizeHexColor('  #3d8b74  ')).toBe('#3D8B74');
  });

  it('mở rộng mã hex rút gọn 3 ký tự', () => {
    expect(normalizeHexColor('#abc')).toBe('#AABBCC');
    expect(normalizeHexColor('f0a')).toBe('#FF00AA');
    expect(normalizeHexColor('  #09c ')).toBe('#0099CC');
  });

  it('trả về null với mã màu không hợp lệ', () => {
    expect(normalizeHexColor('')).toBeNull();
    expect(normalizeHexColor('#12345')).toBeNull();
    expect(normalizeHexColor('#gggggg')).toBeNull();
    expect(normalizeHexColor('xyz')).toBeNull();
    expect(normalizeHexColor('rgb(0,0,0)')).toBeNull();
  });
});

describe('orderEventTypeIds', () => {
  const defaults = ['meditation', 'workout', 'meal', 'sleep'];

  it('giữ nguyên thứ tự mặc định khi chưa có thứ tự lưu', () => {
    expect(orderEventTypeIds(defaults)).toEqual(defaults);
    expect(orderEventTypeIds(defaults, [])).toEqual(defaults);
    expect(orderEventTypeIds(defaults, null)).toEqual(defaults);
  });

  it('sắp xếp đúng theo thứ tự đã lưu và nối các loại mới vào cuối', () => {
    expect(orderEventTypeIds([...defaults, 'custom_1'], ['sleep', 'meal'])).toEqual([
      'sleep',
      'meal',
      'meditation',
      'workout',
      'custom_1',
    ]);
  });

  it('loại bỏ mã cũ không còn tồn tại và khử trùng lặp', () => {
    expect(
      orderEventTypeIds(
        ['a', 'b', 'c', 'a'],
        ['deleted', 'c', 'c', 'a']
      )
    ).toEqual(['c', 'a', 'b']);
  });
});
