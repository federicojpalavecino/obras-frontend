// FAIM OBRAS — Chat del bot de WhatsApp, como página propia.
// Mismo backend y mismo login (/admin/login, get_admin_user) que el panel de
// admin — solo que acá vive sola, sin el resto de la gestión de cuentas, para
// poder tenerla en un dominio/página aparte (ej: faimobras.online).
// Dinámica de uso calcada de WhatsApp/Mensajes.jsx: una sola pantalla a la
// vez (lista de conversaciones O la conversación abierta, con "volver"), para
// que funcione igual de bien instalada en el celular que en escritorio.
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { AlertTriangle, Bell, BellOff, ChevronLeft, Send, Star } from "lucide-react";
import { pushSoportado, pushEstado, activarPushAdmin } from "../pushAdmin";

const API = process.env.REACT_APP_API_URL || "https://obras-backend-production.up.railway.app";

const C = {
  bg:"#f8f9fa", surface:"#ffffff", surface2:"#f1f3f5",
  border:"#e0e0e8", text:"#1a1a2e", muted:"#6b7280",
  accent:"#059669", accent2:"#7c3aed", warn:"#d97706",
  red:"#ef4444", green:"#10b981",
};

// ── Bot WhatsApp ────────────────────────────────────────────────────────────
// Leads comerciales de FAIM OBRAS (no son de ningún tenant). El backend los
// protege con get_admin_user, no con get_tenant_id.
const ESTADOS_LEAD_BOT = ["nuevo", "calificando", "cotizado", "esperando_pago", "cliente", "perdido", "derivado"];
// Clientes son otra categoría, no un paso más del embudo de venta: tienen su propio botón,
// separado del desplegable de estados de prospecto.
const ESTADOS_FILTRO = ESTADOS_LEAD_BOT.filter(e => e !== "cliente");

function BadgeEstadoLead({ estado }) {
  const colors = {
    nuevo:          { bg:"#eef2ff", color:"#4338ca", border:"#c7d2fe" },
    calificando:    { bg:"#fffbeb", color:"#d97706", border:"#fde68a" },
    cotizado:       { bg:"#f5f3ff", color:"#7c3aed", border:"#ddd6fe" },
    esperando_pago: { bg:"#fff7ed", color:"#c2410c", border:"#fed7aa" },
    cliente:        { bg:"#f0fdf4", color:"#059669", border:"#bbf7d0" },
    perdido:        { bg:"#f1f5f9", color:"#64748b", border:"#e2e8f0" },
    derivado:       { bg:"#fef2f2", color:"#ef4444", border:"#fecaca" },
  };
  const s = colors[estado] || colors.nuevo;
  return <span style={{ fontSize:11, fontWeight:700, padding:"3px 8px", borderRadius:20, background:s.bg, color:s.color, border:`1px solid ${s.border}`, textTransform:"capitalize" }}>{estado?.replace("_"," ")}</span>;
}

function fmtHora(iso) {
  if (!iso) return "";
  // El backend manda el datetime sin zona (naive UTC, como lo guarda Postgres
  // con server_default=func.now()). Sin la "Z", new Date() lo toma como hora
  // local y el horario del bot queda mostrado 3hs adelantado.
  const conZona = /[Zz]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : iso + "Z";
  const d = new Date(conZona);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("es-AR", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" });
}

function fmtMoneda(n) {
  return "$ " + Math.round(n || 0).toLocaleString("es-AR");
}

function fmtFecha(iso) {
  if (!iso) return "";
  const conZona = /[Zz]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : iso + "Z";
  const d = new Date(conZona);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-AR", { day:"2-digit", month:"2-digit", year:"2-digit" });
}

// ── Caja chica ───────────────────────────────────────────────────────────────
// Lista de cajeros (gente a la que se le lleva una caja chica por WhatsApp — se agrega,
// edita o sacan de acá, no por variable de entorno) y, al abrir uno, el cuadro de lo que
// registró: whatsapp_bot/caja_chica.py. A él no se le repite nada de esto: este panel es
// la única pantalla donde se ve el detalle.
// Fila de movimiento en modo edición: para corregir un gasto que el bot clasificó mal
// (obra, monto, tipo...). A propósito solo vive en el panel — por WhatsApp no se tocan
// montos ya cargados, se ve el número exacto antes de guardar.
function FilaMovimientoEdicion({ m, onGuardar, onCancelar }) {
  const [tipo, setTipo] = useState(m.tipo);
  const [monto, setMonto] = useState(String(m.monto));
  const [obra, setObra] = useState(m.obra || "");
  const [concepto, setConcepto] = useState(m.concepto || "");
  const [proveedor, setProveedor] = useState(m.proveedor || "");
  const [fecha, setFecha] = useState(m.fecha ? m.fecha.slice(0,10) : "");
  const [plataPropia, setPlataPropia] = useState(!!m.plata_propia);
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    await onGuardar(m.id, {
      tipo, monto: parseFloat(monto) || 0, obra: (tipo === "transferencia" || tipo === "ajuste" || tipo === "devolucion") ? "" : obra,
      concepto, proveedor, fecha: fecha || null, plata_propia: plataPropia,
    });
    setGuardando(false);
  };

  const inputStyle = { padding:"5px 7px", border:`1px solid ${C.border}`, borderRadius:6, fontSize:12, outline:"none", width:"100%", boxSizing:"border-box" };

  return (
    <tr style={{ borderTop:`1px solid ${C.border}`, background:C.surface2 }}>
      <td colSpan={8} style={{ padding:10 }}>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center" }}>
          <input type="date" value={fecha} onChange={e=>setFecha(e.target.value)} style={{ ...inputStyle, width:120 }} />
          <select value={tipo} onChange={e=>setTipo(e.target.value)} style={{ ...inputStyle, width:120 }}>
            <option value="egreso">Gasto</option>
            <option value="transferencia">Transferencia</option>
            <option value="ingreso">Ingreso</option>
            <option value="ajuste">Ajuste</option>
            <option value="devolucion">Devolución</option>
          </select>
          {tipo !== "transferencia" && tipo !== "ajuste" && tipo !== "devolucion" && (
            <input value={obra} onChange={e=>setObra(e.target.value)} placeholder="Obra" list="obras-caja-chica"
              style={{ ...inputStyle, width:130 }} />
          )}
          <input value={concepto} onChange={e=>setConcepto(e.target.value)} placeholder="Concepto" style={{ ...inputStyle, flex:"1 1 140px" }} />
          <input value={proveedor} onChange={e=>setProveedor(e.target.value)} placeholder="Lugar" style={{ ...inputStyle, width:130 }} />
          <input type="number" value={monto} onChange={e=>setMonto(e.target.value)} placeholder="Monto" style={{ ...inputStyle, width:110 }} />
          {tipo === "egreso" && (
            <label style={{ display:"flex", alignItems:"center", gap:4, fontSize:11.5, color:C.muted, whiteSpace:"nowrap" }}>
              <input type="checkbox" checked={plataPropia} onChange={e=>setPlataPropia(e.target.checked)} /> plata propia
            </label>
          )}
          <button onClick={guardar} disabled={guardando}
            style={{ padding:"6px 12px", borderRadius:6, border:"none", background:C.accent, color:"#fff", fontWeight:700, fontSize:12, cursor:"pointer", opacity: guardando?0.6:1 }}>
            Guardar
          </button>
          <button onClick={onCancelar} style={{ padding:"6px 12px", borderRadius:6, border:"none", background:C.surface, color:C.text, fontSize:12, cursor:"pointer" }}>
            Cancelar
          </button>
        </div>
      </td>
    </tr>
  );
}

function SelectorSemana({ detalle, semanaVista, onCambiarSemana }) {
  if (!detalle?.semana_inicio) return null;
  const esSemanaActual = !semanaVista;
  const shift = (dias) => {
    const base = new Date(detalle.semana_inicio + "T00:00:00");
    base.setDate(base.getDate() + dias);
    onCambiarSemana(base.toISOString().slice(0, 10));
  };
  const pendientes = detalle.otras_semanas_pendientes || [];
  return (
    <div style={{ marginBottom:14 }}>
      <div style={{ display:"flex", alignItems:"center", gap:8, background:C.surface2, border:`1px solid ${C.border}`, borderRadius:10, padding:"8px 10px", width:"fit-content" }}>
        <button onClick={() => shift(-7)} style={{ border:"none", background:"none", cursor:"pointer", fontSize:15, color:C.text, padding:"2px 6px" }}>‹</button>
        <div style={{ fontSize:12.5, fontWeight:700, color:C.text, fontFamily:"'IBM Plex Mono',monospace" }}>
          {fmtFecha(detalle.semana_inicio)} – {fmtFecha(detalle.semana_fin)}
        </div>
        <button onClick={() => shift(7)} style={{ border:"none", background:"none", cursor:"pointer", fontSize:15, color:C.text, padding:"2px 6px" }}>›</button>
        {!esSemanaActual && (
          <button onClick={() => onCambiarSemana(null)} style={{ border:`1px solid ${C.border}`, background:C.surface, borderRadius:6, cursor:"pointer", fontSize:11, color:C.muted, padding:"3px 8px", marginLeft:4 }}>
            Hoy
          </button>
        )}
      </div>
      {pendientes.length > 0 && (
        <div style={{ marginTop:8, background:"#fffbeb", border:"1px solid #fde68a", borderRadius:8, padding:"8px 10px", fontSize:12, color:C.warn }}>
          <AlertTriangle size={13} style={{ verticalAlign:"-2px", marginRight:4 }} />
          Hay gastos de {pendientes.length === 1 ? "una semana anterior" : `${pendientes.length} semanas anteriores`} sin exportar a Control Financiero:
          {" "}{pendientes.map((d, i) => (
            <button key={d} onClick={() => onCambiarSemana(d)} style={{ border:"none", background:"none", color:C.warn, textDecoration:"underline", cursor:"pointer", fontSize:12, padding:0, marginLeft: i===0?4:6 }}>
              {fmtFecha(d)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Saldo positivo = tiene plata de FIMA en mano sin rendir; negativo = puso de su
// bolsillo y le debemos. Mismo signo que saldo_de en whatsapp_bot/caja_chica.py.
function textoSaldo(n) {
  if (n > 0.5) return { label:"Tiene sin rendir", color:C.green, bg:"#f0fdf4", borde:"#bbf7d0" };
  if (n < -0.5) return { label:"Le debemos", color:C.red, bg:"#fef2f2", borde:"#fecaca" };
  return { label:"En cero", color:C.muted, bg:C.surface, borde:C.border };
}

function BalanceSemana({ sem }) {
  const ant = textoSaldo(sem.saldo_anterior);
  const cierre = textoSaldo(sem.saldo_cierre);
  const gastado = (sem.egresos || 0) + (sem.mp_egresos || 0);
  const mono = { fontFamily:"'IBM Plex Mono',monospace" };
  const etiqueta = { fontSize:11, textTransform:"uppercase", letterSpacing:"0.5px" };
  const caja = { flex:"1 1 130px", borderRadius:12, padding:"12px 14px" };
  const fila = (label, monto, signo) => Math.abs(monto) > 0.5 && (
    <div style={{ display:"flex", justifyContent:"space-between", gap:12, fontSize:12.5, padding:"3px 0" }}>
      <span style={{ color:C.muted }}>{label}</span>
      <span style={{ ...mono, fontWeight:700, color:C.text }}>{signo}{fmtMoneda(Math.abs(monto))}</span>
    </div>
  );
  return (
    <div style={{ marginBottom:16 }}>
      <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"stretch" }}>
        <div style={{ ...caja, background:ant.bg, border:`1px solid ${ant.borde}` }}>
          <div style={{ ...etiqueta, color:C.muted }}>Venía de la semana anterior</div>
          <div style={{ fontSize:19, fontWeight:800, color:ant.color, ...mono }}>{fmtMoneda(Math.abs(sem.saldo_anterior))}</div>
          <div style={{ fontSize:11, color:ant.color, marginTop:2 }}>{ant.label}</div>
        </div>
        <div style={{ ...caja, background:C.surface, border:`1px solid ${C.border}` }}>
          <div style={{ ...etiqueta, color:C.muted }}>Transferido esta semana</div>
          <div style={{ fontSize:19, fontWeight:800, color:C.text, ...mono }}>{fmtMoneda(sem.transferencias)}</div>
        </div>
        <div style={{ ...caja, background:C.surface, border:`1px solid ${C.border}` }}>
          <div style={{ ...etiqueta, color:C.muted }}>Gastado esta semana</div>
          <div style={{ fontSize:19, fontWeight:800, color:C.text, ...mono }}>{fmtMoneda(gastado)}</div>
          {sem.mp_egresos > 0.5 && (
            <div style={{ fontSize:10.5, color:C.muted, marginTop:2 }}>incluye {fmtMoneda(sem.mp_egresos)} de MercadoPago</div>
          )}
        </div>
        <div style={{ ...caja, background:cierre.bg, border:`1px solid ${cierre.borde}` }}>
          <div style={{ ...etiqueta, color:C.muted }}>Cierra la semana</div>
          <div style={{ fontSize:19, fontWeight:800, color:cierre.color, ...mono }}>{fmtMoneda(Math.abs(sem.saldo_cierre))}</div>
          <div style={{ fontSize:11, color:cierre.color, marginTop:2 }}>{cierre.label}</div>
        </div>
      </div>
      <div style={{ marginTop:10, background:C.surface2, border:`1px solid ${C.border}`, borderRadius:10, padding:"8px 12px", maxWidth:420 }}>
        <div style={{ display:"flex", justifyContent:"space-between", gap:12, fontSize:12.5, padding:"3px 0" }}>
          <span style={{ color:C.muted }}>Saldo al empezar la semana</span>
          <span style={{ ...mono, fontWeight:700, color:ant.color }}>{sem.saldo_anterior < -0.5 ? "-" : ""}{fmtMoneda(Math.abs(sem.saldo_anterior))}</span>
        </div>
        {fila("+ Transferencias", sem.transferencias, "+")}
        {fila("+ Ingresos", sem.ingresos, "+")}
        {fila("± Ajustes", sem.ajustes, sem.ajustes < 0 ? "-" : "+")}
        {fila("− Gastos", sem.egresos, "-")}
        {fila("− Devoluciones", sem.devoluciones, "-")}
        <div style={{ display:"flex", justifyContent:"space-between", gap:12, fontSize:13, padding:"5px 0 2px", marginTop:3, borderTop:`1px solid ${C.border}` }}>
          <span style={{ fontWeight:700, color:C.text }}>Saldo al cerrar la semana</span>
          <span style={{ ...mono, fontWeight:800, color:cierre.color }}>{sem.saldo_cierre < -0.5 ? "-" : ""}{fmtMoneda(Math.abs(sem.saldo_cierre))}</span>
        </div>
      </div>
    </div>
  );
}

function DetalleCajero({ cajero, detalle, cargando, obras, onVolver, onAbrirComprobante, onGuardarMovimiento, onBorrarMovimiento, semanaVista, onCambiarSemana }) {
  const [editandoMovId, setEditandoMovId] = useState(null);

  if (cargando || !detalle) {
    return (
      <div style={{ flex:1, overflowY:"auto", padding:14 }}>
        <BotonVolverCajeros onVolver={onVolver} />
        <div style={{ padding:20, textAlign:"center", color:C.muted, fontSize:13.5 }}>Cargando...</div>
      </div>
    );
  }
  const sem = detalle.semana || { saldo_anterior:0, transferencias:0, ingresos:0, egresos:0, ajustes:0, devoluciones:0, neto:0, saldo_cierre:0, por_obra:{}, mp_egresos:0 };
  const porObra = Object.entries(sem.por_obra || {}).sort((a,b) => b[1]-a[1]);
  const movimientos = detalle.movimientos || [];

  const guardarMov = async (id, data) => {
    const ok = await onGuardarMovimiento(id, data);
    if (ok) setEditandoMovId(null);
  };

  return (
    <div style={{ flex:1, overflowY:"auto", padding:14 }}>
      <BotonVolverCajeros onVolver={onVolver} />
      <div style={{ fontSize:16, fontWeight:800, color:C.text, marginBottom:14 }}>{cajero?.nombre || cajero?.telefono}</div>

      <SelectorSemana detalle={detalle} semanaVista={semanaVista} onCambiarSemana={onCambiarSemana} />

      <BalanceSemana sem={sem} />

      {porObra.length > 0 && (
        <div style={{ marginBottom:18 }}>
          <div style={{ fontSize:12.5, fontWeight:700, color:C.text, marginBottom:8 }}>Por obra, esta semana</div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
            {porObra.map(([obra, monto]) => (
              <div key={obra} style={{ background:C.surface2, border:`1px solid ${C.border}`, borderRadius:8, padding:"6px 10px", fontSize:12.5 }}>
                <span style={{ fontWeight:700 }}>{obra}</span>
                <span style={{ color:C.muted, marginLeft:6, fontFamily:"'IBM Plex Mono',monospace" }}>{fmtMoneda(monto)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ fontSize:12.5, fontWeight:700, color:C.text, marginBottom:8 }}>Movimientos</div>
      <datalist id="obras-caja-chica">
        {(obras || []).map(o => <option key={o} value={o} />)}
      </datalist>
      {movimientos.length === 0 ? (
        <div style={{ color:C.muted, fontSize:13, textAlign:"center", padding:20 }}>Sin movimientos esta semana</div>
      ) : (
        <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, overflow:"hidden" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12.5 }}>
            <thead>
              <tr style={{ background:C.surface2, textAlign:"left" }}>
                {["Fecha","Tipo","Obra","Concepto","Lugar","Monto","",""].map(h => (
                  <th key={h} style={{ padding:"8px 10px", fontWeight:700, color:C.muted, fontSize:11, textTransform:"uppercase", letterSpacing:"0.4px", whiteSpace:"nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {movimientos.map(m => editandoMovId === m.id ? (
                <FilaMovimientoEdicion key={m.id} m={m}
                  onGuardar={guardarMov} onCancelar={() => setEditandoMovId(null)} />
              ) : (
                <tr key={m.id} style={{ borderTop:`1px solid ${C.border}` }}>
                  <td style={{ padding:"8px 10px", whiteSpace:"nowrap", color:C.muted, fontFamily:"'IBM Plex Mono',monospace" }}>{fmtFecha(m.fecha)}</td>
                  <td style={{ padding:"8px 10px", whiteSpace:"nowrap" }}>
                    {m.tipo === "transferencia"
                      ? <span style={{ color:C.accent, fontWeight:700 }}>Transferencia</span>
                      : m.tipo === "ajuste"
                      ? <span style={{ color:C.accent2, fontWeight:700 }}>Ajuste</span>
                      : m.tipo === "devolucion"
                      ? <span style={{ color:C.warn, fontWeight:700 }}>Devolución</span>
                      : m.tipo === "ingreso"
                      ? <span style={{ color:C.accent, fontWeight:700 }}>Ingreso</span>
                      : <span style={{ color:C.text }}>Gasto{m.plata_propia ? " 💸" : ""}{m.completo === false ? " ⏳" : ""}</span>}
                    {m.es_borrador && (
                      <span title="Cargado de una captura de MercadoPago/banco"
                        style={{ fontSize:9.5, fontWeight:700, color:C.accent2, background:"#f5f3ff", border:"1px solid #ddd6fe",
                          borderRadius:4, padding:"1px 4px", marginLeft:5 }}>MP</span>
                    )}
                  </td>
                  <td style={{ padding:"8px 10px", fontWeight:700, whiteSpace:"nowrap", color: m.obra ? C.text : C.warn }}>
                    {m.obra || (m.es_borrador ? "¿A qué obra?" : "—")}
                  </td>
                  <td style={{ padding:"8px 10px" }}>{m.concepto || "—"}</td>
                  <td style={{ padding:"8px 10px", color:C.muted }}>{m.proveedor || "—"}</td>
                  <td style={{ padding:"8px 10px", fontWeight:700, whiteSpace:"nowrap", fontFamily:"'IBM Plex Mono',monospace",
                    color: (m.tipo === "egreso" || m.tipo === "devolucion") ? C.text : C.accent }}>
                    {(m.tipo === "egreso" || m.tipo === "devolucion") ? "-" : m.monto < 0 ? "-" : "+"}{fmtMoneda(Math.abs(m.monto))}
                  </td>
                  <td style={{ padding:"8px 10px" }}>
                    {m.archivo_id && (
                      <button onClick={() => onAbrirComprobante(m.archivo_id)}
                        style={{ fontSize:11.5, color:C.accent2, background:C.surface2, border:"none", borderRadius:6, padding:"3px 8px", cursor:"pointer", whiteSpace:"nowrap" }}>
                        📎 Ver
                      </button>
                    )}
                  </td>
                  <td style={{ padding:"8px 10px", whiteSpace:"nowrap" }}>
                    {!m.es_borrador && (
                      <>
                        <button onClick={() => setEditandoMovId(m.id)} title="Corregir"
                          style={{ background:"none", border:"none", cursor:"pointer", color:C.muted, fontSize:13, padding:2 }}>✎</button>
                        <button onClick={() => onBorrarMovimiento(m.id)} title="Borrar"
                          style={{ background:"none", border:"none", cursor:"pointer", color:C.muted, fontSize:12.5, padding:2 }}>🗑</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function BotonVolverCajeros({ onVolver }) {
  return (
    <button onClick={onVolver}
      style={{ display:"flex", alignItems:"center", gap:4, background:"none", border:"none", cursor:"pointer",
        color:C.muted, fontSize:12.5, fontWeight:600, padding:0, marginBottom:12 }}>
      <ChevronLeft size={15} /> Todos los cajeros
    </button>
  );
}

// Lista chica con "+ Agregar" y una X por ítem — usada para obras en curso y
// supervisores, que no necesitan más que eso (a diferencia de los cajeros, que
// además tienen saldo y edición de número).
function GestorLista({ titulo, items, placeholder, onAgregar, onBorrar }) {
  const [agregando, setAgregando] = useState(false);
  const [valor, setValor] = useState("");
  const [guardando, setGuardando] = useState(false);

  const agregar = async () => {
    if (!valor.trim() || guardando) return;
    setGuardando(true);
    const ok = await onAgregar(valor.trim());
    setGuardando(false);
    if (ok) { setValor(""); setAgregando(false); }
  };

  return (
    <div style={{ marginBottom:18 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
        <div style={{ fontSize:12.5, fontWeight:700, color:C.text }}>{titulo}</div>
        <button onClick={() => setAgregando(a => !a)}
          style={{ padding:"4px 10px", borderRadius:8, border:`1px solid ${C.accent}`, background: agregando ? C.surface2 : "rgba(5,150,105,.08)",
            color:C.accent, fontSize:11.5, fontWeight:700, cursor:"pointer" }}>
          {agregando ? "Cancelar" : "+ Agregar"}
        </button>
      </div>
      {agregando && (
        <div style={{ display:"flex", gap:8, marginBottom:10 }}>
          <input autoFocus value={valor} onChange={e=>setValor(e.target.value)} placeholder={placeholder}
            onKeyDown={e => e.key === "Enter" && agregar()}
            style={{ flex:1, padding:"7px 10px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:12.5, outline:"none" }} />
          <button onClick={agregar} disabled={guardando || !valor.trim()}
            style={{ padding:"7px 14px", borderRadius:8, border:"none", background:C.accent, color:"#fff", fontWeight:700, fontSize:12.5, cursor:"pointer", opacity: guardando?0.6:1 }}>
            Guardar
          </button>
        </div>
      )}
      {items.length === 0 ? (
        <div style={{ color:C.muted, fontSize:12, padding:"2px 0" }}>Nada cargado todavía.</div>
      ) : (
        <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
          {items.map(it => (
            <div key={it.id} style={{ display:"flex", alignItems:"center", gap:6, background:C.surface, border:`1px solid ${C.border}`, borderRadius:20, padding:"4px 6px 4px 12px", fontSize:12 }}>
              <span>{it.label}</span>
              <button onClick={() => onBorrar(it)} title="Quitar"
                style={{ background:"none", border:"none", cursor:"pointer", color:C.muted, fontSize:12, padding:"2px 4px" }}>✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Como GestorLista, pero cada obra puede llevar apodos (p.ej. "Nora" → "casa nora, obra
// golf") que se le pasan al bot para que la reconozca aunque no le digan el nombre tal
// cual está guardado — ver whatsapp_bot/caja_chica.py obras_en_curso_texto.
function GestorObras({ obras, onAgregar, onEditar, onBorrar }) {
  const [agregando, setAgregando] = useState(false);
  const [nombre, setNombre] = useState("");
  const [alias, setAlias] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [editAlias, setEditAlias] = useState("");

  const agregar = async () => {
    if (!nombre.trim() || guardando) return;
    setGuardando(true);
    const ok = await onAgregar(nombre.trim(), alias.trim());
    setGuardando(false);
    if (ok) { setNombre(""); setAlias(""); setAgregando(false); }
  };

  const guardarAlias = async (obra) => {
    const ok = await onEditar(obra.id, { alias: editAlias.trim() });
    if (ok) setEditandoId(null);
  };

  return (
    <div style={{ marginBottom:18 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
        <div style={{ fontSize:12.5, fontWeight:700, color:C.text }}>Obras en curso</div>
        <button onClick={() => setAgregando(a => !a)}
          style={{ padding:"4px 10px", borderRadius:8, border:`1px solid ${C.accent}`, background: agregando ? C.surface2 : "rgba(5,150,105,.08)",
            color:C.accent, fontSize:11.5, fontWeight:700, cursor:"pointer" }}>
          {agregando ? "Cancelar" : "+ Agregar"}
        </button>
      </div>
      {agregando && (
        <div style={{ display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" }}>
          <input autoFocus value={nombre} onChange={e=>setNombre(e.target.value)} placeholder="Nombre de la obra"
            onKeyDown={e => e.key === "Enter" && agregar()}
            style={{ flex:"1 1 160px", padding:"7px 10px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:12.5, outline:"none" }} />
          <input value={alias} onChange={e=>setAlias(e.target.value)} placeholder="Apodos separados por coma (opcional)"
            onKeyDown={e => e.key === "Enter" && agregar()}
            style={{ flex:"1 1 220px", padding:"7px 10px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:12.5, outline:"none" }} />
          <button onClick={agregar} disabled={guardando || !nombre.trim()}
            style={{ padding:"7px 14px", borderRadius:8, border:"none", background:C.accent, color:"#fff", fontWeight:700, fontSize:12.5, cursor:"pointer", opacity: guardando?0.6:1 }}>
            Guardar
          </button>
        </div>
      )}
      {obras.length === 0 ? (
        <div style={{ color:C.muted, fontSize:12, padding:"2px 0" }}>Nada cargado todavía.</div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
          {obras.map(o => (
            <div key={o.id} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"6px 10px" }}>
              {editandoId === o.id ? (
                <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
                  <span style={{ fontSize:12, fontWeight:700, whiteSpace:"nowrap" }}>{o.nombre}</span>
                  <input autoFocus value={editAlias} onChange={e=>setEditAlias(e.target.value)} placeholder="Apodos separados por coma"
                    onKeyDown={e => e.key === "Enter" && guardarAlias(o)}
                    style={{ flex:"1 1 180px", padding:"6px 8px", border:`1px solid ${C.border}`, borderRadius:7, fontSize:12, outline:"none" }} />
                  <button onClick={() => guardarAlias(o)} style={{ padding:"5px 10px", borderRadius:7, border:"none", background:C.accent, color:"#fff", fontWeight:700, fontSize:11.5, cursor:"pointer" }}>Guardar</button>
                  <button onClick={() => setEditandoId(null)} style={{ padding:"5px 10px", borderRadius:7, border:"none", background:C.surface2, color:C.text, fontSize:11.5, cursor:"pointer" }}>Cancelar</button>
                </div>
              ) : (
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <span style={{ fontSize:12.5, fontWeight:700 }}>{o.nombre}</span>
                    {o.alias && <span style={{ fontSize:11, color:C.muted, marginLeft:6 }}>({o.alias})</span>}
                  </div>
                  <button onClick={() => { setEditandoId(o.id); setEditAlias(o.alias || ""); }} title="Editar apodos"
                    style={{ background:"none", border:"none", cursor:"pointer", color:C.muted, fontSize:13, padding:2 }}>✎</button>
                  <button onClick={() => onBorrar(o)} title="Quitar"
                    style={{ background:"none", border:"none", cursor:"pointer", color:C.muted, fontSize:12.5, padding:2 }}>🗑</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Cierre semanal: un vistazo rápido para Milagros, pensado para leerse en 10 segundos —
// por obra tiene que leer whatsapp_bot/caja_chica.py (resumen_cierre/_desglose_cajero), acá
// solo se pinta. Un solo botón para publicar a Control Financiero, sin editar nada acá
// (eso se corrige por WhatsApp o en el detalle del cajero).
function CierreSemanal({ token, telefono, onVolver, onPublicado }) {
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [publicandoTelefono, setPublicandoTelefono] = useState(null); // teléfono que se está publicando ahora, o null

  const cargar = async () => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/cierre?telefono=${encodeURIComponent(telefono)}`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setDatos(await r.json());
    } catch {}
    setCargando(false);
  };
  useEffect(() => { cargar(); }, [telefono]);

  // De a una persona por vez: soloTelefono=telefono (el de esta pantalla) publica solo el
  // borrador de MercadoPago; soloTelefono=el de un cajero publica solo sus propios gastos.
  // Nunca junta a todos en un solo envío.
  const publicar = async (soloTelefono, etiqueta) => {
    if (!window.confirm(`¿Publicar lo de ${etiqueta} a Control Financiero de FimaEstudio? No hace falta repetirlo después, cada cosa se publica una sola vez.`)) return;
    setPublicandoTelefono(soloTelefono);
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/publicar-semana?telefono=${encodeURIComponent(telefono)}&solo_telefono=${encodeURIComponent(soloTelefono)}`, {
        method: "POST", headers: { Authorization: `Bearer ${token}` },
      });
      const data = await r.json().catch(() => ({}));
      alert(data.mensaje || (r.ok ? "Publicado." : "No se pudo publicar."));
      if (r.ok) { await cargar(); onPublicado?.(); }
    } catch { alert("Error de conexión"); }
    setPublicandoTelefono(null);
  };

  if (cargando || !datos) {
    return (
      <div style={{ flex:1, overflowY:"auto", padding:14 }}>
        <BotonVolverCajeros onVolver={onVolver} />
        <div style={{ padding:20, textAlign:"center", color:C.muted, fontSize:13.5 }}>Cargando...</div>
      </div>
    );
  }

  const pendientes = datos.borrador?.pendientes || [];
  const porObraMP = Object.entries(datos.borrador?.por_obra || {});

  return (
    <div style={{ flex:1, overflowY:"auto", padding:14 }}>
      <BotonVolverCajeros onVolver={onVolver} />
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14, flexWrap:"wrap", gap:8 }}>
        <div>
          <div style={{ fontSize:16, fontWeight:800, color:C.text }}>Cierre semanal</div>
          {datos.semana_texto && <div style={{ fontSize:12, color:C.muted }}>{datos.semana_texto}</div>}
        </div>
        <button onClick={() => publicar(telefono, "MercadoPago")} disabled={!!publicandoTelefono || !datos.puede_publicar || porObraMP.length === 0}
          title={datos.puede_publicar ? "" : "Hay movimientos del borrador de MercadoPago sin resolver"}
          style={{ padding:"8px 16px", borderRadius:8, border:"none", background: (datos.puede_publicar && porObraMP.length > 0) ? C.accent : C.surface2,
            color: (datos.puede_publicar && porObraMP.length > 0) ? "#fff" : C.muted, fontWeight:700, fontSize:13,
            cursor: (datos.puede_publicar && porObraMP.length > 0) ? "pointer" : "default",
            opacity: publicandoTelefono === telefono ? 0.6 : 1 }}>
          {publicandoTelefono === telefono ? "Publicando..." : "Publicar MercadoPago"}
        </button>
      </div>
      <div style={{ fontSize:11.5, color:C.muted, marginTop:-10, marginBottom:14 }}>
        Se publica de a una persona por vez — el botón de arriba es solo el borrador de MercadoPago; cada cajero tiene el suyo más abajo.
      </div>

      {pendientes.length > 0 && (
        <div style={{ background:"#fffbeb", border:"1px solid #fde68a", borderRadius:10, padding:"10px 14px", marginBottom:16, fontSize:13 }}>
          ⚠️ {pendientes.length} movimiento(s) de MercadoPago sin asignar obra todavía — resolvelo por WhatsApp antes de publicar.
        </div>
      )}

      {porObraMP.length > 0 && (
        <div style={{ marginBottom:18 }}>
          <div style={{ fontSize:12.5, fontWeight:700, color:C.text, marginBottom:8 }}>MercadoPago, por obra</div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
            {porObraMP.sort((a,b) => (b[1].egresos-b[1].ingresos)-(a[1].egresos-a[1].ingresos)).map(([obra, d]) => (
              <div key={obra} style={{ background:C.surface2, border:`1px solid ${C.border}`, borderRadius:8, padding:"6px 10px", fontSize:12.5 }}>
                <span style={{ fontWeight:700 }}>{obra}</span>
                <span style={{ color:C.muted, marginLeft:6, fontFamily:"'IBM Plex Mono',monospace" }}>{fmtMoneda(d.egresos - d.ingresos)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
        {(datos.cajeros || []).map(c => {
          const porObra = Object.entries(c.por_obra || {}).sort((a,b) => b[1]-a[1]);
          const saldo = c.saldo || 0;
          return (
            <div key={c.nombre} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, padding:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:8, flexWrap:"wrap", gap:8 }}>
                <div style={{ fontSize:14.5, fontWeight:800, color:C.text }}>{c.nombre}</div>
                <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <div style={{ fontSize:17, fontWeight:800, fontFamily:"'IBM Plex Mono',monospace",
                    color: saldo < 0 ? C.red : saldo > 0 ? C.green : C.muted }}>
                    {saldo < 0 ? "Le debemos " : saldo > 0 ? "Tiene sin rendir " : ""}{fmtMoneda(Math.abs(saldo))}
                  </div>
                  {c.pendientes_publicar > 0 && (
                    <button onClick={() => publicar(c.telefono, c.nombre)} disabled={!!publicandoTelefono}
                      style={{ padding:"5px 10px", borderRadius:7, border:`1px solid ${C.accent}`, background:"rgba(5,150,105,.08)",
                        color:C.accent, fontWeight:700, fontSize:11.5, cursor:"pointer", opacity: publicandoTelefono ? 0.6 : 1, whiteSpace:"nowrap" }}>
                      {publicandoTelefono === c.telefono ? "Publicando..." : `Publicar (${c.pendientes_publicar})`}
                    </button>
                  )}
                </div>
              </div>
              {!c.hay_movimientos ? (
                <div style={{ color:C.muted, fontSize:12.5 }}>Sin movimientos nuevos esta semana.</div>
              ) : (
                <div style={{ display:"flex", flexWrap:"wrap", gap:14, fontSize:12.5 }}>
                  {Math.abs(c.saldo_anterior) > 0.5 && (
                    <div>
                      <span style={{ color:C.muted }}>{c.saldo_anterior > 0 ? "Venía a favor" : "Venía debiendo"}</span>{" "}
                      <span style={{ fontWeight:700, fontFamily:"'IBM Plex Mono',monospace" }}>{fmtMoneda(Math.abs(c.saldo_anterior))}</span>
                    </div>
                  )}
                  {c.transferencias > 0.5 && (
                    <div>
                      <span style={{ color:C.muted }}>Le transfirieron</span>{" "}
                      <span style={{ fontWeight:700, fontFamily:"'IBM Plex Mono',monospace" }}>{fmtMoneda(c.transferencias)}</span>
                    </div>
                  )}
                  {c.devoluciones > 0.5 && (
                    <div>
                      <span style={{ color:C.muted }}>Devolvió</span>{" "}
                      <span style={{ fontWeight:700, fontFamily:"'IBM Plex Mono',monospace" }}>{fmtMoneda(c.devoluciones)}</span>
                    </div>
                  )}
                  {porObra.map(([obra, monto]) => (
                    <div key={obra}>
                      <span style={{ color:C.muted }}>{obra}</span>{" "}
                      <span style={{ fontWeight:700, fontFamily:"'IBM Plex Mono',monospace" }}>{fmtMoneda(monto)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PanelCajaChica({ token, onSesionExpirada }) {
  const [cajeros, setCajeros] = useState([]);
  const [cargandoCajeros, setCargandoCajeros] = useState(true);
  const [seleccionadoId, setSeleccionadoId] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [semanaVista, setSemanaVista] = useState(null); // null = semana actual
  const [agregando, setAgregando] = useState(false);
  const [nuevoTelefono, setNuevoTelefono] = useState("");
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [editandoId, setEditandoId] = useState(null);
  const [editTelefono, setEditTelefono] = useState("");
  const [editNombre, setEditNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [obras, setObras] = useState([]);
  const [supervisores, setSupervisores] = useState([]);
  const [mostrandoCierre, setMostrandoCierre] = useState(false);

  const cargarObras = async () => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/obras`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setObras(await r.json());
    } catch {}
  };
  const cargarSupervisores = async () => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/supervisores`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setSupervisores(await r.json());
    } catch {}
  };
  useEffect(() => { cargarObras(); cargarSupervisores(); }, []);

  const agregarObra = async (nombre, alias) => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/obras`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, alias: alias || null }),
      });
      if (r.ok) { await cargarObras(); return true; }
      const err = await r.json().catch(() => ({})); alert(err.detail || "No se pudo agregar"); return false;
    } catch { alert("Error de conexión"); return false; }
  };
  const editarObra = async (obraId, data) => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/obras/${obraId}`, {
        method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (r.ok) { await cargarObras(); return true; }
      const err = await r.json().catch(() => ({})); alert(err.detail || "No se pudo guardar"); return false;
    } catch { alert("Error de conexión"); return false; }
  };
  const borrarObra = async (o) => {
    if (!window.confirm(`¿Sacar "${o.nombre}" de obras en curso?`)) return;
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/obras/${o.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) await cargarObras(); else alert("No se pudo borrar");
    } catch { alert("Error de conexión"); }
  };

  const agregarSupervisor = async (telefono) => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/supervisores`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ telefono }),
      });
      if (r.ok) { await cargarSupervisores(); return true; }
      const err = await r.json().catch(() => ({})); alert(err.detail || "No se pudo agregar"); return false;
    } catch { alert("Error de conexión"); return false; }
  };
  const borrarSupervisor = async (s) => {
    if (!window.confirm(`¿Sacar a ${s.label} de supervisores?`)) return;
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/supervisores/${s.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) await cargarSupervisores(); else alert("No se pudo borrar");
    } catch { alert("Error de conexión"); }
  };

  const guardarMovimiento = async (movId, data) => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/movimientos/${movId}`, {
        method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (r.ok) { if (seleccionadoId) await cargarDetalle(seleccionadoId, true, semanaVista); await cargarCajeros(); return true; }
      const err = await r.json().catch(() => ({})); alert(err.detail || "No se pudo guardar"); return false;
    } catch { alert("Error de conexión"); return false; }
  };
  const borrarMovimiento = async (movId) => {
    if (!window.confirm("¿Borrar este movimiento? No se puede deshacer.")) return;
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/movimientos/${movId}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) { if (seleccionadoId) await cargarDetalle(seleccionadoId, true, semanaVista); await cargarCajeros(); }
      else alert("No se pudo borrar");
    } catch { alert("Error de conexión"); }
  };

  const cargarCajeros = async () => {
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/cajeros`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setCajeros(await r.json());
      else if (r.status === 401) return onSesionExpirada();
    } catch {}
    setCargandoCajeros(false);
  };

  useEffect(() => { cargarCajeros(); const t = setInterval(() => cargarCajeros(), 15000); return () => clearInterval(t); }, []);

  const cargarDetalle = async (id, silencioso, semana) => {
    if (!silencioso) setCargandoDetalle(true);
    try {
      const q = semana ? `?semana=${semana}` : "";
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/cajeros/${id}/detalle${q}`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setDetalle(await r.json());
      else if (r.status === 401) return onSesionExpirada();
    } catch {}
    if (!silencioso) setCargandoDetalle(false);
  };

  useEffect(() => {
    if (!seleccionadoId) { setDetalle(null); return; }
    cargarDetalle(seleccionadoId, false, semanaVista);
    const t = setInterval(() => cargarDetalle(seleccionadoId, true, semanaVista), 15000);
    return () => clearInterval(t);
  }, [seleccionadoId, semanaVista]);

  const agregarCajero = async () => {
    if (!nuevoTelefono.trim() || guardando) return;
    setGuardando(true);
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/cajeros`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ telefono: nuevoTelefono.trim(), nombre: nuevoNombre.trim() || null }),
      });
      if (r.ok) { setNuevoTelefono(""); setNuevoNombre(""); setAgregando(false); await cargarCajeros(); }
      else { const err = await r.json().catch(() => ({})); alert(err.detail || "No se pudo agregar"); }
    } catch { alert("Error de conexión"); }
    setGuardando(false);
  };

  const guardarEdicion = async (id) => {
    if (guardando) return;
    setGuardando(true);
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/cajeros/${id}`, {
        method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ telefono: editTelefono.trim(), nombre: editNombre.trim() }),
      });
      if (r.ok) { setEditandoId(null); await cargarCajeros(); if (seleccionadoId === id) cargarDetalle(id, true); }
      else { const err = await r.json().catch(() => ({})); alert(err.detail || "No se pudo guardar"); }
    } catch { alert("Error de conexión"); }
    setGuardando(false);
  };

  const borrarCajero = async (c) => {
    if (!window.confirm(`¿Sacar a ${c.nombre || c.telefono} de la lista de caja chica?\n\nEl historial ya cargado no se borra, solo deja de atenderlo el bot.`)) return;
    try {
      const r = await fetch(`${API}/whatsapp/admin/caja-chica/cajeros/${c.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) { if (seleccionadoId === c.id) setSeleccionadoId(null); await cargarCajeros(); }
      else alert("No se pudo borrar");
    } catch { alert("Error de conexión"); }
  };

  const abrirComprobante = async (archivoId) => {
    const ventana = window.open("", "_blank");
    try {
      const r = await fetch(`${API}/whatsapp/admin/archivos/${archivoId}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) { ventana?.close(); return; }
      const url = URL.createObjectURL(await r.blob());
      if (ventana) ventana.location.href = url; else window.open(url, "_blank");
    } catch { ventana?.close(); }
  };

  if (seleccionadoId) {
    const cajero = cajeros.find(c => c.id === seleccionadoId);
    return (
      <DetalleCajero cajero={cajero} detalle={detalle} cargando={cargandoDetalle || !detalle}
        obras={obras.map(o => o.nombre)}
        onVolver={() => { setSeleccionadoId(null); setSemanaVista(null); }} onAbrirComprobante={abrirComprobante}
        onGuardarMovimiento={guardarMovimiento} onBorrarMovimiento={borrarMovimiento}
        semanaVista={semanaVista} onCambiarSemana={setSemanaVista} />
    );
  }

  const telefonoCierre = supervisores[0]?.telefono || cajeros[0]?.telefono;
  if (mostrandoCierre && telefonoCierre) {
    return (
      <CierreSemanal token={token} telefono={telefonoCierre} onVolver={() => setMostrandoCierre(false)}
        onPublicado={cargarCajeros} />
    );
  }

  return (
    <div style={{ flex:1, overflowY:"auto", padding:14 }}>
      <GestorObras obras={obras} onAgregar={agregarObra} onEditar={editarObra} onBorrar={borrarObra} />
      <GestorLista titulo="Supervisores (pueden avisar transferencias y manejar obras por WhatsApp)" placeholder="Número (ej: 3482305155)"
        items={supervisores.map(s => ({ id:s.id, label:s.nombre || s.telefono }))} onAgregar={agregarSupervisor} onBorrar={borrarSupervisor} />

      {telefonoCierre && (
        <button onClick={() => setMostrandoCierre(true)}
          style={{ width:"100%", padding:"12px 14px", borderRadius:10, border:`1px solid ${C.accent}`, background:"rgba(5,150,105,.08)",
            color:C.accent, fontWeight:800, fontSize:13.5, cursor:"pointer", marginBottom:18 }}>
          📋 Cierre semanal
        </button>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
        <div style={{ fontSize:12.5, fontWeight:700, color:C.text }}>Cajeros</div>
        <button onClick={() => setAgregando(a => !a)}
          style={{ padding:"6px 12px", borderRadius:8, border:`1px solid ${C.accent}`, background: agregando ? C.surface2 : "rgba(5,150,105,.08)",
            color:C.accent, fontSize:12, fontWeight:700, cursor:"pointer" }}>
          {agregando ? "Cancelar" : "+ Agregar número"}
        </button>
      </div>

      {agregando && (
        <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:12, marginBottom:14, display:"flex", gap:8, flexWrap:"wrap" }}>
          <input placeholder="Número (ej: 3482305155)" value={nuevoTelefono} onChange={e=>setNuevoTelefono(e.target.value)}
            onKeyDown={e => e.key === "Enter" && agregarCajero()}
            style={{ flex:"1 1 160px", padding:"8px 10px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:13, outline:"none" }} />
          <input placeholder="Nombre (opcional)" value={nuevoNombre} onChange={e=>setNuevoNombre(e.target.value)}
            onKeyDown={e => e.key === "Enter" && agregarCajero()}
            style={{ flex:"1 1 140px", padding:"8px 10px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:13, outline:"none" }} />
          <button onClick={agregarCajero} disabled={guardando || !nuevoTelefono.trim()}
            style={{ padding:"8px 16px", borderRadius:8, border:"none", background:C.accent, color:"#fff", fontWeight:700, fontSize:13,
              cursor: nuevoTelefono.trim() ? "pointer" : "default", opacity: guardando ? 0.6 : 1 }}>
            Guardar
          </button>
        </div>
      )}

      {cargandoCajeros ? (
        <div style={{ padding:20, textAlign:"center", color:C.muted, fontSize:13.5 }}>Cargando...</div>
      ) : cajeros.length === 0 ? (
        <div style={{ padding:20, textAlign:"center", color:C.muted, fontSize:13 }}>Todavía no hay ningún número de caja chica. Agregá uno arriba.</div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {cajeros.map(c => (
            <div key={c.id} style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px" }}>
              {editandoId === c.id ? (
                <div style={{ display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>
                  <input value={editTelefono} onChange={e=>setEditTelefono(e.target.value)} placeholder="Número"
                    style={{ flex:"1 1 140px", padding:"7px 9px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:13, outline:"none" }} />
                  <input value={editNombre} onChange={e=>setEditNombre(e.target.value)} placeholder="Nombre"
                    style={{ flex:"1 1 120px", padding:"7px 9px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:13, outline:"none" }} />
                  <button onClick={() => guardarEdicion(c.id)} disabled={guardando}
                    style={{ padding:"7px 12px", borderRadius:8, border:"none", background:C.accent, color:"#fff", fontWeight:700, cursor:"pointer", fontSize:12.5 }}>
                    Guardar
                  </button>
                  <button onClick={() => setEditandoId(null)}
                    style={{ padding:"7px 12px", borderRadius:8, border:"none", background:C.surface2, color:C.text, cursor:"pointer", fontSize:12.5 }}>
                    Cancelar
                  </button>
                </div>
              ) : (
                <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <div onClick={() => setSeleccionadoId(c.id)} style={{ flex:1, cursor:"pointer", minWidth:0 }}>
                    <div style={{ fontWeight:700, fontSize:13.5, color:C.text, display:"flex", alignItems:"center", gap:6 }}>
                      {c.nombre || c.telefono}
                      {!c.activo && <span style={{ fontSize:10.5, color:C.muted, fontWeight:600 }}>(inactivo)</span>}
                    </div>
                    <div style={{ fontSize:11.5, color:C.muted, fontFamily:"'IBM Plex Mono',monospace" }}>{c.telefono}</div>
                  </div>
                  <div style={{ fontSize:13, fontWeight:800, fontFamily:"'IBM Plex Mono',monospace", whiteSpace:"nowrap",
                    color: c.saldo < 0 ? C.red : c.saldo > 0 ? C.green : C.muted }}>
                    {c.saldo < 0 ? "-" : ""}{fmtMoneda(Math.abs(c.saldo))}
                  </div>
                  <button onClick={() => { setEditandoId(c.id); setEditTelefono(c.telefono); setEditNombre(c.nombre || ""); }}
                    title="Editar número o nombre" style={{ background:"none", border:"none", cursor:"pointer", color:C.muted, fontSize:14, padding:2 }}>✎</button>
                  <button onClick={() => borrarCajero(c)} title="Quitar de la lista"
                    style={{ background:"none", border:"none", cursor:"pointer", color:C.muted, fontSize:13, padding:2 }}>🗑</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PanelBotWhatsApp({ token, onLogout, onSesionExpirada }) {
  const [vista, setVista] = useState("chat"); // "chat" | "caja_chica"
  const [leads, setLeads]           = useState([]);
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [busqueda, setBusqueda]     = useState("");
  const [seleccionado, setSeleccionado] = useState(null); // detalle del lead abierto
  const [loadingLista, setLoadingLista] = useState(true);
  const [loadingDetalle, setLoadingDetalle] = useState(false);
  const [textoHumano, setTextoHumano] = useState("");
  const [enviando, setEnviando]     = useState(false);
  const [permisoPush, setPermisoPush] = useState(pushEstado());
  const [marcados, setMarcados] = useState(() => {
    try { return JSON.parse(localStorage.getItem("bot_leads_marcados") || "{}"); }
    catch { return {}; }
  });
  // Última vez que un humano (no el bot) miró la conversación de cada lead, por su
  // propio ultimo_mensaje_at (que solo avanza con mensajes entrantes). Si el lead
  // escribió después de esa marca, está "no visto" aunque el bot ya le haya contestado.
  const [vistos, setVistos] = useState(() => {
    try { return JSON.parse(localStorage.getItem("bot_leads_vistos") || "{}"); }
    catch { return {}; }
  });
  const chatRef = useRef(null);          // contenedor con scroll de la conversación
  const listaRef = useRef(null);         // contenedor con scroll de la lista de chats
  const scrollListaGuardado = useRef(0);
  const abrioNuevaConversacion = useRef(false); // fuerza ir al final al entrar, incluso reabriendo el mismo chat
  const cantMensajesPrevia = useRef(0);

  const toggleMarcado = (id) => {
    setMarcados(prev => {
      const next = { ...prev };
      if (next[id]) delete next[id]; else next[id] = true;
      localStorage.setItem("bot_leads_marcados", JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => { cargarLista(); }, [filtroEstado]);

  // Como en WhatsApp: al abrir una conversación (incluso una ya vista antes) se ve el
  // último mensaje, nunca el principio. Cuando entra uno nuevo por polling baja solo,
  // salvo que el usuario esté leyendo más arriba. useLayoutEffect para que el salto pase
  // antes de pintar, sin que se llegue a ver un instante el tope de la conversación.
  useLayoutEffect(() => {
    const el = chatRef.current;
    if (!el || !seleccionado) return;
    const cant = seleccionado.mensajes?.length || 0;
    const cercaDelFinal = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (abrioNuevaConversacion.current || (cant > cantMensajesPrevia.current && cercaDelFinal)) {
      el.scrollTop = el.scrollHeight;
      abrioNuevaConversacion.current = false;
    }
    cantMensajesPrevia.current = cant;
  }, [seleccionado]);

  // La lista pierde el scroll al entrar a una conversación porque es una pantalla
  // distinta (se desmonta del todo). Al volver, se restaura la posición en la que se
  // había quedado, para no tener que volver a buscar el chat.
  useEffect(() => {
    if (!seleccionado && !loadingLista && listaRef.current) {
      listaRef.current.scrollTop = scrollListaGuardado.current;
    }
  }, [seleccionado, loadingLista]);

  // Mientras la conversación está abierta, cada mensaje entrante que llega (por polling
  // de la lista) queda marcado como visto. Si se cierra sin leer, la marca se queda en el
  // último mensaje visto y la lista la muestra como pendiente, aunque el bot ya respondió.
  useEffect(() => {
    if (!seleccionado) return;
    const lead = leads.find(l => l.id === seleccionado.id);
    if (!lead?.ultimo_mensaje_at || vistos[seleccionado.id] === lead.ultimo_mensaje_at) return;
    setVistos(prev => {
      const next = { ...prev, [seleccionado.id]: lead.ultimo_mensaje_at };
      localStorage.setItem("bot_leads_vistos", JSON.stringify(next));
      return next;
    });
  }, [leads, seleccionado]);

  // Polling: la lista de leads y la conversación abierta se refrescan solas,
  // para no depender de que alguien recargue la página a mano para ver un
  // mensaje nuevo entrar.
  useEffect(() => {
    const t = setInterval(() => { cargarLista(true); }, 8000);
    return () => clearInterval(t);
  }, [filtroEstado]);

  useEffect(() => {
    if (!seleccionado) return;
    const t = setInterval(() => { abrirLead(seleccionado.id, true); }, 5000);
    return () => clearInterval(t);
  }, [seleccionado?.id]);

  const cargarLista = async (silencioso) => {
    if (!silencioso) setLoadingLista(true);
    try {
      const qs = filtroEstado !== "todos" ? `?estado=${filtroEstado}` : "";
      const r = await fetch(`${API}/whatsapp/admin/leads${qs}`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setLeads(await r.json());
      else if (r.status === 401) return onSesionExpirada();
    } catch {}
    if (!silencioso) setLoadingLista(false);
  };

  const abrirLead = async (id, silencioso) => {
    if (!silencioso) setLoadingDetalle(true);
    try {
      const r = await fetch(`${API}/whatsapp/admin/leads/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setSeleccionado(await r.json());
      else if (r.status === 401) return onSesionExpirada();
    } catch {}
    if (!silencioso) setLoadingDetalle(false);
  };

  // Las imágenes se ven en la burbuja del mensaje, no solo como adjunto para abrir aparte.
  // El endpoint pide el token de admin, así que no alcanza con un <img src>: se bajan como
  // blob (como abrirArchivo) y se cachean por id de archivo.
  const [imagenes, setImagenes] = useState({});

  useEffect(() => {
    setImagenes(prev => { Object.values(prev).forEach(u => URL.revokeObjectURL(u)); return {}; });
  }, [seleccionado?.id]);

  useEffect(() => {
    (seleccionado?.archivos || []).filter(a => a.mime_type?.startsWith("image/")).forEach(a => {
      if (imagenes[a.id]) return;
      fetch(`${API}/whatsapp/admin/archivos/${a.id}`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => (r.ok ? r.blob() : null))
        .then(blob => { if (blob) setImagenes(prev => ({ ...prev, [a.id]: URL.createObjectURL(blob) })); })
        .catch(() => {});
    });
  }, [seleccionado?.archivos]);

  // Borra un mensaje del panel y de la memoria del bot. No lo saca del WhatsApp del
  // cliente: la API de WhatsApp Business no permite "eliminar para todos".
  const borrarMensaje = async (m) => {
    if (!m.id) return;
    if (!window.confirm("¿Borrar este mensaje del panel y de la memoria del bot?\n\nOjo: al cliente le sigue apareciendo en su WhatsApp (WhatsApp no permite borrarlo desde la API).")) return;
    try {
      const r = await fetch(`${API}/whatsapp/admin/mensajes/${m.id}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        setSeleccionado(s => s ? { ...s, mensajes: s.mensajes.filter(x => x.id !== m.id) } : s);
      } else {
        alert("No se pudo borrar el mensaje");
      }
    } catch { alert("Error de conexión"); }
  };

  const refrescarDetalle = () => { if (seleccionado) abrirLead(seleccionado.id); };

  const enviarComoHumano = async () => {
    if (!textoHumano.trim() || !seleccionado) return;
    setEnviando(true);
    try {
      const r = await fetch(`${API}/whatsapp/admin/leads/${seleccionado.id}/mensaje`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ texto: textoHumano.trim() }),
      });
      if (r.ok) { setTextoHumano(""); await refrescarDetalle(); await cargarLista(); }
      else {
        const err = await r.json().catch(() => ({}));
        alert(err.detail || "No se pudo enviar el mensaje");
      }
    } catch { alert("Error de conexión"); }
    setEnviando(false);
  };

  // Los archivos se sirven con el token de admin, así que no alcanza con un <a href>:
  // se bajan como blob y se abren en una pestaña nueva.
  const abrirArchivo = async (archivoId) => {
    const ventana = window.open("", "_blank");
    try {
      const r = await fetch(`${API}/whatsapp/admin/archivos/${archivoId}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) { ventana?.close(); alert("No se pudo abrir el archivo"); return; }
      const url = URL.createObjectURL(await r.blob());
      if (ventana) ventana.location.href = url; else window.open(url, "_blank");
    } catch { ventana?.close(); alert("Error de conexión"); }
  };

  const togglePausa = async () => {
    if (!seleccionado) return;
    const accion = seleccionado.bot_activo ? "pausar" : "reactivar";
    await fetch(`${API}/whatsapp/admin/leads/${seleccionado.id}/${accion}`, {
      method: "PUT", headers: { Authorization: `Bearer ${token}` },
    });
    await refrescarDetalle();
    await cargarLista();
  };

  const cambiarEstadoLead = async (estado) => {
    if (!seleccionado) return;
    await fetch(`${API}/whatsapp/admin/leads/${seleccionado.id}/estado`, {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ estado }),
    });
    await refrescarDetalle();
    await cargarLista();
  };

  const leadsFiltrados = leads.filter(l => {
    if (!busqueda.trim()) return true;
    const q = busqueda.trim().toLowerCase();
    return (l.nombre || "").toLowerCase().includes(q) || (l.telefono || "").includes(q) || (l.email || "").toLowerCase().includes(q);
  });

  const abrir = (l) => { abrioNuevaConversacion.current = true; setSeleccionado(null); abrirLead(l.id); };
  const volverALista = () => { setSeleccionado(null); cargarLista(true); };

  // Volver deslizando desde el borde izquierdo, como el gesto nativo de iOS. Solo se mide
  // el gesto (sin mover nada con el dedo mientras se desliza, eso tocaba el DOM a mitad del
  // toque y quedaba la pantalla rota en iOS) y recién al soltar, si corresponde, se navega.
  const swipeRef = useRef({ activo: false, startX: 0, startY: 0 });

  const onTouchStartConv = (e) => {
    const t = e.touches[0];
    if (t.clientX > 24) return;
    swipeRef.current = { activo: true, startX: t.clientX, startY: t.clientY };
  };
  const onTouchEndConv = (e) => {
    const s = swipeRef.current;
    if (!s.activo) return;
    s.activo = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.startX;
    const dy = t.clientY - s.startY;
    if (dx > 60 && Math.abs(dy) < 50) volverALista();
  };

  const pedirPush = async () => {
    const r = await activarPushAdmin(token);
    setPermisoPush(pushEstado());
    if (r.ok) alert("Listo, quedaste suscripto de nuevo. Probá mandarte un push de prueba.");
    else if (r.motivo === "sin_permiso") {
      alert("El navegador no te dejó activar notificaciones. Podés habilitarlas desde los permisos del sitio.");
    } else alert("No se pudo renovar la suscripción. Probá de nuevo en un rato.");
  };

  // ── Pantalla de conversación (una por vez, como WhatsApp) ──────────────────
  if (seleccionado || loadingDetalle) {
    return (
      <div onTouchStart={onTouchStartConv} onTouchEnd={onTouchEndConv}
        style={{ display:"flex", flexDirection:"column", height:"100dvh", background:C.bg, fontFamily:"'Syne',sans-serif" }}>
        <div style={{ padding:"10px 14px", borderBottom:`1px solid ${C.border}`, background:C.surface,
          display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          <button onClick={volverALista} title="Volver"
            style={{ display:"flex", alignItems:"center", background:"none", border:"none", cursor:"pointer", color:C.text, padding:4, flexShrink:0 }}>
            <ChevronLeft size={22} />
          </button>
          {seleccionado && (
            <>
              <div style={{ flex:1, minWidth:120 }}>
                <div style={{ fontWeight:800, fontSize:14.5, color:C.text }}>{seleccionado.nombre || "Sin nombre"}</div>
                <div style={{ fontSize:11.5, color:C.muted }}>{seleccionado.telefono}{seleccionado.email ? ` · ${seleccionado.email}` : ""}</div>
              </div>
              <button onClick={() => toggleMarcado(seleccionado.id)}
                title={marcados[seleccionado.id] ? "Quitar marca" : "Marcar para escribir mañana"}
                style={{ background:"none", border:"none", cursor:"pointer", padding:4, display:"flex", flexShrink:0 }}>
                <Star size={19} fill={marcados[seleccionado.id] ? C.warn : "none"} color={marcados[seleccionado.id] ? C.warn : C.muted} />
              </button>
              <select value={seleccionado.estado} onChange={e=>cambiarEstadoLead(e.target.value)}
                style={{ padding:"6px 8px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:12, cursor:"pointer" }}>
                {ESTADOS_LEAD_BOT.map(e => <option key={e} value={e}>{e.replace("_"," ")}</option>)}
              </select>
              <button onClick={togglePausa}
                style={{ padding:"6px 10px", fontSize:12, fontWeight:700, borderRadius:8, cursor:"pointer", whiteSpace:"nowrap",
                  background: seleccionado.bot_activo ? "#fef2f2" : "#f0fdf4",
                  color: seleccionado.bot_activo ? C.red : C.green,
                  border: `1px solid ${seleccionado.bot_activo ? "#fecaca" : "#bbf7d0"}` }}>
                {seleccionado.bot_activo ? "⏸ Pausar" : "▶ Reactivar"}
              </button>
            </>
          )}
        </div>

        {loadingDetalle ? (
          <div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", color:C.muted, fontSize:13 }}>Cargando...</div>
        ) : (
          <>
            {seleccionado.archivos?.length > 0 && (
              <div style={{ padding:"8px 14px", borderBottom:`1px solid ${C.border}`, background:C.surface, display:"flex", gap:8, flexWrap:"wrap" }}>
                {seleccionado.archivos.map((a) => (
                  <button key={a.id} onClick={() => abrirArchivo(a.id)}
                    style={{ fontSize:12, color:C.accent2, border:"none", cursor:"pointer", fontWeight: a.tipo === "comprobante" ? 700 : 400,
                      background:C.surface2, padding:"3px 8px", borderRadius:6 }}>
                    📎 {a.tipo === "comprobante" ? "Comprobante" : (a.nombre_archivo || "Adjunto")}
                  </button>
                ))}
              </div>
            )}

            <div ref={chatRef} style={{ flex:1, overflowY:"auto", padding:14, display:"flex", flexDirection:"column", gap:8 }}>
              {seleccionado.mensajes.length === 0 ? (
                <div style={{ color:C.muted, fontSize:13, textAlign:"center", marginTop:20 }}>Todavía no hay mensajes</div>
              ) : seleccionado.mensajes.map((m,i) => {
                const deLead = m.direccion === "in";
                const archivoImg = seleccionado.archivos?.find(a => a.mensaje_id === m.id && a.mime_type?.startsWith("image/"));
                // El corchete es la etiqueta interna para el agente ("[El lead envió una
                // imagen] <caption>"); acá ya se ve la imagen, así que solo interesa el resto.
                const textoLimpio = archivoImg ? (m.contenido || "").replace(/^\[[^\]]+\]\s*/, "") : m.contenido;
                return (
                  <div key={m.id || i} style={{ display:"flex", alignItems:"center", gap:4, justifyContent: deLead ? "flex-start" : "flex-end" }}>
                    {!deLead && m.id && (
                      <button onClick={() => borrarMensaje(m)} title="Borrar mensaje"
                        style={{ background:"none", border:"none", cursor:"pointer", fontSize:13, color:C.muted, padding:2, opacity:0.5 }}>🗑</button>
                    )}
                    <div style={{ maxWidth:"78%", padding: m.tipo === "reaction" ? "4px 10px" : "8px 12px", borderRadius:14, fontSize:13.5, lineHeight:1.4,
                      background: deLead ? C.surface : (m.autor === "humano" ? C.accent : "#f0fdf4"),
                      color: deLead ? C.text : (m.autor === "humano" ? "#fff" : C.text),
                      border: deLead ? `1px solid ${C.border}` : "none" }}>
                      {m.tipo === "reaction" ? (
                        <div style={{ fontSize:24, lineHeight:1.2 }}>{m.contenido || "🙂"}</div>
                      ) : (
                        <>
                          {m.tipo !== "texto" && !archivoImg && <div style={{ fontSize:10, opacity:0.75, textTransform:"uppercase", marginBottom:2 }}>{m.tipo}{m.autor === "humano" ? " · humano" : m.autor === "bot" ? " · bot" : ""}</div>}
                          {archivoImg && (
                            imagenes[archivoImg.id] ? (
                              <img src={imagenes[archivoImg.id]} alt="Imagen enviada" onClick={() => abrirArchivo(archivoImg.id)}
                                style={{ maxWidth:220, maxHeight:280, borderRadius:10, display:"block", cursor:"pointer", marginBottom: textoLimpio ? 4 : 0 }} />
                            ) : (
                              <div style={{ width:180, height:120, borderRadius:10, background:C.surface2, display:"flex",
                                alignItems:"center", justifyContent:"center", color:C.muted, fontSize:11, marginBottom: textoLimpio ? 4 : 0 }}>Cargando imagen...</div>
                            )
                          )}
                          {(textoLimpio || (!archivoImg && m.media_url)) && (
                            <div style={{ whiteSpace:"pre-wrap" }}>{textoLimpio || "[archivo adjunto]"}</div>
                          )}
                        </>
                      )}
                      <div style={{ fontSize:10, opacity:0.7, marginTop:3, textAlign:"right" }}>{fmtHora(m.created_at)}</div>
                    </div>
                    {deLead && m.id && (
                      <button onClick={() => borrarMensaje(m)} title="Borrar mensaje"
                        style={{ background:"none", border:"none", cursor:"pointer", fontSize:13, color:C.muted, padding:2, opacity:0.5 }}>🗑</button>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ borderTop:`1px solid ${C.border}`, background:C.surface, padding:10, display:"flex", gap:8 }}>
              <textarea value={textoHumano} onChange={e=>setTextoHumano(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey) { e.preventDefault(); enviarComoHumano(); }
                  // Shift+Enter o Ctrl+Enter: dejar pasar el Enter normal, que inserta el salto de línea.
                }}
                placeholder="Responder como humano... (Shift+Ctrl+Enter para bajar de línea)"
                rows={1}
                style={{ flex:1, padding:"10px 14px", borderRadius:20, border:`1px solid ${C.border}`, background:C.surface2, color:C.text,
                  fontFamily:"inherit", fontSize:14, outline:"none", resize:"none", maxHeight:120, overflowY:"auto", lineHeight:1.4 }} />
              <button onClick={enviarComoHumano} disabled={enviando || !textoHumano.trim()}
                style={{ width:40, height:40, borderRadius:"50%", border:"none", cursor: textoHumano.trim() ? "pointer" : "default", flexShrink:0,
                  background: textoHumano.trim() ? C.accent : C.surface2, color: textoHumano.trim() ? "#fff" : C.muted,
                  display:"flex", alignItems:"center", justifyContent:"center", opacity: enviando ? 0.6 : 1 }}>
                <Send size={16} />
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ── Pantalla de lista (conversaciones, más reciente arriba) ────────────────
  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100dvh", background:C.bg, fontFamily:"'Syne',sans-serif" }}>
      <div style={{ padding:"12px 16px", borderBottom:`1px solid ${C.border}`, background:C.surface, display:"flex", alignItems:"center", gap:12 }}>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:17, fontWeight:800, color:C.text }}>Chat del bot</div>
          <div style={{ fontSize:11, color:C.muted, fontFamily:"'IBM Plex Mono',monospace" }}>FAIM OBRAS</div>
        </div>
        {pushSoportado() && (
          <button onClick={pedirPush}
            title={permisoPush === "granted" ? "Volver a activar: por si la suscripción quedó vieja y no te llegan" : "Activar notificaciones"}
            style={{ display:"flex", alignItems:"center", gap:5, padding:"6px 10px", borderRadius:18, cursor:"pointer",
              fontFamily:"inherit", fontSize:12, fontWeight:600, border:`1px solid ${C.accent}`, background:"rgba(5,150,105,.08)", color:C.accent }}>
            <Bell size={13} /> {permisoPush === "granted" ? "Renovar notif." : "Notificaciones"}
          </button>
        )}
        {onLogout && (
          <button onClick={onLogout} style={{ fontSize:12, color:C.muted, background:"none", border:"none", cursor:"pointer" }}>Salir</button>
        )}
      </div>

      <div style={{ display:"flex", gap:6, padding:"8px 10px 0", background:C.surface, borderBottom:`1px solid ${C.border}` }}>
        {[["chat","Chat"],["caja_chica","Caja chica"]].map(([v,label]) => (
          <button key={v} onClick={() => setVista(v)}
            style={{ padding:"7px 14px", fontSize:12.5, fontWeight:700, cursor:"pointer", border:"none", borderBottom: vista===v ? `2px solid ${C.accent}` : "2px solid transparent",
              background:"none", color: vista===v ? C.accent : C.muted }}>
            {label}
          </button>
        ))}
      </div>

      {vista === "caja_chica" ? (
        <PanelCajaChica token={token} onSesionExpirada={onSesionExpirada} />
      ) : (
      <>
      {pushSoportado() && permisoPush !== "granted" && (
        <div style={{ padding:"7px 16px", background:"rgba(217,119,6,.08)", color:C.warn, fontSize:11.5, display:"flex", alignItems:"center", gap:6 }}>
          <BellOff size={12} /> Si instalaste esta página como app en el celular, activá las notificaciones para enterarte de las derivaciones sin tener que estar mirando.
        </div>
      )}

      <div style={{ padding:10, borderBottom:`1px solid ${C.border}`, background:C.surface, display:"flex", flexDirection:"column", gap:8 }}>
        <input value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar por nombre, tel o email..."
          style={{ padding:"9px 12px", border:`1px solid ${C.border}`, borderRadius:10, fontSize:13.5, outline:"none", background:C.surface2 }} />
        <div style={{ display:"flex", gap:8 }}>
          <select value={filtroEstado} onChange={e=>setFiltroEstado(e.target.value)}
            style={{ flex:1, padding:"8px 10px", border:`1px solid ${C.border}`, borderRadius:10, fontSize:13, outline:"none", cursor:"pointer", background:C.surface2 }}>
            <option value="todos">Todos los estados</option>
            {ESTADOS_FILTRO.map(e => <option key={e} value={e}>{e.replace("_"," ")}</option>)}
          </select>
          <button onClick={() => setFiltroEstado(filtroEstado === "cliente" ? "todos" : "cliente")}
            style={{ padding:"8px 14px", borderRadius:10, fontSize:13, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap",
              border:`1px solid ${filtroEstado === "cliente" ? C.accent : C.border}`,
              background: filtroEstado === "cliente" ? C.accent : C.surface2,
              color: filtroEstado === "cliente" ? "#fff" : C.text }}>
            Clientes
          </button>
        </div>
      </div>

      <div ref={listaRef} onScroll={e => { scrollListaGuardado.current = e.currentTarget.scrollTop; }}
        style={{ flex:1, overflowY:"auto" }}>
        {loadingLista ? (
          <div style={{ padding:30, textAlign:"center", color:C.muted, fontSize:13.5 }}>Cargando...</div>
        ) : leadsFiltrados.length === 0 ? (
          <div style={{ padding:30, textAlign:"center", color:C.muted, fontSize:13.5 }}>Sin leads</div>
        ) : leadsFiltrados.map(l => {
          const noVisto = !!l.ultimo_mensaje_at && (!vistos[l.id] || new Date(l.ultimo_mensaje_at) > new Date(vistos[l.id]));
          return (
          <div key={l.id} onClick={()=>abrir(l)} role="button" tabIndex={0}
            onKeyDown={e => { if (e.key === "Enter") abrir(l); }}
            style={{ width:"100%", background: marcados[l.id] ? "#fffbeb" : "none", border:"none", borderBottom:`1px solid ${C.border}`,
              padding:"13px 16px", cursor:"pointer", textAlign:"left", display:"flex", alignItems:"center", gap:12 }}>
            <div style={{ width:38, height:38, borderRadius:"50%", background:C.surface2, border:`1px solid ${C.border}`,
              display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:700, color:C.muted, flexShrink:0,
              fontFamily:"'IBM Plex Mono', monospace" }}>
              {(l.nombre || l.telefono || "??").trim().slice(0,2).toUpperCase()}
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                {noVisto && <span title="Sin leer" style={{ width:9, height:9, borderRadius:"50%", background:C.accent2, flexShrink:0 }} />}
                <span style={{ fontSize:14, fontWeight: noVisto ? 800 : 700, color:C.text }}>{l.nombre || l.telefono}</span>
                {!l.bot_activo && <span title="Bot pausado" style={{ fontSize:11 }}>⏸</span>}
              </div>
              <div style={{ fontSize:12, color:C.muted, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{l.telefono}</div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:5, flexShrink:0 }}>
              <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                <span style={{ fontSize:10.5, color:C.muted }}>{fmtHora(l.ultimo_mensaje_at)}</span>
                <button onClick={e => { e.stopPropagation(); toggleMarcado(l.id); }}
                  title={marcados[l.id] ? "Quitar marca" : "Marcar para escribir mañana"}
                  style={{ background:"none", border:"none", cursor:"pointer", padding:2, display:"flex" }}>
                  <Star size={14} fill={marcados[l.id] ? C.warn : "none"} color={marcados[l.id] ? C.warn : C.muted} />
                </button>
              </div>
              <BadgeEstadoLead estado={l.estado} />
            </div>
          </div>
          );
        })}
      </div>
      </>
      )}
    </div>
  );
}

// ── Main (login + página) ──────────────────────────────────────────────────
export default function BotChatPanel() {
  const [token, setToken]           = useState(null);
  const [loading, setLoading]       = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass]   = useState("");
  const [loginError, setLoginError] = useState("");
  const [sesionExpirada, setSesionExpirada] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem("obras_admin_token");
    if (t) setToken(t);
    setLoading(false);
  }, []);

  const loginAdmin = async () => {
    setLoginError("");
    try {
      const res = await fetch(`${API}/admin/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPass })
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem("obras_admin_token", data.token);
        setToken(data.token);
        setSesionExpirada(false);
      } else setLoginError("Credenciales incorrectas");
    } catch { setLoginError("Error de conexión"); }
  };

  const logout = () => {
    localStorage.removeItem("obras_admin_token");
    setToken(null);
  };

  // El backend devuelve 401 cuando el token guardado ya no es válido (venció
  // a los 7 días, o quedó firmado con un JWT_SECRET viejo tras un redeploy).
  // Antes esto fallaba en silencio: la lista/conversación quedaba vacía sin
  // avisar nada, como si "no cargaran los mensajes".
  const sesionExpiradaHandler = () => {
    localStorage.removeItem("obras_admin_token");
    setToken(null);
    setSesionExpirada(true);
  };

  if (loading) return null;

  if (!token) return (
    <div style={{ minHeight:"100dvh", background:C.bg, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'Syne',sans-serif" }}>
      <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:48, width:320, boxShadow:"0 4px 24px rgba(0,0,0,0.06)" }}>
        <div style={{ fontSize:22, fontWeight:800, color:C.accent, marginBottom:4 }}>FAIM OBRAS</div>
        <div style={{ fontSize:11, color:C.muted, marginBottom:32, fontFamily:"'IBM Plex Mono',monospace", letterSpacing:"2px" }}>CHAT DEL BOT</div>
        {sesionExpirada && <div style={{ color:C.warn, fontSize:13, marginBottom:16, textAlign:"center" }}>Tu sesión expiró. Volvé a ingresar.</div>}
        <div style={{ marginBottom:12 }}>
          <label style={{ display:"block", fontSize:11, color:C.muted, marginBottom:5, fontWeight:600, letterSpacing:"1px", textTransform:"uppercase" }}>Email</label>
          <input value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} type="email"
            style={{ width:"100%", padding:"10px 12px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:14, boxSizing:"border-box", background:C.surface2, outline:"none" }} />
        </div>
        <div style={{ marginBottom:20 }}>
          <label style={{ display:"block", fontSize:11, color:C.muted, marginBottom:5, fontWeight:600, letterSpacing:"1px", textTransform:"uppercase" }}>Contraseña</label>
          <input value={loginPass} onChange={e=>setLoginPass(e.target.value)} type="password" onKeyDown={e=>e.key==="Enter"&&loginAdmin()}
            style={{ width:"100%", padding:"10px 12px", border:`1px solid ${C.border}`, borderRadius:8, fontSize:14, boxSizing:"border-box", background:C.surface2, outline:"none" }} />
        </div>
        {loginError && <div style={{ color:C.red, fontSize:13, marginBottom:12, textAlign:"center" }}>{loginError}</div>}
        <button onClick={loginAdmin} style={{ width:"100%", padding:12, background:C.accent, color:"white", border:"none", borderRadius:8, fontSize:15, fontWeight:700, cursor:"pointer", fontFamily:"'Syne',sans-serif" }}>
          Ingresar
        </button>
      </div>
    </div>
  );

  return <PanelBotWhatsApp token={token} onLogout={logout} onSesionExpirada={sesionExpiradaHandler} />;
}
