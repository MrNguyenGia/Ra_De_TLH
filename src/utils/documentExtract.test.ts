import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScaledDimensions,
  JPEG_COMPRESSION_QUALITY,
  MAX_IMAGE_LONG_EDGE,
  xacDinhLoaiTep,
} from './documentExtract';

test('image resize math caps long edge at 1600px and keeps aspect ratio', () => {
  assert.equal(MAX_IMAGE_LONG_EDGE, 1600);
  assert.equal(JPEG_COMPRESSION_QUALITY, 0.8);

  const landscape = computeScaledDimensions(4000, 3000);
  assert.deepEqual(landscape, { width: 1600, height: 1200 });

  const portrait = computeScaledDimensions(2400, 4800);
  assert.deepEqual(portrait, { width: 800, height: 1600 });

  const alreadySmall = computeScaledDimensions(1280, 960);
  assert.deepEqual(alreadySmall, { width: 1280, height: 960 });
});

test('file type classifier recognizes images, pdf, word, and text files', () => {
  assert.equal(xacDinhLoaiTep('de-thi.png', 'image/png'), 'anh');
  assert.equal(xacDinhLoaiTep('anh-8mb.jpg', 'image/jpeg'), 'anh');
  assert.equal(xacDinhLoaiTep('giao-an.pdf', 'application/pdf'), 'pdf');
  assert.equal(
    xacDinhLoaiTep(
      'tai-lieu.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ),
    'word',
  );
  assert.equal(xacDinhLoaiTep('ghi-chu.md', 'text/plain'), 'van_ban');
  assert.equal(xacDinhLoaiTep('khong-ho-tro.zip', 'application/zip'), null);
});
