import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateMatrix,
  dongMaTranToMatrixResult,
  matrixResultToDongMaTran,
  phanCauTrucToStructure,
  validateMatrix,
  type MatrixStructure,
} from './allocateMatrix.ts';
import { taoPhanTuMau } from './examShuffler.ts';
import {
  kiemTraVaChuanHoaTrongSoAI,
  THONG_BAO_AI_TRONG_SO_LOI,
} from './matrixExam.ts';
import type { ChuDeTaiLieu } from '../types/exam.ts';

function makeTopics(count: number): ChuDeTaiLieu[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `t${idx + 1}`,
    maChuDe: `CD${idx + 1}`,
    tenChuDe: `Chủ đề ${idx + 1}`,
    yeuCauCanDat: '',
    congThuc: '',
    daiLuong: '',
    dangBaiThuongGap: '',
    trongSo: 1,
  }));
}

test('NT1: Cấu trúc 3-2-2-3, 3 mức độ, 8 chủ đề trọng số 1 -> NL 12, DS 2, TLN 4, TL 3, mức độ 12/5/4', () => {
  const structure = phanCauTrucToStructure(taoPhanTuMau('ty_le_3_2_2_3'));
  const topics = makeTopics(8).map((t) => ({ id: t.id, weight: 1 }));
  const result = allocateMatrix(structure, topics, 3);

  assert.deepEqual(result.totals.byType, { NL: 12, DS: 2, TLN: 4, TL: 3 });
  assert.deepEqual(result.totals.byLevel, [12, 5, 4]);
  const totalQ = result.totals.byLevel.reduce((a, b) => a + b, 0);
  assert.equal(totalQ, 21);
  assert.equal(result.totals.points, 10);
  assert.deepEqual(validateMatrix(structure, result), []);
});

test('NT2: Cấu trúc 3-2-2-3, 4 mức độ, 8 chủ đề trọng số 1 -> tổng 21, mức độ 12/5/3/1', () => {
  const structure = phanCauTrucToStructure(taoPhanTuMau('ty_le_3_2_2_3'));
  const topics = makeTopics(8).map((t) => ({ id: t.id, weight: 1 }));
  const result = allocateMatrix(structure, topics, 4);

  assert.deepEqual(result.totals.byType, { NL: 12, DS: 2, TLN: 4, TL: 3 });
  assert.deepEqual(result.totals.byLevel, [12, 5, 3, 1]);
  assert.equal(
    result.totals.byLevel.reduce((a, b) => a + b, 0),
    21,
  );
  assert.deepEqual(validateMatrix(structure, result), []);
});

test('NT3: Cấu trúc 18 NL, 4 DS, 6 TLN, 0 TL -> NL 18, DS 4, TLN 6, TL 0', () => {
  const structure: MatrixStructure = {
    NL: { n: 18, points: 4.5 },
    DS: { n: 4, points: 4.0 },
    TLN: { n: 6, points: 1.5 },
    TL: { n: 0, points: 0 },
  };
  const topics = makeTopics(8).map((t) => ({ id: t.id, weight: 1 }));
  const result = allocateMatrix(structure, topics, 3);

  assert.deepEqual(result.totals.byType, { NL: 18, DS: 4, TLN: 6, TL: 0 });
  assert.equal(
    result.totals.byLevel.reduce((a, b) => a + b, 0),
    28,
  );
  assert.deepEqual(validateMatrix(structure, result), []);
});

test('NT4: Đặt trọng số 1 chủ đề bằng 0 -> chủ đề đó có 0 câu, tổng theo dạng vẫn khớp cấu trúc', () => {
  const structure = phanCauTrucToStructure(taoPhanTuMau('ty_le_3_2_2_3'));
  const topics = makeTopics(8).map((t, i) => ({
    id: t.id,
    weight: i === 0 ? 0 : 1,
  }));
  const result = allocateMatrix(structure, topics, 3);

  assert.equal(result.totals.byTopic.t1, 0);
  assert.deepEqual(result.totals.byType, { NL: 12, DS: 2, TLN: 4, TL: 3 });
  assert.deepEqual(validateMatrix(structure, result), []);
});

test('NT5: AI trả về JSON lỗi / thiếu chủ đề / sai topicId -> cảnh báo vàng & fallback phân bổ đều', () => {
  const topics = makeTopics(8);

  const badJson = kiemTraVaChuanHoaTrongSoAI('not-an-array', topics);
  assert.equal(badJson.hopLe, false);
  assert.equal(badJson.thongBaoVang, THONG_BAO_AI_TRONG_SO_LOI);
  assert.equal(badJson.weights.length, 8);
  assert.ok(badJson.weights.every((w) => w.weight === 1));

  const missingTopic = kiemTraVaChuanHoaTrongSoAI(
    topics.slice(0, 7).map((t) => ({ topicId: t.id, weight: 2, reason: 'ok' })),
    topics,
  );
  assert.equal(missingTopic.hopLe, false);
  assert.equal(missingTopic.thongBaoVang, THONG_BAO_AI_TRONG_SO_LOI);

  const unknownTopicId = kiemTraVaChuanHoaTrongSoAI(
    topics.map((t, i) => ({
      topicId: i === 0 ? 'unknown_id' : t.id,
      weight: 2,
      reason: 'ok',
    })),
    topics,
  );
  assert.equal(unknownTopicId.hopLe, false);

  const structure = phanCauTrucToStructure(taoPhanTuMau('ty_le_3_2_2_3'));
  const fallbackMatrix = allocateMatrix(
    structure,
    badJson.weights.map((w) => ({ id: w.topicId, weight: w.weight })),
    3,
  );
  assert.deepEqual(fallbackMatrix.totals.byType, { NL: 12, DS: 2, TLN: 4, TL: 3 });
  assert.deepEqual(validateMatrix(structure, fallbackMatrix), []);
});

test('NT6: Sửa tay 1 ô làm lệch tổng -> validateMatrix báo lỗi lệch dạng câu', () => {
  const structure = phanCauTrucToStructure(taoPhanTuMau('ty_le_3_2_2_3'));
  const topics = makeTopics(8);
  const alloc = allocateMatrix(
    structure,
    topics.map((t) => ({ id: t.id, weight: 1 })),
    3,
  );
  const rows = matrixResultToDongMaTran(topics, alloc, 3);
  rows[0].oTheoMucDo['Nhận biết'].nhieu_lua_chon += 1;

  const mutatedResult = dongMaTranToMatrixResult(rows, structure, 3);
  const errors = validateMatrix(structure, mutatedResult);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /NL: ma trận có 13 câu, cấu trúc yêu cầu 12/);
});
