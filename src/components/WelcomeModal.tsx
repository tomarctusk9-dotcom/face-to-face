import { useNavigate } from 'react-router-dom';
import { PartyPopper, Compass, UserRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

// Ventana de bienvenida que se muestra justo después de crear una cuenta nueva
export default function WelcomeModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const goExplore = () => {
    onClose();
    navigate('/');
  };

  const goProfile = () => {
    onClose();
    if (user) navigate(`/perfil/${user.id}`);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gradient-to-br from-[#0f3460]/90 via-[#16213e]/90 to-[#1a1a2e]/90 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden text-center animate-welcome-pop">
        <div className="bg-gradient-to-r from-[#D4AF37] via-[#f0c85a] to-[#D4AF37] py-8 relative">
          <div className="w-20 h-20 mx-auto rounded-full bg-white flex items-center justify-center shadow-lg">
            <PartyPopper className="w-10 h-10 text-[#D4AF37]" />
          </div>
        </div>
        <div className="p-8">
          <h2 className="text-2xl font-bold text-[#050505] leading-tight">
            ¡Felicidades y bienvenido a FaceToFace!
          </h2>
          <p className="text-[#4b4f56] mt-3 leading-relaxed">
            Tu cuenta ha sido creada con éxito. Ya formas parte de nuestra comunidad.
          </p>
          <button
            onClick={goExplore}
            className="mt-6 w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <Compass className="w-5 h-5" />
            Comenzar a explorar
          </button>
          <button
            onClick={goProfile}
            className="mt-3 w-full bg-[#f0f2f5] hover:bg-[#e4e6eb] text-[#050505] font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <UserRound className="w-5 h-5" />
            Ir a mi perfil
          </button>
        </div>
      </div>
    </div>
  );
}
