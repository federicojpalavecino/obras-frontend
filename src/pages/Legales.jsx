// Términos, privacidad, arrepentimiento y baja. Públicas, sin login.
// Si cambia el texto, cambiar TERMINOS_VERSION: es la que queda guardada en cada
// aceptación (tabla aceptaciones_terminos). La versión anterior queda en git.
import React, { useEffect } from "react";

export const TERMINOS_VERSION = "2026-12-30";
export const RUTAS_LEGALES = ["/terminos", "/privacidad", "/arrepentimiento", "/baja"];
const FECHA = "30 de diciembre de 2026";
// Completar con el nombre o razón social y el CUIT de quien factura. Vacío, no se muestra.
const TITULAR = { nombre: "", cuit: "" };
const MAIL = "contacto.faimobras@gmail.com";
const WHATSAPP = "5493625548783";

const C = { bg: "#f8f9fa", surface: "#ffffff", border: "#e0e0e8", text: "#1a1a2e", muted: "#6b7280", accent: "#059669" };
const Mail = () => <a href={`mailto:${MAIL}`}>{MAIL}</a>;
const quien = TITULAR.nombre ? `${TITULAR.nombre}${TITULAR.cuit ? ` (CUIT ${TITULAR.cuit})` : ""}, titular de FAIM OBRAS` : "FAIM OBRAS";

function Terminos() {
  return <>
    <h1>Términos y condiciones</h1>
    <p className="fecha">Última actualización: {FECHA}</p>

    <h2>1. Quiénes somos y qué aceptás</h2>
    <p>El servicio lo presta {quien}, con domicilio en Toledo 660, Resistencia, Chaco (CP 3500), Argentina. Contacto: <Mail />.</p>
    <p>Estos términos son el contrato entre FAIM OBRAS y la persona o empresa que crea la cuenta («el estudio»). Los aceptás al marcar la casilla del registro. Guardamos la fecha, la versión del texto, la dirección IP y el navegador como constancia.</p>
    <p>Quien registra a un estudio o empresa declara que es mayor de edad y que puede obligarse en su nombre.</p>

    <h2>2. Qué incluye el servicio</h2>
    <p>FAIM OBRAS es un sistema web para presupuestar y gestionar obras. Te damos una licencia de uso no exclusiva e intransferible mientras tu suscripción esté activa.</p>
    <p>Los precios, rendimientos y análisis de costos del catálogo son valores de referencia. Los actualizamos, pero pueden no coincidir con los de tu zona o tu obra. Revisalos y ajustalos antes de presentar un presupuesto o firmar un contrato. FAIM OBRAS no reemplaza el criterio ni la responsabilidad profesional de quien proyecta o construye.</p>

    <h2>3. Tu cuenta</h2>
    <ul>
      <li>Usá datos reales y mantenelos actualizados.</li>
      <li>Cuidá tu contraseña y avisanos si creés que otra persona entró a tu cuenta.</li>
      <li>El estudio responde por el uso que hagan los usuarios que habilita.</li>
      <li>No podés revender el acceso, copiar o extraer el catálogo para usarlo en otro producto, intentar vulnerar el sistema ni usarlo con fines ilícitos.</li>
    </ul>

    <h2>4. Precio, promociones y pago</h2>
    <ul>
      <li>La suscripción es mensual y se renueva hasta que la des de baja. No hay permanencia mínima.</li>
      <li>El precio, los usuarios incluidos y el costo de cada usuario adicional se informan antes de pagar. MercadoPago te muestra el importe a debitar antes de que confirmes.</li>
      <li>Si hay una promoción vigente, la pantalla de pago informa el descuento, cuántos meses dura y el precio que sigue. Las promociones de alta son para cuentas que nunca contrataron y se aplican una sola vez por estudio.</li>
      <li>Al terminar la promoción, la suscripción continúa al precio de lista informado al contratar.</li>
      <li>Si cambia el precio de lista, te avisamos con al menos 30 días de anticipación. Si no estás de acuerdo, podés dar de baja la suscripción sin costo antes de que se aplique.</li>
    </ul>

    <h2>5. Arrepentimiento y baja</h2>
    <p><strong>Arrepentimiento.</strong> Si contratás como consumidor, podés revocar la contratación dentro de los 10 días corridos, sin costo y sin dar explicaciones, y te devolvemos lo que pagaste. Podés pedirlo desde el <a href="/arrepentimiento">botón de arrepentimiento</a>.</p>
    <p><strong>Baja.</strong> Podés cancelar cuando quieras desde tu cuenta de MercadoPago o desde el <a href="/baja">botón de baja</a>. La baja evita los cobros siguientes. Si querés seguir usando el sistema hasta que termine el período que ya pagaste, indicalo en el pedido y mantenemos el acceso hasta esa fecha.</p>
    <p><strong>Falta de pago.</strong> Si un cobro falla, te avisamos y tenés al menos 5 días para regularizarlo antes de que se suspenda el acceso. Tus datos no se borran por eso.</p>

    <h2>6. Tus datos y los de tus clientes</h2>
    <p>Los presupuestos, obras, precios propios y clientes que cargás son del estudio. No los vendemos ni los usamos para competir con vos.</p>
    <p>Cuando cargás datos de otras personas (clientes, contratistas, personal), el estudio es el responsable de esa base y FAIM OBRAS los trata por cuenta del estudio, solo para prestar el servicio, según el artículo 25 de la Ley 25.326. Te corresponde tener un motivo legítimo para cargarlos e informar a esas personas.</p>
    <p>Después de una baja conservamos la información 90 días, para que puedas retomarla o pedirla. Pasado ese plazo podemos eliminarla. Si querés que la eliminemos antes, pedilo a <Mail />. El detalle está en la <a href="/privacidad">política de privacidad</a>.</p>

    <h2>7. Propiedad intelectual</h2>
    <p>El sistema, la marca y el catálogo general pertenecen a FAIM OBRAS y están protegidos por la Ley 11.723 y las normas de marcas. Lo que carga el estudio sigue siendo del estudio.</p>

    <h2>8. Disponibilidad y responsabilidad</h2>
    <p>Trabajamos para que el sistema esté disponible y tus datos protegidos, pero puede haber interrupciones por mantenimiento, por fallas o por servicios de terceros. Te recomendamos guardar una copia de los documentos importantes que emitas.</p>
    <p>FAIM OBRAS no responde por decisiones de obra o comerciales tomadas sin verificar los valores de referencia. En la medida en que la ley lo permite, nuestra responsabilidad total se limita a lo que el estudio pagó en los 12 meses anteriores al hecho. Este límite no se aplica en caso de dolo ni recorta los derechos que la ley reconoce a los consumidores o a los titulares de datos personales.</p>

    <h2>9. Comunicaciones</h2>
    <p>Podemos escribirte por email o WhatsApp por temas de la cuenta, el soporte y los cobros. Si no querés recibir novedades o promociones, avisanos y dejamos de enviarlas.</p>

    <h2>10. Cambios en estos términos</h2>
    <p>Si hacemos un cambio importante, te avisamos con al menos 30 días de anticipación. Si no estás de acuerdo, podés dar de baja la cuenta sin costo.</p>

    <h2>11. Ley aplicable</h2>
    <p>Se aplican las leyes de la República Argentina. Ante un conflicto intervienen los tribunales ordinarios de Resistencia, Chaco. Si contratás como consumidor, podés reclamar ante los tribunales de tu domicilio y ante la autoridad de defensa del consumidor.</p>
  </>;
}

function Privacidad() {
  return <>
    <h1>Política de privacidad</h1>
    <p className="fecha">Última actualización: {FECHA}</p>
    <p>Explica qué datos personales tratamos, para qué y cómo podés ejercer tus derechos según la Ley 25.326 de Protección de los Datos Personales y su Decreto 1558/2001.</p>

    <h2>1. Responsable</h2>
    <p>{quien}, Toledo 660, Resistencia, Chaco (CP 3500), Argentina. Contacto: <Mail />.</p>
    <p>De los datos que cada estudio carga sobre sus clientes, contratistas o personal, el responsable es ese estudio. FAIM OBRAS los trata por su cuenta. Si sos una de esas personas, dirigí tu pedido al estudio; si nos escribís a nosotros, se lo hacemos llegar.</p>

    <h2>2. Qué datos tratamos</h2>
    <ul>
      <li><strong>De tu cuenta:</strong> nombre, email, estudio o empresa, contraseña (guardada de forma cifrada, no podemos verla) y los usuarios que habilites.</li>
      <li><strong>De la suscripción:</strong> estado e identificadores de los pagos. Los datos de tu tarjeta los recibe MercadoPago; nosotros no los vemos ni los guardamos.</li>
      <li><strong>De lo que cargás:</strong> obras, presupuestos, documentos, fotos y contactos.</li>
      <li><strong>De las conversaciones:</strong> si nos escribís por WhatsApp, tu número, tu nombre de perfil y los mensajes, audios, imágenes y archivos que envíes.</li>
      <li><strong>Técnicos:</strong> la dirección IP y el navegador al aceptar los términos, y el registro de actividad dentro de la cuenta.</li>
    </ul>
    <p>El nombre, el email y la contraseña son obligatorios para crear la cuenta: sin ellos no podemos prestarte el servicio. El resto es optativo. Te pedimos datos exactos, porque los errores pueden impedir que te contactemos o que facturemos bien. No cargues datos sensibles, como los de salud, religión o afiliación política o sindical: el sistema no está pensado para eso.</p>

    <h2>3. Para qué los usamos</h2>
    <ul>
      <li>Crear tu cuenta, prestarte el servicio y darte soporte.</li>
      <li>Gestionar los cobros y cumplir obligaciones legales.</li>
      <li>Cuidar la seguridad del sistema y corregir errores.</li>
      <li>Responder tus consultas y contarte novedades. Podés pedir que no te enviemos más promociones en cualquier momento.</li>
    </ul>
    <p>Al marcar la casilla del registro prestás tu consentimiento para estos usos. Podés retirarlo cuando quieras; si el dato es necesario para el servicio, eso puede implicar la baja de la cuenta.</p>

    <h2>4. Con quién los compartimos</h2>
    <p>No vendemos datos personales. Los procesan estos proveedores, solo para que el servicio funcione:</p>
    <ul>
      <li>Railway y Vercel: alojamiento del sistema y de la web.</li>
      <li>Cloudflare: almacenamiento de archivos.</li>
      <li>MercadoPago: cobros.</li>
      <li>Meta: mensajes de WhatsApp.</li>
      <li>Anthropic y Groq: respuestas del asistente automático y transcripción de audios.</li>
      <li>Google: inicio de sesión y calendario, si elegís usarlos.</li>
    </ul>
    <p>También los entregamos si lo exige una ley o una orden judicial.</p>
    <p><strong>Transferencia internacional.</strong> Varios de estos proveedores procesan la información fuera de la Argentina, principalmente en Estados Unidos, que puede no tener un nivel de protección equivalente al argentino. Al aceptar esta política das tu consentimiento expreso para esa transferencia, limitada a las finalidades de este documento.</p>

    <h2>5. Asistente automático</h2>
    <p>Parte de las respuestas por WhatsApp y dentro del sistema las genera un asistente automático. Podés pedir hablar con una persona del equipo cuando quieras.</p>

    <h2>6. Cuánto tiempo los guardamos</h2>
    <p>Mientras la cuenta esté activa y hasta 90 días después de la baja, para que puedas retomarla o pedir tu información. Después podemos eliminarla. Conservamos por más tiempo lo que exija la ley o haga falta como constancia, por ejemplo los pagos y la aceptación de los términos.</p>

    <h2>7. Seguridad</h2>
    <p>La información viaja cifrada, las contraseñas se guardan cifradas y cada estudio accede solo a sus propios datos. Ningún sistema es infalible: si detectamos un incidente que afecte tus datos, te avisamos.</p>

    <h2>8. Tus derechos</h2>
    <p>Podés pedir acceder a tus datos, corregirlos, actualizarlos o eliminarlos escribiendo a <Mail />. Podemos pedirte que acredites tu identidad. Respondemos los pedidos de acceso dentro de los 10 días corridos y los de corrección o eliminación dentro de los 5 días hábiles, sin costo.</p>
    <p>El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto, conforme lo establecido en el artículo 14, inciso 3 de la Ley N° 25.326.</p>
    <p>La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.</p>

    <h2>9. Cambios</h2>
    <p>Si cambiamos algo importante de esta política, te avisamos por email o dentro del sistema antes de que se aplique.</p>
  </>;
}

function Pedido({ tipo }) {
  const arrep = tipo === "arrepentimiento";
  const asunto = arrep ? "Arrepentimiento de compra" : "Baja de la suscripción";
  const cuerpo = `${arrep ? "Quiero revocar la contratación de FAIM OBRAS." : "Quiero dar de baja mi suscripción a FAIM OBRAS."}\n\nEmail de la cuenta: \nEstudio: `;
  const btn = { display: "block", textAlign: "center", padding: 14, borderRadius: 10, fontWeight: 700, textDecoration: "none", marginBottom: 10 };
  return <>
    <h1>{arrep ? "Botón de arrepentimiento" : "Botón de baja"}</h1>
    {arrep
      ? <p>Si contrataste como consumidor, tenés 10 días corridos desde la contratación para revocarla sin costo y sin dar explicaciones. Te devolvemos lo que pagaste por el mismo medio.</p>
      : <p>Podés dar de baja la suscripción cuando quieras, sin costo ni permanencia. También podés cancelarla desde tu cuenta de MercadoPago, en Suscripciones. Si querés seguir usando el sistema hasta que termine el período que ya pagaste, indicalo en el pedido.</p>}
    <p>Envianos el pedido por el medio que prefieras. No hace falta que inicies sesión. Dentro de las 24 horas te respondemos por el mismo medio con un número de trámite.</p>
    <div style={{ marginTop: 24 }}>
      <a style={{ ...btn, background: C.accent, color: "#fff" }} href={`mailto:${MAIL}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`}>Enviar por email</a>
      <a style={{ ...btn, background: "#fff", color: C.text, border: `1px solid ${C.border}` }} target="_blank" rel="noreferrer" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(cuerpo)}`}>Enviar por WhatsApp</a>
    </div>
  </>;
}

export function EnlacesLegales({ style }) {
  return (
    <div className="enlaces-legales" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 14px", fontSize: 11.5, ...style }}>
      {[["/terminos", "Términos"], ["/privacidad", "Privacidad"], ["/arrepentimiento", "Botón de arrepentimiento"], ["/baja", "Botón de baja"]].map(([h, t]) =>
        <a key={h} href={h} style={{ color: C.muted }}>{t}</a>)}
    </div>
  );
}

export default function Legales({ ruta }) {
  useEffect(() => {
    document.title = { "/terminos": "Términos y condiciones", "/privacidad": "Política de privacidad", "/arrepentimiento": "Botón de arrepentimiento", "/baja": "Botón de baja" }[ruta] + " | FAIM OBRAS";
  }, [ruta]);
  return (
    <div className="legales" style={{ background: C.bg, minHeight: "100dvh", padding: "clamp(16px,4vw,48px) 16px", fontFamily: "'Syne', sans-serif", color: C.text }}>
      <style>{`.legales h1{font-size:clamp(24px,5vw,32px);font-weight:800;letter-spacing:-.5px;margin:0 0 6px}
        .legales h2{font-size:17px;font-weight:700;margin:32px 0 8px}
        .legales article p,.legales article li{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.65;margin:0 0 12px}
        .legales article ul{padding-left:20px;margin:0 0 12px}.legales article li{margin-bottom:6px}
        .legales article p a{color:${C.accent}}.legales article p.fecha{color:${C.muted};font-size:13px;margin-bottom:20px}`}</style>
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        <a href="/" style={{ display: "inline-block", color: C.accent, fontSize: 22, fontWeight: 800, letterSpacing: "-1px", textDecoration: "none", marginBottom: 18 }}>FAIM OBRAS</a>
        <article style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: "clamp(20px,5vw,44px)" }}>
          {ruta === "/terminos" ? <Terminos /> : ruta === "/privacidad" ? <Privacidad /> : <Pedido tipo={ruta.slice(1)} />}
        </article>
        <EnlacesLegales style={{ marginTop: 20 }} />
      </div>
    </div>
  );
}
