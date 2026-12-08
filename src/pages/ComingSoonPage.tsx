import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';

type Props = {
  title: string;
  description: string;
};

export default function ComingSoonPage({ title, description }: Props) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex flex-col items-center justify-center px-4">
      <div className="bg-white rounded-xl shadow-sm p-8 max-w-md w-full text-center">
        <div className="w-16 h-16 rounded-full bg-[#eff6ff] flex items-center justify-center mx-auto mb-4">
          <Construction className="w-8 h-8 text-[#1877f2]" />
        </div>
        <h1 className="text-2xl font-bold text-[#050505] mb-2">{title}</h1>
        <p className="text-[#65676b] text-sm mb-6">{description}</p>
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al inicio
        </button>
      </div>
    </div>
  );
}
