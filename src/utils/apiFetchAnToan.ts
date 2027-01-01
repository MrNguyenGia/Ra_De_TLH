// Bọc fetch cho các lệnh /api của app: nếu máy chủ/Vercel trả về trang lỗi CHỮ THƯỜNG (không phải JSON),
// đổi thành phản hồi JSON { error, code } cùng mã trạng thái, để mọi chỗ gọi res.json() không bị lỗi
// "Unexpected token 'A', "An error o"... is not valid JSON" mà hiện lời nhắn tiếng Việt dễ hiểu.

export interface LoiApiDaDich {
  error: string;
  code: string;
}

/** Dịch nội dung trang lỗi (không phải JSON) thành lời nhắn tiếng Việt. */
export function dichLoiKhongPhaiJson(status: number, noiDung: string): LoiApiDaDich {
  const t = noiDung || '';
  if (/FUNCTION_INVOCATION_TIMEOUT|EDGE_FUNCTION_INVOCATION_TIMEOUT/.test(t) || status === 504) {
    return {
      code: 'het_gio_may_chu',
      error:
        'Máy chủ chạy quá lâu cho một lượt (giới hạn 300 giây của Vercel) nên đã dừng. Hãy bấm "Tạo tiếp phần còn lại" hoặc giảm số câu mỗi lần.',
    };
  }
  if (/FUNCTION_PAYLOAD_TOO_LARGE|Request Entity Too Large/i.test(t) || status === 413) {
    return {
      code: 'qua_lon',
      error:
        'Dữ liệu gửi lên quá lớn (Vercel chỉ nhận tối đa khoảng 4,5 MB mỗi lần). Hãy dùng tệp nhỏ hơn hoặc ít ảnh/trang hơn mỗi lần.',
    };
  }
  if (/FUNCTION_INVOCATION_FAILED|server error has occurred/i.test(t) || status >= 500) {
    return {
      code: 'may_chu_loi',
      error: `Máy chủ gặp lỗi tạm thời (mã ${status}). Hãy thử lại sau ít phút; nếu lặp lại, xem mục Logs trên Vercel.`,
    };
  }
  if (status === 404) {
    return { code: 'khong_thay', error: 'Không tìm thấy chức năng trên máy chủ (mã 404). Có thể bản web chưa được cập nhật đủ.' };
  }
  return { code: 'phan_hoi_la', error: `Máy chủ trả về phản hồi không đọc được (mã ${status}). Hãy thử lại.` };
}

function laApiCungNguon(input: RequestInfo | URL, goc: string): boolean {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(raw, goc);
    return u.origin === new URL(goc).origin && u.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

/** Cài vào globalThis.fetch. Cài một lần (gọi lại không cài chồng). Trả hàm gỡ. */
export function caiFetchAnToan(
  moi: { fetch: typeof fetch; location: { href: string } } = globalThis as unknown as { fetch: typeof fetch; location: { href: string } },
): () => void {
  const daCai = (moi.fetch as unknown as { __anToan?: boolean }).__anToan;
  if (daCai) return () => {};
  const goc = moi.fetch;
  const bao: typeof fetch = async (input, init) => {
    const res = await goc(input, init);
    if (res.ok || !laApiCungNguon(input, moi.location.href)) return res;
    const kieu = (res.headers.get('content-type') || '').toLowerCase();
    if (kieu.includes('json') || kieu.includes('event-stream')) return res;
    let chu = '';
    try {
      chu = await res.clone().text();
    } catch {
      chu = '';
    }
    const loi = dichLoiKhongPhaiJson(res.status, chu);
    return new Response(JSON.stringify(loi), {
      status: res.status,
      statusText: res.statusText,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  };
  (bao as unknown as { __anToan?: boolean }).__anToan = true;
  moi.fetch = bao;
  return () => {
    if (moi.fetch === bao) moi.fetch = goc;
  };
}
