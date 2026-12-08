import { ShieldCheck } from 'lucide-react';

type Props = {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
};

export default function VerifiedBadge({ size = 'md', showText = false, className = '' }: Props) {
  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';
  const textSize = size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-sm' : 'text-xs';

  if (showText) {
    return (
      <span
        className={`inline-flex items-center gap-1 bg-blue-50 text-[#1877f2] font-semibold ${textSize} px-2 py-0.5 rounded-full ${className}`}
        title="Comerciante verificado por FaceToFace"
      >
        <ShieldCheck className={iconSize} />
        Verificado
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center bg-[#1877f2] text-white rounded-full ${className} ${size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5'}`}
      title="Comerciante verificado por FaceToFace"
    >
      <ShieldCheck className={iconSize} />
    </span>
  );
}
