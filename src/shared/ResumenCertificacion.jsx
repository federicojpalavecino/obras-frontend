import { useEffect, useState } from "react";
import api from "../cotizador/api";

// Resumen de certificación de una obra. Lo usan Gestión de obra y la pantalla
// de Certificados, y los dos leen el mismo endpoint: así no pueden decir cosas
// distintas (lo pidió Alejandro, tenant 101, el 17/12).
const C = { surface: "#ffffff", surface2: "#f1f3f5", border: "#e0e0e8", text: "#1a1a2e",
            muted: "#6b7280", accent2: "#7c3aed", warn: "#d97706", green: "#10b981", red: "#ef4444" };
const mono = "'IBM Plex Mono',monospace";
const fmt = (n) => "$ " + Math.round(n || 0).toLocaleString("es-AR");

function Kpi({ label, valor, color, sub }) {
  return (
    <div style={{ flex: "1 1 150px", minWidth: 0 }}>
      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8, color: C.muted, fontWeight: 700 }}>{label}</div>
      <div style={{ fontFamily: mono, fontSize: 18, fontWeight: 700, color: color || C.text, marginTop: 2 }}>{fmt(valor)}</div>
      {sub && <div style={{ fontSize: 11, color: C.muted, marginTop: 1 }}>{sub}</div>}
    </div>
  );
}

export default function ResumenCertificacion({ presupuestoId, recarga }) {
  const [r, setR] = useState(null);
  useEffect(() => {
    api.get(`/presupuestos/${presupuestoId}/resumen-certificacion`).then(x => setR(x.data)).catch(() => setR(null));
  }, [presupuestoId, recarga]);
  if (!r) return null;

  const pct = r.anticipo_pct || 0;
  const th = { fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5, color: C.muted, fontWeight: 700,
               padding: "6px 8px", textAlign: "right", whiteSpace: "nowrap" };
  const td = { fontFamily: mono, fontSize: 12.5, padding: "7px 8px", textAlign: "right", whiteSpace: "nowrap" };

  return (
    <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 16, marginBottom: 16, color: C.text }}>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
        <Kpi label="Presupuesto total" valor={r.total_presupuesto}
             sub={r.total_adicionales > 0 ? `Incluye ${fmt(r.total_adicionales)} de adicionales` : null} />
        <Kpi label={pct ? `Anticipo cobrado (${pct}%)` : "Anticipo cobrado"} valor={r.anticipo_cobrado} color={C.accent2} />
        <Kpi label="Total certificado" valor={r.total_certificado} color={C.warn}
             sub={r.total_presupuesto > 0 ? `${(r.total_certificado / r.total_presupuesto * 100).toFixed(1)}% del presupuesto` : null} />
        <Kpi label="Total cobrado" valor={r.total_cobrado} color={C.green} sub="Anticipo + certificados" />
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.border}` }}>
              <th style={{ ...th, textAlign: "left" }}>Concepto</th>
              <th style={th}>Monto</th>
              <th style={th}>Desc. anticipo</th>
              <th style={th}>Cobrado</th>
              <th style={th}>Pendiente</th>
            </tr>
          </thead>
          <tbody>
            {r.anticipo_cobrado > 0 && (
              <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                <td style={{ ...td, fontFamily: "inherit", textAlign: "left", fontWeight: 600 }}>Anticipo</td>
                <td style={td}>{fmt(r.anticipo_cobrado)}</td>
                <td style={{ ...td, color: C.muted }}>—</td>
                <td style={{ ...td, color: C.green }}>{fmt(r.anticipo_cobrado)}</td>
                <td style={{ ...td, color: C.muted }}>—</td>
              </tr>
            )}
            {r.certificados.map(c => (
              <tr key={c.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                <td style={{ ...td, fontFamily: "inherit", textAlign: "left" }}>
                  <div style={{ fontWeight: 600 }}>Certificado Nº {c.numero}</div>
                  <div style={{ fontSize: 11, color: C.muted }}>{c.fecha ? new Date(c.fecha + "T12:00:00").toLocaleDateString("es-AR") : ""} · avance {c.avance_pct.toFixed(1)}%</div>
                  {c.monto_adicionales > 0 && <div style={{ fontSize: 11, color: C.muted }}>Incluye {fmt(c.monto_adicionales)} de adicionales{pct ? ", sin descuento de anticipo" : ""}</div>}
                </td>
                <td style={td}>{fmt(c.monto)}</td>
                <td style={{ ...td, color: c.descuento_anticipo > 0 ? C.accent2 : C.muted }}>
                  {c.descuento_anticipo > 0 ? "− " + fmt(c.descuento_anticipo) : "—"}
                  {c.anticipo_a_descontar > 1 && (
                    <div style={{ fontFamily: "inherit", fontSize: 10.5, color: C.warn }}>falta {fmt(c.anticipo_a_descontar)}</div>
                  )}
                </td>
                <td style={{ ...td, color: c.cobrado > 0 ? C.green : C.muted }}>{c.cobrado > 0 ? fmt(c.cobrado) : "—"}</td>
                <td style={{ ...td, fontWeight: 700, color: c.pendiente > 1 ? C.red : C.green }}>{c.pendiente > 1 ? fmt(c.pendiente) : "Cobrado"}</td>
              </tr>
            ))}
            <tr style={{ background: C.surface2 }}>
              <td style={{ ...td, fontFamily: "inherit", textAlign: "left", fontWeight: 700 }}>Subtotal</td>
              <td style={{ ...td, fontWeight: 700 }}>{fmt(r.total_certificado)}</td>
              <td style={{ ...td, fontWeight: 700, color: C.accent2 }}>{r.anticipo_descontado > 0 ? "− " + fmt(r.anticipo_descontado) : "—"}</td>
              <td style={{ ...td, fontWeight: 700, color: C.green }}>{fmt(r.total_cobrado)}</td>
              <td style={{ ...td, fontWeight: 700, color: r.pendiente_certificados > 1 ? C.red : C.green }}>{fmt(r.pendiente_certificados)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11, color: C.muted, marginTop: 6 }}>
        El subtotal cobrado suma el anticipo y lo cobrado de cada certificado. Lo que se cubrió con el anticipo figura en «Desc. anticipo».
      </div>

      {(r.adicionales || []).length > 0 && (
        <div style={{ marginTop: 12, borderTop: `1px solid ${C.border}`, paddingTop: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Adicionales{pct ? " (no llevan descuento de anticipo)" : ""}</div>
          {r.adicionales.map(a => (
            <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12.5, padding: "4px 0" }}>
              <span>{a.nombre}</span>
              <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <span style={{ fontFamily: mono, fontWeight: 700 }}>{fmt(a.total)}</span>
                <span style={{ display: "block", fontSize: 11, color: a.total - a.certificado > 1 ? C.warn : C.green }}>
                  {a.total - a.certificado > 1 ? `Sin certificar: ${fmt(a.total - a.certificado)}` : "Certificado"}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
        <div style={{ flex: "1 1 220px", background: C.surface2, borderRadius: 10, padding: "10px 12px" }}>
          <div style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>Anticipo pendiente de descontar</div>
          <div style={{ fontFamily: mono, fontSize: 17, fontWeight: 700, color: C.accent2 }}>{fmt(r.anticipo_sin_descontar)}</div>
          <div style={{ fontSize: 11, color: C.muted }}>Se va descontando en los próximos certificados</div>
        </div>
        <div style={{ flex: "1 1 220px", background: C.surface2, borderRadius: 10, padding: "10px 12px" }}>
          <div style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>Falta cobrar del presupuesto</div>
          <div style={{ fontFamily: mono, fontSize: 17, fontWeight: 700, color: C.red }}>{fmt(r.saldo_presupuesto)}</div>
          <div style={{ fontSize: 11, color: C.muted }}>Presupuesto total menos todo lo cobrado</div>
        </div>
      </div>
    </div>
  );
}
