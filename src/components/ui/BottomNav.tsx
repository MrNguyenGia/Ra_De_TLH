import type { ComponentType } from 'react';

export interface MucDieuHuong<T extends string> {
  id: T;
  nhan: string;
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

export interface BottomNavProps<T extends string> {
  muc: MucDieuHuong<T>[];
  dangChon: T;
  onChon: (id: T) => void;
}

/** Thanh tab dưới cùng, chỉ hiện trên điện thoại (class .bottom-nav ẩn từ 640px trở lên). */
export function BottomNav<T extends string>({ muc, dangChon, onChon }: BottomNavProps<T>) {
  return (
    <nav className="bottom-nav" aria-label="Điều hướng" style={{ gridTemplateColumns: `repeat(${muc.length}, minmax(0, 1fr))` }}>
      {muc.map(({ id, nhan, Icon }) => (
        <button key={id} type="button" onClick={() => onChon(id)} aria-current={id === dangChon ? 'page' : undefined}>
          <Icon className="h-5 w-5" aria-hidden />
          <span>{nhan}</span>
        </button>
      ))}
    </nav>
  );
}
