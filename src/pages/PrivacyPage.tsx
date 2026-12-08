import TopNav from '@/components/TopNav';
import Footer from '@/components/Footer';
import { ShieldCheck } from 'lucide-react';

const SECCIONES = [
  {
    titulo: '1. Responsable del tratamiento de datos',
    contenido: `FaceToFace, con domicilio en la Ciudad de México, México, es el responsable del tratamiento de tus datos personales conforme al Aviso de Privacidad que se describe a continuación. Para ejercer tus derechos ARCO (Acceso, Rectificación, Cancelación y Oposición) puedes contactarnos a través de los medios disponibles en la plataforma.`,
  },
  {
    titulo: '2. Datos que recabamos',
    contenido: `Recabamos los siguientes datos personales: (a) nombre completo, (b) número de celular, (c) identificación oficial (tipo, número y fotografía del documento, usada exclusivamente para validar tu identidad y garantizar una sola cuenta por persona), (d) foto de perfil y portada, (e) biografía o descripción personal, (f) contenido que publicas (texto, imágenes, videos), (g) mensajes enviados a otros usuarios, (h) interacciones (me gusta, comentarios, amistades), (i) datos de actividad como última conexión y estado de actividad, (j) información de productos que ofreces (título, precio, descripción, imagen). No solicitamos datos financieros sensibles ni información sobre salud.`,
  },
  {
    titulo: '3. Finalidades del tratamiento',
    contenido: `Utilizamos tus datos personales para las siguientes finalidades: (a) crear y administrar tu cuenta de usuario; (b) mostrar tu perfil y publicaciones a otros usuarios; (c) permitir la interacción social (amistades, mensajes, comentarios, me gusta); (d) permitir la promoción y venta de productos o servicios; (e) enviar notificaciones sobre actividad relacionada con tu cuenta; (f) moderar contenido y garantizar un entorno seguro; (g) mantener la seguridad de la plataforma y prevenir fraudes; (h) cumplir con obligaciones legales aplicables en México.`,
  },
  {
    titulo: '4. Datos sensibles',
    contenido: `FaceToFace no solicita ni trata datos personales sensibles en términos de la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (tales como datos sobre salud, origen étnico, creencias religiosas, afiliación política o preferencia sexual). Si un usuario publica voluntariamente este tipo de información en su contenido, será bajo su propia responsabilidad.`,
  },
  {
    titulo: '5. Compartición de datos',
    contenido: `No vendemos ni comercializamos tus datos personales con terceros. Compartimos cierta información en los siguientes casos: (a) con otros usuarios, la información que voluntariamente haces pública en tu perfil y publicaciones; (b) con proveedores de servicios de infraestructura tecnológica (servidores, almacenamiento) bajo acuerdos de confidencialidad; (c) con autoridades competentes cuando lo requiera la ley mexicana o por orden judicial; (d) en caso de fusión o adquisición, los datos podrán transferirse al nuevo titular, quien asumirá las mismas obligaciones de protección.`,
  },
  {
    titulo: '6. Transferencia internacional de datos',
    contenido: `Tus datos personales podrán ser transferidos y almacenados en servidores ubicados fuera de México, principalmente en Estados Unidos, por proveedores de servicios en la nube. Al aceptar este Aviso de Privacidad, consientes dichas transferencias internacionales, con la garantía de que los proveedores cumplen con estándares adecuados de protección de datos.`,
  },
  {
    titulo: '7. Conservación de datos',
    contenido: `Conservamos tus datos personales mientras tu cuenta esté activa. Puedes solicitar la eliminación de tu cuenta y de los datos asociados en cualquier momento. Ciertos datos podrán conservarse después de la eliminación de la cuenta cuando exista una obligación legal de conservación, o cuando sean necesarios para la resolución de disputas o el cumplimiento de obligaciones contractuales.`,
  },
  {
    titulo: '8. Seguridad de los datos',
    contenido: `Implementamos medidas técnicas y administrativas razonables para proteger tus datos personales contra acceso no autorizado, alteración, divulgación o destrucción. Esto incluye cifrado de contraseñas, control de acceso basado en roles, políticas de seguridad a nivel de base de datos y monitoreo de actividad. Sin embargo, ningún sistema es completamente seguro y no podemos garantizar la seguridad absoluta de la información.`,
  },
  {
    titulo: '9. Derechos ARCO',
    contenido: `Conforme a la legislación mexicana, tienes derecho a: (a) Acceder a tus datos personales en posesión de FaceToFace; (b) Rectificar datos inexactos o incompletos; (c) Cancelar (solicitar la eliminación) de tus datos; (d) Oponerte al tratamiento de tus datos para fines específicos. Para ejercer estos derechos, puedes gestionar tu cuenta directamente desde la plataforma o contactar al equipo de soporte. Tu solicitud será atendida en un plazo máximo de 20 días hábiles.`,
  },
  {
    titulo: '10. Cookies y tecnologías similares',
    contenido: `FaceToFace utiliza cookies y tecnologías de almacenamiento local para mantener tu sesión iniciada, recordar preferencias y mejorar la experiencia de uso. Puedes configurar tu navegador para rechazar cookies, aunque algunas funciones de la plataforma podrían no funcionar correctamente.`,
  },
  {
    titulo: '11. Contenido publicado por el usuario',
    contenido: `La información que publicas voluntariamente en tu perfil, publicaciones, comentarios y mensajes es visible para otros usuarios según tu configuración. Eres responsable de la información personal que decides compartir públicamente. Te recomendamos no publicar datos sensibles como direcciones, números de tarjetas o información confidencial.`,
  },
  {
    titulo: '12. Menores de edad',
    contenido: `La Plataforma no está dirigida a menores de 18 años. No recabamos conscientemente datos personales de menores de edad. Si detectamos que un usuario es menor, procederemos a eliminar su cuenta. Si eres padre o tutor y consideras que un menor ha proporcionado datos, puedes contactarnos para proceder con la eliminación.`,
  },
  {
    titulo: '13. Cambios al Aviso de Privacidad',
    contenido: `FaceToFace podrá modificar el presente Aviso de Privacidad en cualquier momento. Los cambios serán publicados en esta página. Te recomendamos revisar periódicamente este documento. El uso continuado de la Plataforma después de la publicación de cambios constituye tu consentimiento al Aviso de Privacidad actualizado.`,
  },
  {
    titulo: '14. Legislación aplicable',
    contenido: `Este Aviso de Privacidad se rige por la Ley Federal de Protección de Datos Personales en Posesión de los Particulares y demás normativas aplicables en los Estados Unidos Mexicanos. Para cualquier controversia, las partes se someten a la jurisdicción de los tribunales de la Ciudad de México.`,
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#f0f2f5] flex flex-col">
      <TopNav />
      <div className="flex-1 w-full max-w-[800px] mx-auto py-6 px-4">
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-[#f0f2f5] flex items-center gap-3">
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#050505]">Aviso de Privacidad</h1>
              <p className="text-xs text-[#65676b] mt-0.5">Última actualización: 10 de septiembre de 2026</p>
            </div>
          </div>
          <div className="px-6 py-5">
            <p className="text-sm text-[#65676b] mb-6">
              En FaceToFace nos comprometemos a proteger tu información personal. Este Aviso de Privacidad describe qué datos recabamos, cómo los usamos, con quién los compartimos y qué derechos tienes sobre ellos, conforme a la legislación mexicana aplicable.
            </p>
            <div className="space-y-6">
              {SECCIONES.map((seccion) => (
                <section key={seccion.titulo}>
                  <h2 className="text-base font-bold text-[#050505] mb-2">{seccion.titulo}</h2>
                  <p className="text-sm text-[#4b4f56] leading-relaxed">{seccion.contenido}</p>
                </section>
              ))}
            </div>
            <div className="mt-8 pt-5 border-t border-[#f0f2f5]">
              <p className="text-xs text-[#65676b]">
                Para ejercer tus derechos ARCO o si tienes dudas sobre el tratamiento de tus datos personales, puedes contactar al equipo de soporte de FaceToFace a través de la plataforma.
              </p>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
