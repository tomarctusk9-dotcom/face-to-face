import TopNav from '@/components/TopNav';
import Footer from '@/components/Footer';
import { FileText } from 'lucide-react';

const SECCIONES = [
  {
    titulo: '1. Aceptación de los términos',
    contenido: `Al registrarte, crear una cuenta o utilizar la plataforma FaceToFace (en adelante "la Plataforma"), aceptas en su totalidad los presentes Términos y Condiciones. Si no estás de acuerdo con alguno de estos términos, no debes crear una cuenta ni utilizar los servicios que ofrece la Plataforma. FaceToFace es una red social y plataforma de comercio que permite a sus usuarios publicar contenido, interactuar con otros usuarios y promover productos o servicios.`,
  },
  {
    titulo: '2. Naturaleza de la Plataforma',
    contenido: `FaceToFace es una plataforma digital que funciona como red social y marketplace, permitiendo a usuarios publicar textos, imágenes y videos, dar me gusta, comentar, compartir contenido, agregar amigos, enviar mensajes, y crear publicaciones para promocionar productos o servicios comerciales. La Plataforma actúa únicamente como intermediario tecnológico entre los usuarios y no es parte en las transacciones comerciales que se realicen entre ellos.`,
  },
  {
    titulo: '3. Requisitos de registro y cuenta',
    contenido: `Para utilizar la Plataforma debes ser mayor de edad (18 años cumplidos) o contar con autorización de tus padres o tutores legales. Al registrarte debes proporcionar información veraz, exacta y actualizada, incluyendo nombre completo, número de celular y una identificación oficial válida (con su fotografía), que servirá para validar tu identidad y garantizar una sola cuenta por persona. Eres responsable de mantener la confidencialidad de tu contraseña y de toda actividad que ocurra bajo tu cuenta. Debes notificar a FaceToFace de inmediato cualquier uso no autorizado de tu cuenta.`,
  },
  {
    titulo: '4. Contenido del usuario',
    contenido: `Eres el único responsable del contenido que publiques en la Plataforma, incluyendo textos, imágenes, videos, enlaces y cualquier otro material. Al publicar contenido, declaras que cuentas con los derechos necesarios sobre el mismo y que su publicación no infringe derechos de terceros, ni viola leyes mexicanas o internacionales. FaceToFace no se hace responsable del contenido publicado por los usuarios, pero se reserva el derecho de eliminar, ocultar o restringir cualquier contenido que considere inapropiado, ofensivo, ilegal o que viole estos Términos.`,
  },
  {
    titulo: '5. Moderación y reportes comunitarios',
    contenido: `FaceToFace cuenta con un sistema de reportes comunitarios mediante el cual cualquier usuario puede reportar publicaciones que considere inapropiadas. Los administradores de la Plataforma revisarán los reportes y podrán eliminar contenido, suspender o cancelar cuentas que infrinjan estos Términos. Las acciones de moderación incluyen, de forma enunciativa mas no limitativa: eliminación de publicaciones, restricción de funciones, suspensión temporal o cancelación definitiva de la cuenta. Las decisiones del equipo de moderación son definitivas.`,
  },
  {
    titulo: '6. Uso aceptable y conducta',
    contenido: `Te comprometes a no utilizar la Plataforma para: (a) publicar contenido falso, engañoso, fraudulento o difamatorio; (b) acosar, intimidar, amenazar o discriminar a otros usuarios; (c) compartir contenido violento, sexualmente explícito, o que promueva actividades ilegales; (d) realizar estafas, pirámides financieras o esquemas de fraude; (e) suplantar la identidad de otra persona; (f) enviar spam o mensajes no solicitados; (g) intentar acceder sin autorización a los sistemas de la Plataforma o alterar su funcionamiento; (h) vulnerar derechos de propiedad intelectual de terceros.`,
  },
  {
    titulo: '7. Comercio y transacciones entre usuarios',
    contenido: `La Plataforma permite a los usuarios promocionar y ofrecer productos o servicios. Cualquier transacción comercial realizada entre usuarios es responsabilidad exclusiva de las partes involucradas. FaceToFace no es vendedor, comprador, intermediario ni garante de las operaciones. No intervenimos en la negociación, pago, entrega ni garantía de los productos o servicios. En caso de disputas comerciales, los usuarios deben resolverlas directamente entre sí. FaceToFace podrá, a su discreción, suspender cuentas asociadas a prácticas comerciales fraudulentas reportadas y verificadas.`,
  },
  {
    titulo: '8. Propiedad intelectual',
    contenido: `Los derechos de propiedad intelectual sobre la Plataforma (marca, diseño, código, logotipos) pertenecen a FaceToFace. El contenido publicado por los usuarios mantiene sus respectivos derechos de autor. Al publicar contenido en la Plataforma, otorgas a FaceToFace una licencia no exclusiva, gratuita, transferible y sublicenciable para usar, reproducir, adaptar y mostrar dicho contenido dentro de los servicios de la Plataforma. Si consideras que tu propiedad intelectual ha sido infringida, puedes enviar una solicitud de retiro al equipo de moderación.`,
  },
  {
    titulo: '9. Suspensión y cancelación de cuentas',
    contenido: `FaceToFace se reserva el derecho de suspender o cancelar cuentas, y de eliminar contenido, en cualquier momento y sin previo aviso, cuando considere que se han infringido estos Términos, la ley aplicable, o cuando lo considere necesario para proteger la integridad de la Plataforma y la seguridad de los usuarios. También podremos deshabilitar o eliminar cuentas inactivas por períodos prolongados.`,
  },
  {
    titulo: '10. Limitación de responsabilidad',
    contenido: `La Plataforma se ofrece "tal cual" y "según disponibilidad". FaceToFace no garantiza que el servicio sea ininterrumpido, seguro o libre de errores. En la máxima medida permitida por la legislación mexicana, FaceToFace no será responsable por daños directos, indirectos, incidentales, consecuentes o punitivos derivados del uso o la imposibilidad de uso de la Plataforma, incluyendo pérdida de datos, lucro cesante, daño moral o cualquier otro daño. Tampoco somos responsables por el contenido publicado por los usuarios ni por las transacciones comerciales realizadas a través de la Plataforma.`,
  },
  {
    titulo: '11. Modificaciones a los Términos',
    contenido: `FaceToFace podrá modificar los presentes Términos y Condiciones en cualquier momento. Las modificaciones entrarán en vigor desde su publicación en la Plataforma. Es tu responsabilidad revisar periódicamente esta página. El uso continuado de la Plataforma después de la publicación de cambios constituye tu aceptación de los términos modificados.`,
  },
  {
    titulo: '12. Legislación aplicable y jurisdicción',
    contenido: `Estos Términos se rigen por las leyes de los Estados Unidos Mexicanos. Para la interpretación o resolución de controversias derivadas de los mismos, las partes se someten a la jurisdicción y competencia de los tribunales de la Ciudad de México, renunciando a cualquier otro fuero que pudiera corresponderles.`,
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#f0f2f5] flex flex-col">
      <TopNav />
      <div className="flex-1 w-full max-w-[800px] mx-auto py-6 px-4">
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-[#f0f2f5] flex items-center gap-3">
            <div className="w-10 h-10 bg-[#1877f2]/10 rounded-full flex items-center justify-center">
              <FileText className="w-5 h-5 text-[#1877f2]" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#050505]">Términos y Condiciones</h1>
              <p className="text-xs text-[#65676b] mt-0.5">Última actualización: 10 de septiembre de 2026</p>
            </div>
          </div>
          <div className="px-6 py-5">
            <p className="text-sm text-[#65676b] mb-6">
              Bienvenido a FaceToFace. Los presentes Términos y Condiciones establecen las reglas y condiciones bajo las cuales puedes utilizar nuestra plataforma de red social y comercio. Al usar FaceToFace, aceptas haber leído y comprendido este documento.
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
                Si tienes dudas sobre estos Términos, puedes contactar al equipo de soporte de FaceToFace a través de la plataforma.
              </p>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
