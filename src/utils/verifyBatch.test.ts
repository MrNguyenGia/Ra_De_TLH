import test from 'node:test';
import assert from 'node:assert/strict';
import type { CauHoi } from '../types/exam.ts';
import {
  chonCauCanKiemDinhAI,
  chuanHoaKetQuaNhomGiaiDocLap,
  daCoKetQuaKiemDinhHopLe,
  taoPromptGiaiDocLapTheoNhom,
  tinhMaBamKiemDinh,
} from './verifyBatch.ts';

function makeQuestion(id: string, dapAn = 'A'): CauHoi {
  return {
    id,
    dang: 'nhieu_lua_chon',
    mucDo: 'Thông hiểu',
    noiDung: `Tính vận tốc trung bình khi đi $100\\text{ m}$ trong $10\\text{ s}$ (${id}).`,
    phuongAn: ['$10\\text{ m/s}$', '$20\\text{ m/s}$', '$5\\text{ m/s}$', '$100\\text{ m/s}$'],
    dapAn,
    loiGiai: 'Vận tốc $v = 100 / 10 = 10\\text{ m/s}$ (bí mật không được gửi).',
    hinh: null,
  };
}

test('Hash cache skips already-verified questions (0 Gemini calls) and invalidates when question changes', () => {
  const q1 = makeQuestion('q1');
  const h1 = tinhMaBamKiemDinh(q1);
  q1.kiemDinh = {
    trangThai: 'khop',
    dapAnKiemDinh: 'A',
    loiGiaiKiemDinh: 'v = 10 m/s.',
    thoiGian: '2026-12-16T00:00:00.000Z',
    hash: h1,
  };
  assert.equal(daCoKetQuaKiemDinhHopLe(q1), true);
  assert.equal(chonCauCanKiemDinhAI([q1]).length, 0);

  // Editing noiDung or dapAn invalidates hash
  const edited: CauHoi = { ...q1, dapAn: 'B' };
  assert.equal(daCoKetQuaKiemDinhHopLe(edited), false);
  assert.equal(chonCauCanKiemDinhAI([edited]).length, 1);

  // Yellow "chua_kiem_dinh" is NOT considered completed and must be re-selected
  const unverified: CauHoi = {
    ...q1,
    kiemDinh: {
      ...q1.kiemDinh,
      trangThai: 'chua_kiem_dinh',
      hash: h1,
    },
  };
  assert.equal(daCoKetQuaKiemDinhHopLe(unverified), false);
  assert.equal(chonCauCanKiemDinhAI([unverified], { onlyUnverified: true }).length, 1);
});

test('taoPromptGiaiDocLapTheoNhom batches 4 questions and NEVER leaks dapAn or loiGiai', () => {
  const batch = [
    makeQuestion('q1', 'A'),
    makeQuestion('q2', 'B'),
    makeQuestion('q3', 'C'),
    makeQuestion('q4', 'D'),
  ];
  const prompt = taoPromptGiaiDocLapTheoNhom(batch, 'Vật lí');
  assert.match(prompt, /id="q1"/);
  assert.match(prompt, /id="q4"/);
  assert.equal(prompt.includes('bí mật không được gửi'), false);
});

test('chuanHoaKetQuaNhomGiaiDocLap maps JSON array results cleanly by id', () => {
  const batch = [makeQuestion('q1'), makeQuestion('q2')];
  const parsed = [
    {
      id: 'q1',
      dapAn: 'A',
      hasNumericValue: true,
      finalValue: 10,
      finalUnit: 'm/s',
      conclusion: 'Vận tốc bằng 10 m/s.',
      duKienHopLe: true,
      lyDoThieuHoacMauThuan: '',
    },
    {
      id: 'q2',
      dapAn: 'B',
      hasNumericValue: false,
      finalValue: 0,
      finalUnit: '',
      conclusion: 'Chọn phương án B.',
      duKienHopLe: true,
      lyDoThieuHoacMauThuan: '',
    },
  ];

  const mapped = chuanHoaKetQuaNhomGiaiDocLap(parsed, batch);
  assert.equal(mapped.size, 2);
  assert.equal(mapped.get('q1')?.finalValue, 10);
  assert.equal(mapped.get('q1')?.finalUnit, 'm/s');
  assert.equal(mapped.get('q2')?.finalValue, null);
});
