import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="bg-white border-t border-[#dadde1] mt-auto">
      <div className="max-w-[1000px] mx-auto px-4 py-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-[#65676b]">
            &copy; {new Date().getFullYear()} FaceToFace. Todos los derechos reservados.
          </p>
          <nav className="flex items-center gap-4 text-xs text-[#65676b]">
            <Link
              to="/terminos"
              className="hover:text-[#1877f2] hover:underline transition-colors"
            >
              Términos y Condiciones
            </Link>
            <span className="text-[#dadde1]">|</span>
            <Link
              to="/privacidad"
              className="hover:text-[#1877f2] hover:underline transition-colors"
            >
              Aviso de Privacidad
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
