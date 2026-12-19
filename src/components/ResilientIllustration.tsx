import { useState } from 'react';
import { Compass } from 'lucide-react';

interface ResilientIllustrationProps {
  src: string;
  alt: string;
  fallbackTitle: string;
}

export function ResilientIllustration({
  src,
  alt,
  fallbackTitle,
}: ResilientIllustrationProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full aspect-video rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50 via-white to-teal-50 flex flex-col items-center justify-center gap-2 p-6 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
          <Compass className="w-6 h-6" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-slate-800">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-200/80 bg-white">
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-44 sm:h-52 object-cover object-center"
      />
    </div>
  );
}
