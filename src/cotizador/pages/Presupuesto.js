// FAIM OBRAS build 1778463399
import '../index.css';
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getPresupuesto, actualizarPresupuesto, cerrarPresupuesto, reabrirPresupuesto,
  getCategorias, getItems, agregarLinea, actualizarLinea, eliminarLinea, moverRubro, moverLinea, eliminarRubro,
  duplicarPresupuesto, getVariacionPrecios, actualizarPrecios
} from '../api';
import api from '../api';
import { ArrowLeft, Lock, Unlock, Search, Plus, FileText, BarChart2, X, Printer, TrendingUp, Package, Building2, Settings, Eye, Check, Edit2, Trash2, AlignLeft, Clipboard } from 'lucide-react';
// Paleta fija para marcar ítems en la pantalla del presupuesto (ej. "falta
// cómputo", "precio a confirmar"): el color no tiene un significado fijo, lo
// define cada estudio a su gusto.
const PALETA_MARCAS = ['#ef4444', '#f59e0b', '#eab308', '#3b82f6', '#10b981', '#8b5cf6'];
const hexToRgba = (hex, alpha) => {
  const h = (hex || '').replace('#', '');
  if (h.length !== 6) return 'transparent';
  const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
import PrintPresupuesto from './PrintPresupuesto';
import PanelAnalisis from './PanelAnalisis';
import PanelComputo from './PanelComputo';
import PanelEntregables from './PanelEntregables';
import MobileMenu from './MobileMenu';
import { coincide } from '../buscar';
import { parseNum } from '../num';
import { localidadYFecha } from '../tenant';
import BarraDeshacer from '../BarraDeshacer';
import { registrar, limpiar, deshacerUltima, useAtajoDeshacer } from '../deshacer';
import '../print.css';

import { imprimirHTML } from '../../utils/imprimir';
const fmt = (n) => {
  if (!n && n !== 0) return '—';
  if (n === 0) return '$ 0';
  return '$ ' + Math.round(n).toLocaleString('es-AR');
};

export default function Presupuesto() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [categorias, setCategorias] = useState([]);
  const [items, setItems] = useState([]);
  const [catSeleccionada, setCatSeleccionada] = useState(null);
  // Con qué catálogo se está cargando este presupuesto: '' = los dos juntos,
  // 'sistema' o 'propio'. Se elige una vez y se trabaja con ese, que es como se
  // presupuesta: no se mezcla el criterio del estudio con el del sistema en la
  // misma obra.
  const [catalogo, setCatalogo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  // En una pantalla de celular las tres columnas de ejecución no entran: se
  // arranca por el precio, que es lo que se mira en obra, y el resto queda en
  // el menú de los tres puntos.
  const [vista, setVista] = useState(
    typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches
      ? 'comercial' : 'ambos');
  const [loading, setLoading] = useState(true);
  const [modalLibre, setModalLibre] = useState(false);
  const [itemLibre, setItemLibre] = useState({ nombre_libre: '', unidad_libre: 'Gl', costo_directo_libre: '', cantidad: 1, es_material: false });
  const [modoLibre, setModoLibre] = useState('global'); // 'global' | 'desglosado'
  const [libreAbrirAnalisis, setLibreAbrirAnalisis] = useState(false); // abrir panel tras crear
  const [itemPendiente, setItemPendiente] = useState(null); // ítem catálogo esperando rubro destino
  const [rubroLibreSelec, setRubroLibreSelec] = useState(''); // rubro destino para ítem libre
  const [rubroLibreNuevoNombre, setRubroLibreNuevoNombre] = useState(''); // nombre si eligió "+ Nuevo rubro"
  const [modalNuevoRubro, setModalNuevoRubro] = useState(false);
  const [nuevoRubroNombre, setNuevoRubroNombre] = useState('');
  const [coefs, setCoefs] = useState(null);
  const [guardando, setGuardando] = useState(false);

  // ── Deshacer (Ctrl+Z) ──────────────────────────────────────────────────────
  const [avisoUndo, setAvisoUndo] = useState('');
  const avisar = (msg) => setAvisoUndo(msg);
  // La pila es de este presupuesto: al cambiar de obra se vacía.
  useEffect(() => { limpiar(); return limpiar; }, [id]);
  const hacerDeshacer = async () => {
    const r = await deshacerUltima();
    setAvisoUndo('');
    if (r.ok) return setAvisoUndo(`↶ Deshecho: ${r.etiqueta}`);
    if (r.motivo === 'cambio') return setAvisoUndo('⚠ Eso cambió desde entonces — no se deshizo para no pisar el cambio');
    if (r.motivo === 'error') return setAvisoUndo('⚠ No se pudo deshacer');
  };
  useAtajoDeshacer(hacerDeshacer);
  const [printMode, setPrintMode] = useState('comercial');
  const [lineaSeleccionada, setLineaSeleccionada] = useState(null);
  const [computoLinea, setComputoLinea] = useState(null); // ítem con panel de cómputo abierto
  const [lineaSeleccionadaAdic, setLineaSeleccionadaAdic] = useState(null);
  const [computoAdicLinea, setComputoAdicLinea] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false); // mobile sidebar toggle
  const [coefsOpen, setCoefsOpen] = useState(false); // coeficientes panel collapsed by default
  const [observaciones, setObservaciones] = useState(''); // observación general del presupuesto
  const [obsOpen, setObsOpen] = useState(false);
  const [introduccion, setIntroduccion] = useState(''); // texto que va ANTES del listado de items
  const [introOpen, setIntroOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false); // mobile header menu
  const [editandoNombreId, setEditandoNombreId] = useState(null); // id de línea en edición de nombre
  const [nombreEditVal, setNombreEditVal] = useState('');
  const [editandoRubroNum, setEditandoRubroNum] = useState(null);
  const [rubroEditVal, setRubroEditVal] = useState('');
  const [marcaPickerId, setMarcaPickerId] = useState(null); // id de línea con el selector de color abierto

  // Adicionales
  const [adicionales, setAdicionales] = useState([]);
  const [modalAdicional, setModalAdicional] = useState(null); // { id, nombre_obra, estado } | 'nuevo'
  const [busquedaAdic, setBusquedaAdic] = useState('');
  const [catAdic, setCatAdic] = useState(null);
  const [itemsAdic, setItemsAdic] = useState([]);
  const [itemLibreAdic, setItemLibreAdic] = useState({ nombre_libre: '', unidad_libre: 'Gl', costo_directo_libre: '', cantidad: 1 });
  const [showLibreAdic, setShowLibreAdic] = useState(false);
  const [creandoAdic, setCreandoAdic] = useState(false);
  const [proyectos, setProyectos] = useState([]);
  // Igual que en Análisis de costos: el filtro de catálogo propio/sistema solo
  // aparece si el estudio realmente tiene ítems propios cargados.
  const [hayPropios, setHayPropios] = useState(false);

  useEffect(() => { cargar(); cargarAdicionales(); }, [id]);

  useEffect(() => {
    getItems(null, 'propio').then(r => setHayPropios((r.data || []).length > 0)).catch(() => {});
  }, []);
  // Los rubros dependen del catálogo elegido, y al cambiarlo se limpia el rubro
  // seleccionado: los ids de un catálogo no existen en el otro.
  useEffect(() => {
    getCategorias(catalogo).then(r => setCategorias(r.data));
    setCatSeleccionada(null);
    setCatAdic(null);
  }, [catalogo]);
  useEffect(() => {
    getItems(catSeleccionada, catalogo).then(r => setItems(r.data));
  }, [catSeleccionada, catalogo]);
  useEffect(() => {
    getItems(catAdic, catalogo).then(r => setItemsAdic(r.data));
  }, [catAdic, catalogo]);

  const cargar = async (silent = false) => {
    // Solo hace falta para servicios, pero pedirlo siempre es una llamada
    // barata y evita un salto visual cuando se cambia el tipo.
    api.get('/honorarios/config').then(r => setArancel(r.data && Array.isArray(r.data.tareas) ? r.data : null)).catch(() => {});
    api.get('/valores-k').then(r => setValoresK(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    if (!silent) setLoading(true);
    try {
      const res = await getPresupuesto(id);
      setData(res.data);
      setCoefs({
        k_materiales: res.data.coeficientes.k_materiales,
        k_mano_obra: res.data.coeficientes.k_mano_obra,
        k_maquinaria: res.data.coeficientes.k_maquinaria,
        gg_porcentaje: res.data.coeficientes.gg_porcentaje,
        ben_porcentaje: res.data.coeficientes.ben_porcentaje,
        iva_porcentaje: res.data.coeficientes.iva_porcentaje,
        modo_gestion: res.data.coeficientes.modo_gestion,
        pct_gestion: res.data.coeficientes.pct_gestion,
        cargas_sociales_activas: res.data.coeficientes.cargas_sociales_activas,
        cargas_sociales_factor: res.data.coeficientes.cargas_sociales_factor,
        total_cargas_globales: res.data.coeficientes.total_cargas_globales,
        dias_vigencia: res.data.dias_vigencia || 30,
      });
      setObservaciones(res.data.observaciones || '');
      setIntroduccion(res.data.introduccion || '');
      if (res.data.cliente_id) {
        api.get('/proyectos', { params: { cliente_id: res.data.cliente_id } })
          .then(r => setProyectos(Array.isArray(r.data) ? r.data : []))
          .catch(() => {});
      }
    } catch (e) { console.error(e); }
    if (!silent) setLoading(false);
  };

  const cargarAdicionales = async () => {
    try {
      const adics = await api.get(`/presupuestos/${id}/adicionales`);
      const adicData = adics.data || [];
      // Load full data for each adicional
      const full = await Promise.all(adicData.map(a => api.get(`/presupuestos/${a.id}`).then(r => ({ ...a, ...r.data })).catch(() => a)));
      setAdicionales(full);
      // Refresh modal if open
      if (modalAdicional && modalAdicional.id) {
        const updated = full.find(a => a.id === modalAdicional.id);
        if (updated) setModalAdicional(updated);
      }
    } catch(e) { console.error(e); }
  };

  // El GET de presupuesto trae los totales en `totales`; el listado de adicionales
  // los trae en la raíz. Leemos los dos para no depender de una sola forma.
  const totalAdicDe = (a) => a?.totales?.total_precio_con_iva ?? a?.total_precio_con_iva ?? 0;
  const cantItemsDe = (a) => a?.cant_items ?? (a?.rubros || []).reduce((n, r) => n + (r.lineas?.length || 0), 0);

  // Guarda el adicional recién traído del backend TANTO en el modal como en la
  // lista `adicionales`. Sin esto la lista quedaba con la foto vieja (vacía) y el
  // presupuesto se imprimía con los adicionales sin ítems y en $0.
  const aplicarAdicional = (full) => {
    if (!full || !full.id) return;
    setAdicionales(prev => prev.some(a => a.id === full.id)
      ? prev.map(a => (a.id === full.id ? { ...a, ...full } : a))
      : [...prev, full]);
    setModalAdicional(prev => (prev && prev.id === full.id ? { ...prev, ...full } : prev));
  };

  const crearAdicional = async () => {
    setCreandoAdic(true);
    try {
      const res = await api.post(`/presupuestos`, {
        nombre_obra: (data?.nombre_obra || '') + ' — Adicional ' + (adicionales.length + 1),
        ubicacion: data?.ubicacion || '',
        cliente_id: data?.cliente_id,
        es_adicional: true,
        presupuesto_base_id: parseInt(id),
      });
      const nuevoId = res.data?.id;
      await cargarAdicionales();
      if (nuevoId) {
        const fullRes = await api.get(`/presupuestos/${nuevoId}`);
        setModalAdicional({ ...fullRes.data, id: nuevoId });
      }
    } catch(e) {
      alert('Error: ' + (e.response?.data?.detail || e.message));
    }
    setCreandoAdic(false);
  };

  const abrirAdicional = async (adic) => {
    setBusquedaAdic('');
    setCatAdic(null);
    setShowLibreAdic(false);
    // Load full presupuesto data
    try {
      const fullRes = await api.get(`/presupuestos/${adic.id}`);
      adic = { ...adic, ...fullRes.data };
      aplicarAdicional(adic);
    } catch(e) { console.error(e); }
    setItemLibreAdic({ nombre_libre: '', unidad_libre: 'Gl', costo_directo_libre: '', cantidad: 1 });
    setModalAdicional(adic);
  };

  const agregarItemAlAdicional = async (item) => {
    if (!modalAdicional) return;
    const adicId = modalAdicional.id;
    try {
      await api.post(`/presupuestos/${adicId}/lineas`, { tipo: 'catalogo', item_obra_id: item.id, cantidad: 1 });
      await refreshModalAdicional(adicId);
    } catch(e) { console.error(e); }
  };

  const refreshModalAdicional = async (adicId) => {
    const targetId = adicId || modalAdicional?.id;
    if (!targetId) return;
    try {
      const res = await api.get(`/presupuestos/${targetId}`);
      aplicarAdicional({ ...res.data, id: targetId });
    } catch(e) { console.error(e); }
  };

  const agregarLibreAlAdicional = async () => {
    if (!modalAdicional || !itemLibreAdic.nombre_libre || !itemLibreAdic.costo_directo_libre) return;
    try {
      await api.post(`/presupuestos/${modalAdicional.id}/lineas`, {
        tipo: 'libre',
        nombre_libre: itemLibreAdic.nombre_libre,
        unidad_libre: itemLibreAdic.unidad_libre,
        cantidad: parseNum(itemLibreAdic.cantidad) || 1,
        costo_directo_libre: parseNum(itemLibreAdic.costo_directo_libre),
      });
      setItemLibreAdic({ nombre_libre: '', unidad_libre: 'Gl', costo_directo_libre: '', cantidad: 1 });
      setShowLibreAdic(false);
      await refreshModalAdicional();
    } catch(e) { console.error(e); }
  };

  const eliminarLineaAdicional = async (lineaId) => {
    if (!modalAdicional) return;
    try {
      await api.delete(`/presupuestos/${modalAdicional.id}/lineas/${lineaId}`);
      await refreshModalAdicional();
    } catch(e) { console.error(e); }
  };

  const handleCantidadAdicional = async (lineaId, cant) => {
    if (!modalAdicional || !cant || cant <= 0) return;
    const adicId = modalAdicional.id;
    await api.patch(`/presupuestos/${adicId}/lineas/${lineaId}`, { cantidad: parseNum(cant) });
    await refreshModalAdicional(adicId);
  };

  const cerrarAdicional = async () => {
    if (!modalAdicional) return;
    try {
      await api.post(`/presupuestos/${modalAdicional.id}/cerrar`);
      await refreshModalAdicional();
    } catch(e) { alert('Error: ' + (e.response?.data?.detail || e.message)); }
  };

  const reabrirAdicional = async () => {
    if (!modalAdicional) return;
    try {
      await api.post(`/presupuestos/${modalAdicional.id}/reabrir`);
      await refreshModalAdicional();
    } catch(e) { alert('Error: ' + (e.response?.data?.detail || e.message)); }
  };

  const eliminarAdicional = async (adicId) => {
    try {
      await api.delete(`/presupuestos/${adicId}`);
      if (modalAdicional?.id === adicId) setModalAdicional(null);
      await cargarAdicionales();
    } catch(e) { alert('Error: ' + (e.response?.data?.detail || e.message)); }
  };

  const guardarCoefs = async (esDeshacer = false) => {
    if (!coefs) return;
    setGuardando(true);
    // Los coeficientes que estaban guardados ANTES de este guardado: es lo que
    // hay que restaurar, no lo que quedó en pantalla.
    const antes = data?.coeficientes ? { ...data.coeficientes } : null;
    try {
      await actualizarPresupuesto(id, { ...coefs, dias_vigencia: coefs.dias_vigencia, observaciones: observaciones || null });
      await cargar(true);
      if (!esDeshacer && antes) {
        registrar({
          etiqueta: 'Coeficientes cambiados',
          deshacer: async () => {
            await actualizarPresupuesto(id, antes);
            setCoefs(antes);
            await cargar(true);
          },
        });
        avisar('Coeficientes guardados');
      }
    }
    catch (e) { console.error(e); }
    setGuardando(false);
  };

  // El cierre es el momento en que el presupuesto pasa a ser un trato: ahi se
  // decide como se va a gestionar y cobrar la obra, y esa decision manda sobre
  // todo lo que viene despues.
  const [modalCierre, setModalCierre] = useState(false);
  // Arancel del colegio, para los presupuestos de servicio.
  const [arancel, setArancel] = useState(null);
  const [valoresK, setValoresK] = useState([]);
  const [m2, setM2] = useState("");
  const [montoObra, setMontoObra] = useState("");
  const [agregandoTarea, setAgregandoTarea] = useState(null);
  // Alta y edición de tareas propias del arancel (ej: "Medición de obra"), y
  // ajuste del % o los K de cualquier tarea — el arancel del colegio es punto
  // de partida, no un techo ni un piso.
  const [modalNuevaTarea, setModalNuevaTarea] = useState(false);
  const [nuevaTareaForm, setNuevaTareaForm] = useState({ nombre: '', modo: 'pct_obra', valor: '' });
  const [editandoTareaId, setEditandoTareaId] = useState(null);
  const [editTareaValor, setEditTareaValor] = useState('');

  // Si cambiás un precio de material en otra pestaña (o en /cotizador/materiales)
  // y volvés a esta sin recargar, quedabas viendo los precios viejos: el
  // backend calcula todo en vivo, pero el `data` de acá no se pedía de nuevo
  // solo. Al volver a esta pestaña se trae una versión fresca — salvo que haya
  // un panel de edición abierto, para no pisarle algo a medio cargar.
  const hayModalAbierto = !!(
    modalLibre || lineaSeleccionada || computoLinea || lineaSeleccionadaAdic ||
    computoAdicLinea || modalNuevoRubro || modalAdicional || modalCierre ||
    modalNuevaTarea || editandoNombreId || editandoRubroNum || agregandoTarea || editandoTareaId ||
    obsOpen || introOpen
  );
  const hayModalAbiertoRef = useRef(hayModalAbierto);
  hayModalAbiertoRef.current = hayModalAbierto;
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !hayModalAbiertoRef.current) cargar(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    // Además del "volviste a la pestaña": en el celular, o con dos ventanas
    // abiertas a la vez sin cambiar el foco entre ellas, ese evento puede no
    // llegar nunca. Con un estudio esperando ver reflejado un cambio de
    // precio, no alcanza con "normalmente funciona" — se refresca solo cada
    // 45s pase lo que pase, sin depender de ningún evento del navegador.
    const intervalo = setInterval(() => {
      if (!hayModalAbiertoRef.current) cargar(true);
    }, 45000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      clearInterval(intervalo);
    };
  }, []);

  // El K y los m2 van juntos: de los dos sale el monto de obra, y del monto la
  // escala. Se guardan en el presupuesto para que quede escrito con que valor
  // se aranceló.
  const guardarValorK = async (campos) => {
    try {
      const r = await api.put(`/presupuestos/${id}/valor-k`, campos);
      await cargar(true);
      return r.data;
    } catch (e) {
      avisar(e?.response?.data?.detail || 'No se pudo guardar');
      return null;
    }
  };

  const guardarMontoObra = async (valor) => {
    try {
      const r = await api.put(`/presupuestos/${id}/monto-obra`, { monto_obra: parseFloat(valor) || 0 });
      setMontoObra(String(r.data.monto_obra || ""));
      return r.data;
    } catch (e) { return null; }
  };

  // La tarea entra con 1 m2 y la superficie se carga en la cantidad, como en
  // cualquier item del presupuesto. El precio del m2 se recalcula solo cuando
  // cambia, porque de los m2 depende en que tramo de la escala cae.
  const agregarTarea = async (t) => {
    setAgregandoTarea(t.id);
    try {
      await api.post(`/presupuestos/${id}/tareas`, { tarea_id: t.id, m2: 1 });
      await cargar(true);
    } catch (e) {
      avisar(e?.response?.data?.detail || 'No se pudo agregar');
    }
    setAgregandoTarea(null);
  };

  const handleCrearTarea = async () => {
    const nombre = nuevaTareaForm.nombre.trim();
    const valor = parseFloat(nuevaTareaForm.valor);
    if (!nombre || !valor) return;
    try {
      const payload = { nombre, modo: nuevaTareaForm.modo };
      if (nuevaTareaForm.modo === 'pct_obra') payload.pct_etapa = valor;
      else payload.coef_k = valor;
      await api.post('/honorarios/tareas', payload);
      setModalNuevaTarea(false);
      setNuevaTareaForm({ nombre: '', modo: 'pct_obra', valor: '' });
      const r = await api.get('/honorarios/config');
      if (r.data?.tareas) setArancel(r.data);
    } catch (e) { avisar(e?.response?.data?.detail || 'No se pudo crear la tarea'); }
  };

  const handleGuardarValorTarea = async (tarea) => {
    const valor = parseFloat(editTareaValor);
    setEditandoTareaId(null);
    if (isNaN(valor) || valor === (tarea.modo === 'pct_obra' ? tarea.pct_etapa : tarea.coef_k)) return;
    try {
      const campo = tarea.modo === 'pct_obra' ? 'pct_etapa' : 'coef_k';
      await api.put(`/honorarios/tareas/${tarea.id}`, { [campo]: valor });
      const r = await api.get('/honorarios/config');
      if (r.data?.tareas) setArancel(r.data);
    } catch (e) { avisar(e?.response?.data?.detail || 'No se pudo guardar'); }
  };

  const confirmarCierre = async (metodologia) => {
    setModalCierre(false);
    await cerrarPresupuesto(id, metodologia); cargar(true);
  };

  // Un proyecto se cobra por etapa, siempre: no hay avance físico que
  // certificar. Preguntarlo era ofrecer una opción que no existe.
  const handleCerrar = () => {
    if (esServicio) { confirmarCierre('desembolsos'); return; }
    setModalCierre(true);
  };

  const handleReabrir = async () => {
    if (!window.confirm('¿Reabrir el presupuesto?')) return;
    await reabrirPresupuesto(id); cargar(true);
  };

  // Aviso de "Actualizar precios": abrir un presupuesto cerrado nunca cambia
  // sus números solo — hace falta pedirlo acá, viendo antes cuánto varía.
  const [modalPrecios, setModalPrecios] = useState(null); // { fecha_cierre, variacion_pct, ... } | 'cargando'
  const [precioAccion, setPrecioAccion] = useState(''); // '' | 'aca' | 'copia'

  const abrirModalPrecios = async () => {
    setModalPrecios('cargando');
    try {
      const r = await getVariacionPrecios(id);
      setModalPrecios(r.data);
    } catch (e) {
      setModalPrecios(null);
      alert('No se pudo calcular la variación: ' + (e.response?.data?.detail || e.message));
    }
  };

  const handleActualizarAca = async () => {
    setPrecioAccion('aca');
    try {
      await actualizarPrecios(id);
      setModalPrecios(null);
      await cargar(true);
    } catch (e) {
      alert('No se pudo actualizar: ' + (e.response?.data?.detail || e.message));
    }
    setPrecioAccion('');
  };

  const handleActualizarComoCopia = async () => {
    setPrecioAccion('copia');
    try {
      const r = await duplicarPresupuesto(id, `${data.nombre_obra} (precios actualizados)`);
      setModalPrecios(null);
      navigate(`/cotizador/presupuesto/${r.data.id}`);
    } catch (e) {
      alert('No se pudo copiar: ' + (e.response?.data?.detail || e.message));
    }
    setPrecioAccion('');
  };

  const handleAgregarItem = async (item, rubroDestino) => {
    if (data?.estado !== 'abierto') return;
    const rubros = data?.rubros || [];
    // Si hay rubros y no se especificó destino, mostrar selector
    if (rubros.length > 0 && rubroDestino === undefined) {
      setItemPendiente(item);
      return;
    }
    try {
      const payload = { tipo: 'catalogo', item_obra_id: item.id, cantidad: 1 };
      if (rubroDestino) {
        payload.categoria_numero = rubroDestino.numero;
        payload.categoria_nombre = rubroDestino.nombre;
      }
      await agregarLinea(id, payload);
      cargar(true);
      // En el celular el panel de buscar/agregar es un drawer que tapa la
      // tabla — una vez agregado el ítem hay que cerrarlo para poder ver
      // la cantidad y el botón de cómputo de la fila nueva. En desktop el
      // panel es una columna fija (siempre visible via display:flex, el
      // open/cerrado de acá solo controla el drawer mobile), así que esto
      // no le cambia nada ahí.
      setSidebarOpen(false);
    } catch (e) { console.error(e); }
    setItemPendiente(null);
  };

  const handleCrearRubro = async () => {
    if (!nuevoRubroNombre.trim()) return;
    try {
      await api.post(`/presupuestos/${id}/rubros`, { nombre: nuevoRubroNombre.trim() });
      setNuevoRubroNombre('');
      setModalNuevoRubro(false);
      await cargar(true);
    } catch(e) { alert('Error: ' + e.message); }
  };

  const handleAgregarLibre = async () => {
    if (!itemLibre.nombre_libre) return;
    if (modoLibre === 'global' && !itemLibre.costo_directo_libre) return;
    if (itemLibre._editId) {
      await api.patch(`/presupuestos/${id}/lineas/${itemLibre._editId}`, {
        nombre_libre: itemLibre.nombre_libre,
        unidad_libre: itemLibre.unidad_libre,
        cantidad: parseNum(itemLibre.cantidad),
        costo_directo_libre: modoLibre === 'global' ? parseNum(itemLibre.costo_directo_libre) : 0,
        es_material: modoLibre === 'global' ? !!itemLibre.es_material : false,
      });
      const editId = itemLibre._editId;
      const editNombre = itemLibre.nombre_libre;
      setModalLibre(false);
      setItemLibre({ nombre_libre: '', unidad_libre: 'Gl', costo_directo_libre: '', cantidad: 1, es_material: false });
      await cargar(true);
      // Si eligió desglosar en modo edición, abrir panel
      if (modoLibre === 'desglosado') {
        setLineaSeleccionada({ id: editId, tipo: 'libre', nombre_libre: editNombre });
      }
    } else {
      // Determinar rubro destino
      let catNum = null, catNom = null, nombreACrear = null;
      if (rubroLibreSelec === '__nuevo__') {
        if (!rubroLibreNuevoNombre.trim()) return;
        nombreACrear = rubroLibreNuevoNombre.trim();
      } else if (rubroLibreSelec.startsWith('sistema:')) {
        // Rubro del catálogo que esta obra todavía no usó: tampoco existe en
        // data.rubros (ese solo trae los que ya tienen alguna línea), así que
        // se crea igual que uno con nombre libre, pero con el nombre de la
        // categoría del sistema en vez de uno tipeado a mano.
        const cat = categorias.find(c => String(c.id) === rubroLibreSelec.slice('sistema:'.length));
        if (!cat) return;
        nombreACrear = cat.nombre;
      }
      if (nombreACrear) {
        // El rubro no existe todavía en data.rubros — hay que crearlo primero,
        // igual que hace el botón "Crear rubro", y recién ahí asignarle el
        // ítem. Antes la opción "+ Nuevo rubro" mandaba categoria_numero/
        // nombre en null, que es exactamente lo mismo que "Sin rubro
        // específico": existía en el código pero nunca creaba nada.
        const rNuevo = await api.post(`/presupuestos/${id}/rubros`, { nombre: nombreACrear });
        catNum = rNuevo.data.categoria_numero; catNom = rNuevo.data.categoria_nombre;
      } else if (rubroLibreSelec) {
        // Mismo cuidado que en el selector de ítems de catálogo: r.numero es
        // la posición en la lista, no el categoria_numero real de sus líneas.
        const r = (data?.rubros || []).find(r => String(r.numero) === String(rubroLibreSelec));
        if (r) { catNum = r.lineas?.[0]?.categoria_numero ?? r.numero; catNom = r.nombre; }
      }
      const res = await agregarLinea(id, {
        tipo: 'libre',
        nombre_libre: itemLibre.nombre_libre,
        unidad_libre: itemLibre.unidad_libre,
        cantidad: parseNum(itemLibre.cantidad) || 1,
        costo_directo_libre: modoLibre === 'global' ? parseNum(itemLibre.costo_directo_libre) : 0,
        es_material: modoLibre === 'global' ? !!itemLibre.es_material : false,
        ...(catNum !== null ? { categoria_numero: catNum, categoria_nombre: catNom } : {}),
      });
      setModalLibre(false);
      setItemLibre({ nombre_libre: '', unidad_libre: 'Gl', costo_directo_libre: '', cantidad: 1, es_material: false });
      setRubroLibreSelec(''); setRubroLibreNuevoNombre('');
      await cargar(true);
      // Si eligió desglosar, abrir PanelAnalisis automáticamente
      if (modoLibre === 'desglosado' && res?.id) {
        setLineaSeleccionada({ id: res.id, tipo: 'libre', nombre_libre: itemLibre.nombre_libre });
      }
    }
  };

  const imprimirComputoGeneral = () => {
    const rubros = data?.rubros || [];
    const items = [];
    rubros.forEach(rubro => {
      (rubro.lineas || []).forEach(linea => {
        try {
          // localStorage primero (es lo más fresco tras editar en este navegador),
          // sino lo guardado en el servidor. Mismo criterio que PanelComputo.
          let raw = null;
          try { raw = localStorage.getItem('computo_' + id + '_' + linea.id); } catch {}
          if (!raw) raw = linea.computo_detalle;
          if (!raw) return;
          const parsed = JSON.parse(raw);
          // Formato nuevo {tipo, filas} o array suelto (el viejo, sin tipo).
          const filas = Array.isArray(parsed) ? parsed : (parsed && parsed.filas);
          const tipoGuardado = Array.isArray(parsed) ? null : (parsed && parsed.tipo) || null;
          if (filas && filas.length > 0) items.push({ linea, rubro, filas, tipoGuardado });
        } catch {}
      });
    });

    if (items.length === 0) {
      alert('No hay cómputos cargados en ningún ítem de este presupuesto.');
      return;
    }
    const unidLabel = (l) => l.unidad_item || l.unidad_libre || 'u';

    // parseNum, no parseFloat: los valores se cargan con coma decimal
    // ("2,5") y parseFloat los cortaba en 2.
    const calcFila = (tipo, f) => {
      const n = (v) => parseNum(v);
      if (tipo === 'm2')   return n(f.alto) * n(f.ancho) * n(f.cant);
      if (tipo === 'm3')   return n(f.alto) * n(f.ancho) * n(f.largo) * n(f.cant);
      if (tipo === 'ml')   return n(f.long) * n(f.cant);
      if (tipo === 'm2pm') return n(f.perim) * n(f.alto) * n(f.cant);
      return n(f.cant);
    };

    const detectTipo = (u) => {
      if (!u) return 'u';
      const s = u.toLowerCase().trim();
      if (s === 'm2' || s === 'm²') return 'm2';
      if (s === 'm3' || s === 'm³') return 'm3';
      if (s === 'ml' || s === 'm') return 'ml';
      if (s === 'm2/m' || s === 'm²/m') return 'm2pm';
      return 'u';
    };

    const renderItem = ({ linea, rubro, filas, tipoGuardado }) => {
      // Manda el tipo con el que se cargó el cómputo. Deducirlo de la unidad
      // daba parciales en cero cuando el usuario había elegido otro tipo
      // (p. ej. computar en m² un ítem cuya unidad es "Gl").
      const tipo = tipoGuardado || detectTipo(unidLabel(linea));
      const total = filas.reduce((acc, f) => {
        const val = calcFila(tipo, f);
        return f.signo === '-' ? acc - val : acc + val;
      }, 0);
      const nombre = linea.nombre_override || linea.nombre_item || linea.nombre_libre || '—';
      const rows = filas.map((f, i) => {
        const val = calcFila(tipo, f);
        let formula = '';
        if (tipo === 'm2')   formula = (f.alto||0) + ' × ' + (f.ancho||0) + ' × ' + (f.cant||1);
        if (tipo === 'm3')   formula = (f.alto||0) + ' × ' + (f.ancho||0) + ' × ' + (f.largo||0) + ' × ' + (f.cant||1);
        if (tipo === 'ml')   formula = (f.long||0) + ' × ' + (f.cant||1);
        if (tipo === 'm2pm') formula = (f.perim||0) + ' × ' + (f.alto||0) + ' × ' + (f.cant||1);
        if (tipo === 'u')    formula = String(f.cant||1);
        const color = f.signo === '-' ? '#c0392b' : '#27ae60';
        const signo = f.signo === '-' ? '−' : '+';
        return '<tr><td>' + (i+1) + '</td><td>' + (f.desc||'—') + '</td>'
          + '<td style="text-align:center;color:' + color + '">' + signo + '</td>'
          + '<td style="font-family:monospace;text-align:right">' + formula + '</td>'
          + '<td style="font-family:monospace;text-align:right">' + val.toFixed(3) + '</td></tr>';
      }).join('');
      // Si el cómputo no se aplicó al ítem, el total y la cantidad del
      // presupuesto no coinciden. Se avisa en vez de dejarlo pasar callado.
      const cantPres = parseNum(linea.cantidad);
      const difiere = Math.abs(cantPres - total) > 0.005;
      const pie = difiere
        ? '<div class="aviso">Cantidad cargada en el presupuesto: <b>' + cantPres.toFixed(3)
          + ' ' + unidLabel(linea) + '</b> — no coincide con el cómputo (falta aplicarlo).</div>'
        : '';
      return '<div class="item-block"><div class="item-header">'
        + '<span class="rubro-tag">' + rubro.numero + ' — ' + rubro.nombre + '</span>'
        + '<span class="item-name">' + nombre + '</span></div>'
        + '<table><thead><tr><th>#</th><th>Descripción</th><th style="text-align:center">±</th>'
        + '<th style="text-align:right">Fórmula</th><th style="text-align:right">Parcial (' + unidLabel(linea) + ')</th></tr></thead>'
        + '<tbody>' + rows
        + '<tr class="total-row"><td colspan="4" style="text-align:right;font-weight:700">TOTAL</td>'
        + '<td style="font-family:monospace;font-weight:700;text-align:right">' + total.toFixed(3) + ' ' + unidLabel(linea) + '</td></tr>'
        + '</tbody></table>' + pie + '</div>';
    };

    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Cómputo general</title>'
      + '<style>'
      + 'body{font-family:Arial,sans-serif;font-size:10pt;padding:24px;color:#111}'
      + 'h1{font-size:15pt;margin:0 0 4px}'
      + '.sub{font-size:10pt;color:#666;margin-bottom:20px}'
      + '.item-block{margin-bottom:20px;page-break-inside:avoid}'
      + '.item-header{margin-bottom:4px}'
      + '.rubro-tag{font-size:8pt;color:#888;text-transform:uppercase;letter-spacing:.05em;display:block}'
      + '.item-name{font-size:12pt;font-weight:700}'
      + 'table{width:100%;border-collapse:collapse;font-size:10pt}'
      + 'th{background:#f0f0f0;padding:5px 8px;text-align:left;border:1px solid #ddd;font-size:9pt}'
      + 'td{padding:4px 8px;border:1px solid #eee}'
      + '.total-row td{background:#f8f8f8;border-top:2px solid #ccc}'
      + '.aviso{font-size:9pt;color:#92400e;margin-top:4px}'
      + '@media print{body{padding:0}}'
      + '</style></head><body>'
      + '<h1>Cómputo de cantidades</h1>'
      + '<div class="sub">' + (data?.nombre_obra || '') + (data?.ubicacion ? ' · ' + data.ubicacion : '') + ' · ' + new Date().toLocaleDateString('es-AR') + '</div>'
      + items.map(renderItem).join('')
      + '</body></html>';

    imprimirHTML(html, { titulo: 'Cómputo de cantidades', esperar: 500 });
  };

    const handleCantidad = async (linea_id, cant, esDeshacer = false) => {
    if (!cant || cant <= 0) return;
    const prev = buscarLinea(linea_id);
    const antes = prev ? parseNum(prev.cantidad) : null;
    const nueva = parseNum(cant);
    await actualizarLinea(id, linea_id, { cantidad: nueva });
    if (!esDeshacer && antes != null && Math.abs(antes - nueva) > 1e-9) {
      registrar({
        etiqueta: `Cantidad ${antes} → ${nueva}`,
        // Si alguien más la tocó mientras tanto, no se pisa.
        verificar: async () => {
          const d = (await getPresupuesto(id)).data;
          const l = ((d?.rubros) || []).flatMap(r => r.lineas || []).find(x => x.id === linea_id);
          return !!l && Math.abs(parseNum(l.cantidad) - nueva) < 1e-9;
        },
        deshacer: async () => { await handleCantidad(linea_id, antes, true); },
      });
      avisar(`Cantidad cambiada a ${nueva}`);
    }
    cargar(true);
  };

  // Todas las líneas del presupuesto, sin importar el rubro.
  const buscarLinea = (lid) => (data?.rubros || []).flatMap(r => r.lineas || []).find(l => l.id === lid);

  const handleEliminar = async (linea_id) => {
    if (lineaSeleccionada?.id === linea_id) setLineaSeleccionada(null);
    // Se guarda la línea entera antes de borrarla. Al recrearla el id cambia,
    // así que el cómputo guardado en el servidor no viaja; se recupera del
    // localStorage, que es donde el panel lo escribe primero.
    const prev = buscarLinea(linea_id);
    let computo = null;
    try { computo = localStorage.getItem(`computo_${id}_${linea_id}`); } catch {}
    try {
      await eliminarLinea(id, linea_id);
    } catch (e) {
      // Ítem ya certificado: el backend avisa en vez de tirar un error crudo.
      // Se le ofrece al usuario forzarlo (saca el ítem del certificado y
      // recalcula su total) en vez de dejarlo sin poder borrar nada.
      const detalle = e.response?.data?.detail || '';
      if (e.response?.status === 400 && /certificado/i.test(detalle)) {
        if (!window.confirm(detalle + '\n\n¿Eliminarlo de todas formas?')) return;
        await eliminarLinea(id, linea_id, true);
      } else {
        alert('No se pudo eliminar: ' + (detalle || e.message));
        return;
      }
    }
    if (prev) {
      registrar({
        etiqueta: `Ítem «${prev.nombre_override || prev.nombre_item || prev.nombre_libre}» eliminado`,
        deshacer: async () => {
          const r = await agregarLinea(id, {
            tipo: prev.tipo,
            item_obra_id: prev.item_global_id || null,
            nombre_libre: prev.nombre_libre || null,
            unidad_libre: prev.unidad_libre || null,
            costo_directo_libre: prev.costo_directo_libre || 0,
            cantidad: prev.cantidad,
            nombre_override: prev.nombre_override || null,
            categoria_numero: prev.categoria_numero,
            categoria_nombre: prev.categoria_nombre,
          });
          const nuevoId = r?.data?.id;
          if (nuevoId && computo) {
            try { localStorage.setItem(`computo_${id}_${nuevoId}`, computo); } catch {}
            try { await actualizarLinea(id, nuevoId, { computo_detalle: computo }); } catch {}
          }
          await cargar(true);
        },
      });
      avisar('Ítem eliminado');
    }
    cargar(true);
  };

  // Un nombre con < o & rompe el HTML de la impresión si va crudo.
  const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const handleImprimir = (modo) => {
    if (!data) return;
    const { totales, coeficientes, rubros } = data;
    const hoy = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' });
    const cerrado = data.estado === 'cerrado';
    const esComercial = modo === 'comercial';
    const fmt = (n) => { if (!n && n !== 0) return '—'; if (n === 0) return '$ 0'; return '$ ' + Math.round(n).toLocaleString('es-AR'); };
    const fmtPct = (n) => n != null ? n.toFixed(1) + '%' : '—';
    const totalAdicImpresion = adicionales.reduce((s, a) => s + totalAdicDe(a), 0);

    const rubrosHTML = (rubros || []).map(rubro => {
      const filas = (rubro.lineas || []).map(linea => {
        const precioUnit = linea.cantidad > 0 ? linea.precio_venta_con_iva / linea.cantidad : linea.precio_venta_con_iva;
        return `<tr>
          ${!esComercial ? `<td class="cod">${linea.tipo === 'libre' ? '—' : (linea.item_obra_id || linea.item_global_id || '')}</td>` : ''}
          <td>${linea.nombre_override || linea.nombre_item || linea.nombre_libre || ''}${linea.tipo === 'libre' && !esComercial ? ' <span class="sub">(subcontrato)</span>' : ''}</td>
          <td class="c">${linea.unidad_item || linea.unidad_libre || ''}</td>
          <td class="r">${linea.cantidad}</td>
          ${!esComercial ? `
          <td class="r">${linea.costo_mat ? fmt(linea.costo_mat) : '—'}</td>
          <td class="r">${linea.costo_mo ? fmt(linea.costo_mo) : '—'}</td>
          <td class="r">${linea.costo_maq ? fmt(linea.costo_maq) : '—'}</td>
          <td class="r ejec">${fmt(linea.total_ejecucion)}</td>` : ''}
          <td class="r precio">${fmt(precioUnit)}</td>
          <td class="r precio bold">${fmt(linea.precio_venta_con_iva)}</td>
          ${!esComercial ? `<td class="r muted">${totales?.total_precio_con_iva > 0 ? fmtPct(linea.precio_venta_con_iva / totales.total_precio_con_iva * 100) : '—'}</td>` : ''}
        </tr>`;
      }).join('');
      const subtotalCols = esComercial
        ? `<td colspan="3" class="muted" style="font-size:8px">Subtotal ${rubro.numero} — ${rubro.nombre}</td><td></td><td class="r precio">${fmt(rubro.subtotal_precio)}</td>`
        : `<td colspan="8" class="muted" style="font-size:8px">Subtotal ${rubro.numero} — ${rubro.nombre}</td><td class="r ejec">${fmt(rubro.subtotal_ejecucion)}</td><td></td><td class="r precio">${fmt(rubro.subtotal_precio)}</td><td></td>`;
      return `
        <tr class="rubro"><td colspan="${esComercial ? 6 : 11}">${rubro.numero} — ${rubro.nombre}</td></tr>
        ${filas}
        <tr class="subtotal">${subtotalCols}</tr>`;
    }).join('');

    const thInterno = !esComercial ? `<th>Mat×Cant</th><th>MO×Cant</th><th>Maq×Cant</th><th class="r">Total Ejec</th>` : '';
    const thPct = !esComercial ? `<th class="r">%</th>` : '';
    const thCod = !esComercial ? `<th>Cód.</th>` : '';
    const totalEjec = !esComercial ? `<div class="blk"><div class="lbl">Costo ejecución</div><div class="val ejec">${fmt(totales?.total_ejecucion)}</div></div><div class="blk"><div class="lbl">Margen</div><div class="val margen">${fmtPct(totales?.margen_pct)}</div></div>` : '';
    const coefs = !esComercial ? `<div class="coefs"><b>Coeficientes:</b> K Mat: ${coeficientes?.k_materiales} · K MO: ${coeficientes?.k_mano_obra} · K Maq: ${coeficientes?.k_maquinaria} · GG: ${coeficientes?.gg_porcentaje}% · Ben: ${coeficientes?.ben_porcentaje}% · IVA: ${coeficientes?.iva_porcentaje}%</div>` : '';
    const firma = esComercial ? `<div class="firma"><div class="firma-linea">Firma y sello</div></div>` : '';

    const _pS=(()=>{try{const s=JSON.parse(localStorage.getItem('obras_session')||'{}');if(s?.tenant?.nombre)return s.tenant;const t=JSON.parse(localStorage.getItem('obras_tenant')||'null');if(t)return t;return{};}catch{return{};}})();
    const _pN=_pS?.nombre||'FAIM OBRAS';
    const _pL=_pS?.logo_url;
    const _pE=_pL?'<img src="'+_pL+'" style="height:36px;object-fit:contain;display:block" />':_pN;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esComercial ? 'Presupuesto' : 'Presupuesto Interno'} — ${data.nombre_obra}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{background:white;color:#111;font-family:Arial,sans-serif;font-size:10pt;padding:20px 28px}
.top{display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:16px}
.empresa{font-size:18pt;font-weight:900}
.titulo{font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#444;margin-top:2px}
.datos{font-size:8.5pt;color:#555;margin-top:6px}
.meta{font-size:8.5pt;color:#555;text-align:right}
table{width:100%;border-collapse:collapse;margin-bottom:16px}
th{background:#1a1a1a;color:#fff;padding:5px 8px;font-size:7.5pt;text-transform:uppercase;letter-spacing:.8px;text-align:left}
th.r{text-align:right}
td{padding:4px 8px;font-size:9pt;border-bottom:1px solid #eee;vertical-align:middle}
tr.rubro td{background:#f0f0f0;font-size:8pt;font-weight:700;text-transform:uppercase;letter-spacing:.8px;color:#333;border-top:1px solid #ccc;border-bottom:1px solid #ccc}
tr.subtotal td{background:#f5f0ff;font-size:8.5pt;font-weight:700;border-top:1px solid #ccc;border-bottom:2px solid #ccc}
tr:nth-child(even):not(.rubro):not(.subtotal) td{background:#fafafa}
.r{text-align:right;font-family:'Courier New',monospace}
.c{text-align:center;color:#666}
.cod{color:#888;font-size:8pt;font-family:'Courier New',monospace}
.muted{color:#888}
.sub{font-size:7pt;color:#888}
.ejec{color:#5b21b6;font-weight:700}
.precio{color:#065f46;font-weight:700}
.bold{font-weight:700}
.margen{color:#92400e;font-weight:700}
.totales{border:2px solid #111;margin-bottom:16px;page-break-inside:avoid}
.totales-h{background:#1a1a1a;color:#fff;padding:5px 10px;font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:1px}
.totales-b{display:flex}
.blk{flex:1;padding:10px 12px;border-right:1px solid #e0e0e0;text-align:center}
.blk:last-child{border-right:none}
.lbl{font-size:7pt;text-transform:uppercase;letter-spacing:.8px;color:#666;margin-bottom:3px}
.val{font-size:13pt;font-weight:900;font-family:'Courier New',monospace}
.coefs{margin-top:10px;font-size:8pt;color:#555;page-break-inside:avoid}
.firma{display:flex;justify-content:flex-end;margin-top:50px}
.firma-linea{width:220px;text-align:center;border-top:1px solid #333;padding-top:8px;font-size:9pt;color:#444}
footer{margin-top:16px;border-top:1px solid #ccc;padding-top:6px;display:flex;justify-content:space-between;font-size:8pt;color:#888}
@page{margin:1.2cm;background:white}
@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>
<div class="top">
  <div>
    <div class="empresa">${_pE}</div>
    <div class="titulo">${esComercial ? 'Presupuesto' : 'Presupuesto de ejecución (uso interno)'}</div>
    <div class="datos"><strong>Obra:</strong> ${data.nombre_obra}${data.ubicacion ? ' &nbsp;·&nbsp; <strong>Ubicación:</strong> ' + data.ubicacion : ''}</div>
    ${esComercial ? `<div class="datos" style="margin-top:4px"><strong>Vigencia:</strong> ${data.dias_vigencia || coefs?.dias_vigencia || 30} días desde la fecha</div>` : ''}
  </div>
  <div class="meta">
    <div>${localidadYFecha(hoy)}</div>
    ${cerrado && data.fecha_cierre ? `<div style="font-size:8pt;color:#888;margin-top:3px">Cerrado: ${new Date(data.fecha_cierre).toLocaleDateString('es-AR')}</div>` : ''}
  </div>
</div>
${introduccion ? '<div style="margin-bottom:18px;white-space:pre-wrap;font-size:10pt;line-height:1.5">' + introduccion + '</div>' : ''}
<table>
  <thead><tr>${thCod}<th>Ítem</th><th class="c">Unid.</th><th class="r">Cant.</th>${thInterno}<th class="r">P. Unitario</th><th class="r">Total</th>${thPct}</tr></thead>
  <tbody>${rubrosHTML}</tbody>
</table>
<div class="totales">
  <div class="totales-h">${esComercial ? 'Total del presupuesto' : 'Resumen económico'}</div>
  <div class="totales-b">
    ${totalEjec}
    <div class="blk"><div class="lbl">Subtotal s/IVA</div><div class="val precio">${fmt(totales?.total_precio_sin_iva)}</div></div>
    <div class="blk"><div class="lbl">IVA (${coeficientes?.iva_porcentaje}%)</div><div class="val muted">${fmt(totales?.total_iva)}</div></div>
    <div class="blk"><div class="lbl">TOTAL</div><div class="val precio" style="font-size:16pt">${fmt(totales?.total_precio_con_iva)}</div></div>
  </div>
</div>
${coefs}
${observaciones ? '<div style="margin-top:20px;padding:12px 16px;border:1px solid #e0e0e8;border-radius:6px;page-break-inside:avoid"><div style="font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#666;margin-bottom:6px">Observaciones</div><div style="font-size:10pt;color:#1a1a2e;white-space:pre-wrap">' + observaciones + '</div></div>' : ''}
${adicionales.length > 0 ? adicionales.map(adic => {
      const adicRubros = (adic.rubros || []);
      const adicTotal = totalAdicDe(adic);
      const adicFilas = adicRubros.map(rubro => {
        const filas = (rubro.lineas || []).map(linea => {
          const precioUnit = linea.cantidad > 0 ? linea.precio_venta_con_iva / linea.cantidad : linea.precio_venta_con_iva;
          return `<tr>
            ${!esComercial ? `<td class="cod">${linea.tipo === 'libre' ? '—' : (linea.item_obra_id || linea.item_global_id || '')}</td>` : ''}
            <td>${linea.nombre_override || linea.nombre_item || linea.nombre_libre || ''}</td>
            <td class="c">${linea.unidad_item || linea.unidad_libre || ''}</td>
            <td class="r">${linea.cantidad}</td>
            ${!esComercial ? `<td class="r">${linea.costo_mat ? fmt(linea.costo_mat) : '—'}</td><td class="r">${linea.costo_mo ? fmt(linea.costo_mo) : '—'}</td><td class="r">${linea.costo_maq ? fmt(linea.costo_maq) : '—'}</td><td class="r ejec">${fmt(linea.total_ejecucion)}</td>` : ''}
            <td class="r precio">${fmt(precioUnit)}</td>
            <td class="r precio bold">${fmt(linea.precio_venta_con_iva)}</td>
            ${!esComercial ? '<td></td>' : ''}
          </tr>`;
        }).join('');
        return `<tr class="rubro"><td colspan="${esComercial ? 6 : 11}">${rubro.numero} — ${rubro.nombre}</td></tr>${filas}`;
      }).join('');
      const colspan = esComercial ? 6 : 11;
      const cuerpo = adicFilas
        ? `<tbody>${adicFilas}</tbody>`
        : `<tbody><tr><td colspan="${colspan}" class="muted" style="text-align:center;padding:10px">Sin ítems cargados</td></tr></tbody>`;
      return `<div style="margin-top:24px;page-break-before:auto">
        <div style="font-size:11pt;font-weight:900;border-bottom:2px solid #333;padding-bottom:6px;margin-bottom:10px">${adic.nombre_obra}</div>
        <table><thead><tr>${!esComercial ? '<th>Cód.</th>' : ''}<th>Ítem</th><th class="c">Unid.</th><th class="r">Cant.</th>${!esComercial ? '<th>Mat×Cant</th><th>MO×Cant</th><th>Maq×Cant</th><th class="r">Total Ejec</th>' : ''}<th class="r">P. Unitario</th><th class="r">Total</th>${!esComercial ? '<th class="r">%</th>' : ''}</tr></thead>
        ${cuerpo}</table>
        <div class="totales"><div class="totales-h">Total Adicional</div>
        <div class="totales-b"><div class="blk"><div class="lbl">TOTAL ADICIONAL</div><div class="val precio" style="font-size:14pt">${fmt(adicTotal)}</div></div></div></div>
      </div>`;
    }).join('') + `<div class="totales" style="margin-top:20px">
  <div class="totales-h">Total general de obra (presupuesto + adicionales)</div>
  <div class="totales-b">
    <div class="blk"><div class="lbl">Presupuesto base</div><div class="val precio">${fmt(totales?.total_precio_con_iva)}</div></div>
    <div class="blk"><div class="lbl">Adicionales (${adicionales.length})</div><div class="val precio">${fmt(totalAdicImpresion)}</div></div>
    <div class="blk"><div class="lbl">TOTAL GENERAL</div><div class="val precio" style="font-size:16pt">${fmt((totales?.total_precio_con_iva || 0) + totalAdicImpresion)}</div></div>
  </div>
</div>` : ''}
${((servicio?.etapas || []).length || (servicio?.no_incluye || []).length) ? `
<div style="margin-top:22px">
  ${(servicio.total > 0) ? `<h3 style="font-size:11pt;margin:0 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px">Qué incluye este servicio</h3>` : ''}
  ${(servicio.etapas || []).filter(e => e.entregables.some(x => x.incluido !== false)).map(e => `
    <div style="margin-bottom:10px">
      <div style="font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:#444">${esc(e.nombre)}</div>
      <ul style="margin:3px 0 0 16px;padding:0;font-size:9pt;line-height:1.5">
        ${e.entregables.filter(x => x.incluido !== false).map(x => `<li>${esc(x.nombre)}</li>`).join('')}
      </ul>
    </div>`).join('')}
  ${(servicio.sueltos || []).filter(x => x.incluido !== false).length ? `<ul style="margin:3px 0 0 16px;padding:0;font-size:9pt;line-height:1.5">${servicio.sueltos.filter(x => x.incluido !== false).map(x => `<li>${esc(x.nombre)}</li>`).join('')}</ul>` : ''}
</div>
${(servicio.no_incluye || []).length ? `
<div style="margin-top:14px;padding:8px 12px;background:#f7f7f7;border-left:3px solid #bbb">
  <div style="font-size:9pt;font-weight:700;margin-bottom:4px">No incluye</div>
  <ul style="margin:0 0 0 16px;padding:0;font-size:8.5pt;line-height:1.5;color:#555">
    ${servicio.no_incluye.map(x => `<li>${esc(x)}</li>`).join('')}
  </ul>
</div>` : ''}
${(servicio.etapas || []).some(e => e.peso_pct > 0) ? `
<div style="margin-top:16px">
  <div style="font-size:10pt;font-weight:700;margin-bottom:6px;border-bottom:1px solid #ccc;padding-bottom:4px">Forma de pago</div>
  <table style="width:100%;border-collapse:collapse;font-size:9pt">
    ${servicio.etapas.filter(e => e.peso_pct > 0).map(e => `<tr>
      <td style="padding:3px 0">${esc(e.nombre)}</td>
      <td style="padding:3px 0;text-align:right;width:60px">${e.peso_pct}%</td>
      <td style="padding:3px 0;text-align:right;font-family:monospace;width:120px">${fmt(e.monto)}</td>
    </tr>`).join('')}
  </table>
</div>` : ''}` : ''}
${firma}
<footer><span>${_pN} — ${hoy}</span><span>${data.nombre_obra}${data.ubicacion ? ' · ' + data.ubicacion : ''}</span></footer>
</body></html>`;

    imprimirHTML(html, { titulo: data.nombre_obra || 'Presupuesto', esperar: 600 });
  };

  // Para estudios que ya tienen su propia plantilla de Word con logo y
  // membrete: copian esta tabla y la pegan ahí en vez de usar la impresión
  // de FAIM. Va como tabla HTML real (no texto con tabs) para que Word la
  // pegue como tabla, con fallback a texto si el navegador no soporta
  // ClipboardItem.
  const handleCopiarTabla = async () => {
    if (!data) return;
    const { totales, rubros } = data;
    const fmt = (n) => { if (!n && n !== 0) return '—'; if (n === 0) return '$ 0'; return '$ ' + Math.round(n).toLocaleString('es-AR'); };
    const filasHTML = (rubros || []).map(rubro => {
      const filas = (rubro.lineas || []).map(linea => {
        const precioUnit = linea.cantidad > 0 ? linea.precio_venta_con_iva / linea.cantidad : linea.precio_venta_con_iva;
        return `<tr>
          <td>${esc(linea.nombre_override || linea.nombre_item || linea.nombre_libre || '')}</td>
          <td align="center">${esc(linea.unidad_item || linea.unidad_libre || '')}</td>
          <td align="right">${linea.cantidad}</td>
          <td align="right">${fmt(precioUnit)}</td>
          <td align="right"><b>${fmt(linea.precio_venta_con_iva)}</b></td>
        </tr>`;
      }).join('');
      return `<tr><td colspan="5" style="font-weight:bold;background:#f1f1f1">${esc(rubro.numero + ' — ' + rubro.nombre)}</td></tr>${filas}`;
    }).join('');
    const html = `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt">
      <thead><tr style="background:#1a1a1a;color:#fff"><th>Ítem</th><th>Unid.</th><th>Cant.</th><th>P. Unitario</th><th>Total</th></tr></thead>
      <tbody>${filasHTML}
        <tr><td colspan="4" align="right" style="font-weight:bold">TOTAL</td><td align="right" style="font-weight:bold">${fmt(totales?.total_precio_con_iva)}</td></tr>
      </tbody>
    </table>`;
    const texto = (rubros || []).map(rubro => {
      const filas = (rubro.lineas || []).map(l => `${l.nombre_override || l.nombre_item || l.nombre_libre || ''}\t${l.unidad_item || l.unidad_libre || ''}\t${l.cantidad}\t${fmt(l.precio_venta_con_iva)}`).join('\n');
      return `${rubro.numero} — ${rubro.nombre}\n${filas}`;
    }).join('\n\n') + `\n\nTOTAL\t\t\t${fmt(totales?.total_precio_con_iva)}`;
    try {
      if (window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([texto], { type: 'text/plain' }),
        })]);
      } else {
        await navigator.clipboard.writeText(texto);
      }
      alert('Tabla copiada. Pegala con Ctrl+V en tu plantilla de Word.');
    } catch (e) {
      alert('No se pudo copiar: ' + e.message);
    }
  };
  const toggleLinea = (linea) => { setLineaSeleccionada(lineaSeleccionada?.id === linea.id ? null : linea); };

  const handleRenombrarLinea = async (lineaId, nuevoNombre) => {
    if (!nuevoNombre || !nuevoNombre.trim()) { setEditandoNombreId(null); return; }
    try {
      await actualizarLinea(id, lineaId, { nombre_override: nuevoNombre.trim() });
      setEditandoNombreId(null);
      setNombreEditVal('');
      await cargar(true);
    } catch(e) {
      alert('Error al guardar: ' + (e.response?.data?.detail || e.message));
    }
  };

  const handleMarcarColor = async (lineaId, color) => {
    setMarcaPickerId(null);
    try {
      await actualizarLinea(id, lineaId, { marca_color: color });
      await cargar(true);
    } catch(e) {
      alert('Error al guardar: ' + (e.response?.data?.detail || e.message));
    }
  };

  const handleRenombrarRubro = async (rubroNumero, nuevoNombre) => {
    if (!nuevoNombre || !nuevoNombre.trim()) return;
    const rubro = data?.rubros?.find(r => r.numero === rubroNumero);
    if (!rubro?.lineas?.length) return;
    try {
      await Promise.all(
        rubro.lineas.map(l =>
          actualizarLinea(id, l.id, { categoria_nombre: nuevoNombre.trim() })
        )
      );
      setEditandoRubroNum(null);
      setRubroEditVal('');
      await cargar(true);
    } catch(e) {
      alert('Error: ' + (e.response?.data?.detail || e.message));
    }
  };

  // El orden de los rubros no es un campo aparte, sale del orden de las
  // líneas — por eso hace falta el `categoria_numero` real (no el `numero`
  // secuencial que arma el back solo para mostrar) y alcanza con tomarlo de
  // cualquier línea del rubro, todas comparten el mismo.
  const handleMoverRubro = async (rubro, direccion) => {
    const categoriaNumero = rubro?.lineas?.[0]?.categoria_numero;
    if (categoriaNumero == null) return;
    try {
      await moverRubro(id, categoriaNumero, direccion);
      await cargar(true);
    } catch(e) {
      alert('Error: ' + (e.response?.data?.detail || e.message));
    }
  };

  const handleMoverLinea = async (linea_id, direccion) => {
    try {
      await moverLinea(id, linea_id, direccion);
      await cargar(true);
    } catch(e) {
      alert('Error: ' + (e.response?.data?.detail || e.message));
    }
  };

  const handleEliminarRubro = async (rubro) => {
    // Items libres viejos (de antes de `crear_rubro_vacio`) pueden no tener
    // categoria_numero: en ese caso el rubro se identifica solo por nombre.
    const categoriaNumero = rubro?.lineas?.[0]?.categoria_numero ?? 0;
    if (!window.confirm(`¿Eliminar el rubro "${rubro.nombre}" y sus ${rubro.lineas.length} ítem(s)?`)) return;
    try {
      await eliminarRubro(id, categoriaNumero, rubro.nombre);
    } catch(e) {
      const detalle = e.response?.data?.detail || '';
      if (e.response?.status === 400 && /certificado/i.test(detalle)) {
        if (!window.confirm(detalle + '\n\n¿Eliminarlo de todas formas?')) return;
        try {
          await eliminarRubro(id, categoriaNumero, rubro.nombre, true);
        } catch (e2) {
          alert('Error: ' + (e2.response?.data?.detail || e2.message));
          return;
        }
      } else {
        alert('Error: ' + (detalle || e.message));
        return;
      }
    }
    await cargar(true);
  };

  // Tambien por rubro: el que escribe "albanileria" quiere los items de ese
  // rubro y no tiene por que saber que es una categoria y no un item. Eran 24
  // items que no aparecian.
  const buscaItem = (i, q) =>
    coincide(i.nombre, q) || coincide(i.codigo, q) || coincide(i.categoria_nombre, q);
  const itemsFiltrados = items.filter(i => buscaItem(i, busqueda));
  const itemsAdicFiltrados = itemsAdic.filter(i => buscaItem(i, busquedaAdic));

  const cerrado = data?.estado === 'cerrado';
  // Un proyecto o servicio no tiene computo, ni materiales, ni curva de
  // inversion: mostrarle esas pantallas es ofrecerle herramientas de una
  // obra que no esta haciendo.
  const esServicio = data?.tipo === 'servicio';
  // Lo que se entrega va en el presupuesto que ve el cliente: es la parte que
  // más le importa de un encargo de proyecto, más que el número.
  const [servicio, setServicio] = useState(null);
  const [verEntregables, setVerEntregables] = useState(false);
  useEffect(() => {
    if (!esServicio) return;
    api.get(`/presupuestos/${id}/servicio`).then(r => setServicio(r.data)).catch(() => {});
  }, [esServicio, id]);
  const honorarioCalculado = (() => {
    const m = data?.monto_obra_ref || 0;
    const k = data?.valor_k_usado || arancel?.valor_k || 0;
    if (!m || !k) return null;
    const tramo = (arancel.escala || []).find(e => !e.hasta_k || (m / k) <= e.hasta_k);
    if (!tramo) return null;
    return { monto: m, enK: m / k, pct: tramo.pct, total: m * tramo.pct / 100 };
  })();
  // Ni el servicio ni la obra que se cobra por etapas pactadas certifican.
  const certifica = !esServicio && data?.metodologia !== 'desembolsos';
  // El coeficiente por el que se multiplica el costo directo. GG y beneficio se
  // toman sobre el PRECIO DE VENTA, no sobre el costo: por eso 15% + 15% da
  // 1,4286 y no 1,30. Es la convención que aplica el backend, así que el número
  // que se muestra acá es exactamente el que se está cobrando.
  const sumaGgBen = coefs ? (Number(coefs.gg_porcentaje) || 0) + (Number(coefs.ben_porcentaje) || 0) : 0;
  const coefImposible = sumaGgBen >= 100;
  const coefGgBen = coefs && !coefImposible ? 1 / (1 - sumaGgBen / 100) : 1;

  if (loading) return <div className="loading">Cargando presupuesto...</div>;
  if (!data) return <div className="loading">No encontrado</div>;

  const { totales } = data;
  const totalAdic = adicionales.reduce((s, a) => s + totalAdicDe(a), 0);
  // El backend da el total de ejecución y el de venta, pero no cuánto de eso es
  // material y cuánto mano de obra: se suma acá sobre las líneas que ya trajo
  // el presupuesto, sin pedir nada nuevo al servidor.
  const subtotalMat = (rubro) => (rubro.lineas || []).reduce((s, l) => s + (Number(l.costo_mat) || 0), 0);
  const subtotalMo = (rubro) => (rubro.lineas || []).reduce((s, l) => s + (Number(l.costo_mo) || 0), 0);
  const totalMat = (data.rubros || []).reduce((s, r) => s + subtotalMat(r), 0);
  const totalMo = (data.rubros || []).reduce((s, r) => s + subtotalMo(r), 0);
  // El honorario de gestión (30% de materiales) ya viene sumado dentro de
  // `costo_mo` desde el backend — esto es solo para desglosarlo aparte en
  // la barra de totales, no se vuelve a sumar a nada.
  const totalGestion = (data.rubros || []).reduce((s, r) => s + (r.lineas || []).reduce((s2, l) => s2 + (Number(l.honorario_gestion_mat) || 0), 0), 0);

  return (
    <>
      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100dvh - var(--alto-avisos, 0px))' }}>

        {/* HEADER — responsive */}
        <div className="header" style={{ flexWrap: 'wrap', gap: 6, minHeight: 'auto', padding: '10px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <span className="cab-tenant" onClick={() => navigate('/')} style={{ fontWeight: 900, fontSize: 16, letterSpacing: -0.5, cursor: 'pointer', flexShrink: 0, color:(()=>{try{const s=JSON.parse(localStorage.getItem('obras_session')||'{}');return s?.tenant?.color_primario||JSON.parse(localStorage.getItem('obras_tenant')||'{}')?.color_primario||'var(--accent)';}catch(e){return 'var(--accent)';}})()}}>{(()=>{try{const s=JSON.parse(localStorage.getItem('obras_session')||'{}');const t=s?.tenant?.nombre;if(t)return t;const td=JSON.parse(localStorage.getItem('obras_tenant')||'null');if(td?.nombre)return td.nombre;return 'FAIM OBRAS';}catch(e){return 'FAIM OBRAS';}})()}</span>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/cotizador')} style={{ flexShrink: 0 }}>
              <ArrowLeft size={14} />
            </button>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="cab-obra" style={{ fontWeight: 800, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.nombre_obra}</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 1, alignItems: 'center' }}>
                {data.ubicacion && <span style={{ fontSize: 10, color: 'var(--muted)' }}>{data.ubicacion}</span>}
                {data.proyecto && <span style={{ fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 10, background: (data.proyecto.color || '#6ee7b7') + '22', color: data.proyecto.color || '#059669' }}>{data.proyecto.nombre}</span>}
                {data.creado_por_nombre && <span style={{ fontSize: 10, color: 'var(--muted)' }}>· por {data.creado_por_nombre}</span>}
              </div>
            </div>
            <span className={`badge badge-${data.estado}`} style={{ flexShrink: 0, fontSize: 9, display:'flex', alignItems:'center', gap:3 }}>
              {cerrado ? <Lock size={9} strokeWidth={2} /> : '●'} {data.estado.toUpperCase()}
            </span>
          </div>

          {/* Desktop action buttons */}
          <div className="header-actions-desktop" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Imprimir group */}
            <div style={{ display: 'flex', background: 'var(--surface2)', border: '1px solid var(--border2)', borderRadius: 6, overflow: 'hidden' }}>
              <button className="btn btn-secondary btn-sm" style={{ borderRadius: 0, borderRight: '1px solid var(--border2)' }} onClick={() => handleImprimir('comercial')}><Printer size={12} strokeWidth={1.5} /> Cliente</button>
              <button className="btn btn-secondary btn-sm" style={{ borderRadius: 0, borderRight: '1px solid var(--border2)' }} onClick={() => handleImprimir('interno')}><Printer size={12} strokeWidth={1.5} /> Interno</button>
              {!esServicio && <button className="btn btn-secondary btn-sm" style={{ borderRadius: 0 }} onClick={imprimirComputoGeneral} title="Imprimir cómputo de cantidades">∑ Cómputo</button>}
            </div>
            <button className="btn btn-secondary btn-sm" onClick={handleCopiarTabla} title="Copiar la tabla de ítems para pegarla en tu propia plantilla (Word, etc.)">
              <Clipboard size={12} strokeWidth={1.5} /> Copiar tabla
            </button>
            {/* El listado sale del cómputo y los análisis, que existen igual
                con el presupuesto abierto — no hace falta cerrar para ver qué
                comprar. Por eso vive afuera del grupo de gestión, que sí
                depende de tener el presupuesto cerrado. */}
            {!esServicio && (
              <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/cotizador/presupuesto/${id}/materiales`)}>
                <Package size={13} strokeWidth={1.5} /> Mat.
              </button>
            )}
            {cerrado ? (
              <>
                {/* Gestión group */}
                <div style={{ display: 'flex', background: 'var(--surface2)', border: '1px solid var(--border2)', borderRadius: 6, overflow: 'hidden' }}>
                  {certifica && (
                  <button className="btn btn-secondary btn-sm" style={{ borderRadius: 0, borderRight: '1px solid var(--border2)' }} onClick={() => navigate(`/cotizador/presupuesto/${id}/certificado`)}>
                    <FileText size={13} /> Cert.
                  </button>
                  )}
                  {/* Un proyecto no tiene curva de inversión ni listado de
                      materiales: no hay materiales que comprar ni desembolsos
                      de obra que seguir. Lo que tiene es qué entrega y cuándo
                      cobra. Esto estaba solo en el menú del celular y en la
                      computadora seguían apareciendo las de obra. */}
                  {esServicio && (
                    <button className="btn btn-secondary btn-sm" style={{ borderRadius: 0, borderRight: '1px solid var(--border2)' }}
                      onClick={() => setVerEntregables(true)} title="Qué se entrega, en qué etapa, y cobrar cada una">
                      <Check size={13} strokeWidth={1.5} /> Entregas
                    </button>
                  )}
                  <button className="btn btn-secondary btn-sm" style={{ borderRadius: 0, borderRight: '1px solid var(--border2)' }} onClick={() => navigate(`/cotizador/gantt/${id}`)}>
                    <BarChart2 size={13} /> {esServicio ? 'Plan' : 'Gantt'}
                  </button>
                  {!esServicio && (
                    <button className="btn btn-secondary btn-sm" style={{ borderRadius: 0, borderRight: '1px solid var(--border2)' }} onClick={() => navigate(`/cotizador/presupuesto/${id}/curva`)}>
                      <TrendingUp size={13} strokeWidth={1.5} /> Curva
                    </button>
                  )}
                  <button style={{ borderRadius: 0, borderLeft: '2px solid var(--accent)', padding: '4px 12px', background: 'rgba(5,150,105,0.08)', border: '1px solid rgba(5,150,105,0.3)', color: 'var(--accent)', fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 4 }} onClick={() => navigate(`/cotizador/presupuesto/${id}/obra`)}>
                    <Building2 size={13} strokeWidth={1.5} /> {esServicio ? 'Gestión del proyecto' : 'Gestión de obra'}
                  </button>
                </div>
                {/* Adicional + Reabrir */}
                <button className="btn btn-secondary btn-sm" onClick={crearAdicional} disabled={creandoAdic}
                  style={{ color: 'var(--accent2)', borderColor: 'rgba(167,139,250,0.4)' }}>
                  <Plus size={14} /> {creandoAdic ? '...' : 'Adicional'}
                </button>
                <button className="btn btn-warn btn-sm" onClick={handleReabrir}><Unlock size={14} /> Reabrir</button>
              </>
            ) : (
              <button data-tour="boton-cerrar" className="btn btn-warn btn-sm" onClick={handleCerrar}><Lock size={14} /> Cerrar</button>
            )}
          </div>

          {/* Mobile action buttons */}
          <div className="header-actions-mobile" style={{ gap: 6 }}>
            <MobileMenu triggerDataTour="presupuesto-menu-mobile" actions={[
              { label: vista === 'comercial' ? 'Mostrando: lo que le cobro'
                       : vista === 'ejec' ? 'Mostrando: lo que me cuesta'
                       : 'Mostrando: costo, precio y margen',
                icon: <Eye size={18} strokeWidth={1.5} />,
                onClick: () => setVista(v => v === 'comercial' ? 'ejec' : v === 'ejec' ? 'ambos' : 'comercial') },
              { label: esServicio ? 'Honorarios' : 'Coeficientes', icon: <Settings size={18} strokeWidth={1.5} />,
                onClick: () => { setSidebarOpen(true); setCoefsOpen(true); } },
              { label: 'Imprimir — Cliente', icon: <Printer size={18} strokeWidth={1.5} />, onClick: () => handleImprimir('comercial') },
              { label: 'Imprimir — Interno', icon: <Printer size={18} strokeWidth={1.5} />, onClick: () => handleImprimir('interno') },
              { label: 'Copiar tabla', icon: <Clipboard size={18} strokeWidth={1.5} />, onClick: handleCopiarTabla },
              // El listado sale del cómputo y los análisis, que existen con el
              // presupuesto abierto o cerrado — no hace falta cerrar para ver
              // qué comprar.
              ...(!esServicio ? [
                { label: 'Listado de materiales',icon: <Package    size={18} strokeWidth={1.5} />, onClick: () => navigate(`/cotizador/presupuesto/${id}/materiales`) },
              ] : []),
              ...(cerrado ? [
                ...(certifica ? [
                { label: 'Certificados',        icon: <FileText    size={18} strokeWidth={1.5} />, onClick: () => navigate(`/cotizador/presupuesto/${id}/certificado`) },
                ] : []),
                ...(esServicio ? [
                /* Un proyecto no tiene curva de inversión: no hay desembolsos
                   de obra que seguir. Lo que hay es qué se entrega y cuándo se
                   cobra. */
                { label: 'Qué se entrega y cobros', icon: <Check size={18} strokeWidth={1.5} />, onClick: () => setVerEntregables(true) },
                ] : [
                { label: 'Curva de inversión',  icon: <TrendingUp  size={18} strokeWidth={1.5} />, onClick: () => navigate(`/cotizador/presupuesto/${id}/curva`) },
                ]),
                { label: esServicio ? 'Plan de trabajo' : 'Gantt', icon: <BarChart2 size={18} strokeWidth={1.5} />, onClick: () => navigate(`/cotizador/gantt/${id}`) },
                { label: esServicio ? 'Gestión del proyecto' : 'Gestión de obra', icon: <Building2 size={18} strokeWidth={1.5} />, onClick: () => navigate(`/cotizador/presupuesto/${id}/obra`) },
                { label: creandoAdic ? 'Creando adicional...' : (esServicio ? 'Trabajo adicional' : 'Crear adicional'), icon: <Plus size={18} strokeWidth={1.5} />, onClick: crearAdicional, disabled: creandoAdic, color: 'var(--accent2)' },
                { label: 'Reabrir presupuesto', icon: <Unlock size={18} strokeWidth={1.5} />, onClick: handleReabrir, color: 'var(--warn)' },
              ] : [
                { label: 'Cerrar presupuesto', dataTour: 'boton-cerrar-mobile', icon: <Lock size={18} strokeWidth={1.5} />, onClick: handleCerrar, color: 'var(--warn)' },
              ]),
            ]} />
          </div>
        </div>

        <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>

          {/* SIDEBAR — desktop siempre visible, mobile como drawer */}
          {/* Mobile overlay */}
          {sidebarOpen && (
            <div className="sidebar-mobile-overlay"
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 150 }}
              onClick={() => setSidebarOpen(false)} />
          )}

          <div className={`sidebar-presupuesto${sidebarOpen ? ' open' : ''}`}
            data-open={sidebarOpen ? 'true' : 'false'} data-tour="agregar-item-panel"
            style={{
              width: 280,
              background: 'var(--surface)',
              borderRight: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}>
            {/* Mobile close button */}
            <div className="sidebar-mobile-close" style={{ display: 'none', padding: '8px 14px', borderBottom: '1px solid var(--border)', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
                {cerrado ? 'Configuración' : 'Agregar ítems'}
              </span>
              <button onClick={() => setSidebarOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: 4 }}>
                <X size={18} />
              </button>
            </div>

            {/* COEFICIENTES — colapsable */}
            <div style={{ borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
              <button
                onClick={() => setCoefsOpen(v => !v)}
                style={{ width: '100%', padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: 'var(--muted)' }}>
                    {esServicio ? 'Honorarios' : 'Coeficientes'}
                  </span>
                  {coefs && !coefsOpen && (
                    <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--accent2)' }}>
                      {esServicio
                        ? [data?.valor_k_usado ? `K ${Math.round(data.valor_k_usado).toLocaleString('es-AR')}/m²` : 'sin provincia',
                           `IVA ${coefs.iva_porcentaje}%`].join(' · ')
                        : `GG ${coefs.gg_porcentaje}% · BEN ${coefs.ben_porcentaje}% · IVA ${coefs.iva_porcentaje}%`}
                    </span>
                  )}
                </div>
                <span style={{ fontSize: 12, color: 'var(--muted)', transform: coefsOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', display: 'inline-block' }}>▾</span>
              </button>
              {coefsOpen && (
              <div style={{ padding: '0 14px 14px', borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, paddingTop: 10 }}>
                {proyectos.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>Proyecto</div></div>
                    <select disabled={cerrado}
                      style={{ fontSize: 11, padding: '3px 6px', borderRadius: 6, border: '1px solid var(--border2)', background: 'var(--surface2)', color: 'var(--text)', fontFamily: 'inherit', maxWidth: 140 }}
                      value={data?.proyecto_id || ''}
                      onChange={e => {
                        const pid = e.target.value ? parseInt(e.target.value) : null;
                        actualizarPresupuesto(id, { proyecto_id: pid });
                        const proy = proyectos.find(p => p.id === pid) || null;
                        setData(prev => ({ ...prev, proyecto_id: pid, proyecto: proy }));
                      }}>
                      <option value="">Sin proyecto</option>
                      {proyectos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    </select>
                  </div>
                )}
                {!esServicio && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>Gestión de materiales</div>
                    <div style={{ fontSize: 9, color: 'var(--border2)' }}>El cliente provee los materiales</div>
                  </div>
                  <button disabled={cerrado} onClick={() => setCoefs(prev => ({ ...prev, modo_gestion: !prev.modo_gestion }))}
                    style={{ width: 40, height: 22, borderRadius: 11, border: 'none', cursor: cerrado ? 'default' : 'pointer',
                      background: coefs?.modo_gestion ? 'var(--accent2)' : 'var(--border2)', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}>
                    <span style={{ position: 'absolute', top: 3, left: coefs?.modo_gestion ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: 'white', transition: 'left 0.2s', display: 'block' }} />
                  </button>
                </div>
                )}
                {!esServicio && coefs?.modo_gestion && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0 6px', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--accent2)' }}>% Gestión sobre materiales</div></div>
                    <input type="number" step="0.01" min="0" max="100" className="input input-mono"
                      style={{ width: 68, padding: '3px 6px', fontSize: 12 }} value={coefs?.pct_gestion ?? 30}
                      disabled={cerrado} onChange={e => setCoefs(prev => ({ ...prev, pct_gestion: parseFloat(e.target.value) || 0 }))} />
                  </div>
                )}
                {!esServicio && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>Cargas sociales MO</div>
                    <div style={{ fontSize: 9, color: 'var(--border2)' }}>{coefs?.total_cargas_globales ? `Global: ${coefs.total_cargas_globales}%` : ''}</div>
                  </div>
                  <button disabled={cerrado} onClick={() => setCoefs(prev => ({ ...prev, cargas_sociales_activas: !prev.cargas_sociales_activas }))}
                    style={{ width: 40, height: 22, borderRadius: 11, border: 'none', cursor: cerrado ? 'default' : 'pointer',
                      background: coefs?.cargas_sociales_activas ? 'var(--success)' : 'var(--border2)', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}>
                    <span style={{ position: 'absolute', top: 3, left: coefs?.cargas_sociales_activas ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: 'white', transition: 'left 0.2s', display: 'block' }} />
                  </button>
                </div>
                )}
                {!esServicio && coefs?.cargas_sociales_activas && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>Factor cargas</div>
                      <div style={{ fontSize: 9, color: 'var(--border2)' }}>0% = sin cargas, 50% = 50% extra</div>
                    </div>
                    <input type="number" step="1" min="0" max="200" className="input input-mono"
                      style={{ width: 68, padding: '3px 6px', fontSize: 12 }} value={coefs?.cargas_sociales_factor ?? 0}
                      disabled={cerrado} onChange={e => setCoefs(prev => ({ ...prev, cargas_sociales_factor: parseFloat(e.target.value) || 0 }))} />
                  </div>
                )}
                {/* Un proyecto no lleva coeficientes de materiales, mano de obra
                    ni maquinaria: no hay nada de eso. Lleva el K del colegio de
                    su provincia, el beneficio del estudio y el IVA. */}
                {esServicio && (
                  <>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 3 }}>Provincia / distrito</div>
                      <select className="input" style={{ width: '100%', padding: '4px 6px', fontSize: 11.5 }}
                        value={data?.valor_k_id || ''} disabled={cerrado}
                        onChange={e => guardarValorK({ valor_k_id: parseInt(e.target.value) || null })}>
                        <option value="">— Elegí la provincia —</option>
                        {valoresK.map(v => (
                          <option key={v.id} value={v.id} disabled={!v.valor}>{v.etiqueta}</option>
                        ))}
                      </select>
                      {data?.valor_k_usado > 0 && (
                        <div style={{ fontSize: 9.5, color: 'var(--muted)', marginTop: 2 }}>
                          K = $ {Math.round(data.valor_k_usado).toLocaleString('es-AR')} por m²
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.5,
                                  background: 'var(--surface2)', borderRadius: 6, padding: '6px 8px' }}>
                      Los m² de cada tarea se cargan en su cantidad, abajo. De ahí sale el monto
                      de obra y el tramo de la escala que le toca.
                    </div>
                  </>
                )}
                {!esServicio && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>K Materiales</div>
                    <div style={{ fontSize: 9, color: 'var(--border2)' }}>0 = sin materiales</div>
                  </div>
                  <input type="number" step="0.01" min="0" className="input input-mono"
                    style={{ width: 68, padding: '3px 6px', fontSize: 12 }} value={coefs?.k_materiales ?? 1}
                    disabled={cerrado} onChange={e => setCoefs(prev => ({ ...prev, k_materiales: parseFloat(e.target.value) || 0 }))} />
                </div>
                )}
                {(esServicio
                  ? [{ label: 'Beneficio %', key: 'ben_porcentaje' },
                     { label: 'IVA %', key: 'iva_porcentaje' }]
                  : [{ label: 'K Mano de obra', key: 'k_mano_obra' },
                     { label: 'K Maq/Eq/Herr', key: 'k_maquinaria' },
                     { label: 'Gastos generales %', key: 'gg_porcentaje' },
                     { label: 'Beneficios %', key: 'ben_porcentaje' },
                     { label: 'IVA %', key: 'iva_porcentaje' }]
                ).map(({ label, key }) => (
                  <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, color: 'var(--muted)' }}>{label}</div></div>
                    <input type="number" step="0.01" min="0" className="input input-mono"
                      style={{ width: 68, padding: '3px 6px', fontSize: 12 }} value={coefs?.[key] ?? ''}
                      disabled={cerrado} onChange={e => setCoefs(prev => ({ ...prev, [key]: parseFloat(e.target.value) || 0 }))} />
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>Vigencia (días)</div>
                    <div style={{ fontSize: 9, color: 'var(--border2)' }}>Desde la fecha del presupuesto</div>
                  </div>
                  <input type="number" step="1" min="1" className="input input-mono"
                    style={{ width: 68, padding: '3px 6px', fontSize: 12 }}
                    value={coefs?.dias_vigencia ?? 30}
                    disabled={cerrado}
                    onChange={e => setCoefs(prev => ({ ...prev, dias_vigencia: parseInt(e.target.value) || 30 }))} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                  <div style={{ minWidth: 0 }}>
                    {coefImposible ? (
                      <>
                        <div style={{ fontSize: 10, color: 'var(--red)', fontWeight: 600 }}>No se puede calcular</div>
                        <div style={{ fontSize: 9.5, color: 'var(--muted)', lineHeight: 1.45, marginTop: 2 }}>
                          Gastos generales y beneficio no pueden sumar {sumaGgBen}%. Al tomarse sobre el
                          precio de venta, en 100% no queda nada para el costo.
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={{ fontSize: 10, color: 'var(--accent2)', fontWeight: 600 }}>
                          Al costo se lo multiplica por
                        </div>
                        <div style={{ fontSize: 13, fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--accent2)' }}>
                          {coefGgBen.toFixed(4)}
                          <span style={{ fontSize: 10, fontWeight: 400, marginLeft: 5, color: 'var(--muted)' }}>
                            (+{((coefGgBen - 1) * 100).toFixed(1)}%)
                          </span>
                        </div>
                        <div style={{ fontSize: 9.5, color: 'var(--muted)', lineHeight: 1.45, marginTop: 3 }}>
                          GG y beneficio se toman sobre el precio de venta, no sobre el costo. Por eso
                          {' '}{coefs?.gg_porcentaje || 0}% + {coefs?.ben_porcentaje || 0}% da {coefGgBen.toFixed(4)}
                          {' '}y no {(1 + sumaGgBen / 100).toFixed(2)}.
                        </div>
                      </>
                    )}
                  </div>
                  {!cerrado && (
                    <button className="btn btn-primary btn-sm" onClick={guardarCoefs} disabled={guardando}>
                      {guardando ? '...' : 'Aplicar'}
                    </button>
                  )}
                </div>
              </div>
              </div>
              )}
            </div>

            {/* En un proyecto no hay items de obra que buscar: hay tareas del
                arancel. Es la misma barra, con lo que corresponde adentro. */}
            {!cerrado && esServicio && (
              <>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: 'var(--muted)' }}>Agregar tarea</div>
                    <button onClick={() => setModalNuevaTarea(true)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent2)', fontSize: 10.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3, padding: 0 }}>
                      <Plus size={11} /> Nueva
                    </button>
                  </div>
                  <input className="input" style={{ fontSize: 11 }} placeholder="Buscar tarea..."
                    value={busqueda} onChange={e => setBusqueda(e.target.value)} />
                </div>
                <div style={{ flex: 1, overflowY: 'auto' }}>
                  {!arancel?.tareas?.length ? (
                    <div style={{ padding: 16, fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                      Todavía no hay tareas en tu arancel. Agregá la primera con "+ Nueva", arriba.
                    </div>
                  ) : arancel.tareas
                      .filter(t => !busqueda || t.nombre.toLowerCase().includes(busqueda.toLowerCase()))
                      .map(t => {
                        const porcentaje = t.modo === 'pct_obra';
                        // Sin provincia no hay K y no hay precio posible. Con
                        // provincia entra siempre: los m2 van en el computo.
                        const falta = !data?.valor_k_usado;
                        const editando = editandoTareaId === t.id;
                        return (
                          <div key={t.id}
                            title={falta ? 'Elegí la provincia en Honorarios' : 'Se agrega con 1 m²; la superficie se carga en la cantidad'}
                            style={{ padding: '8px 14px', borderBottom: '1px solid rgba(46,46,56,0.5)',
                                     cursor: falta ? 'not-allowed' : 'pointer', opacity: falta ? .45 : 1 }}
                            onMouseEnter={e => { if (!falta) e.currentTarget.style.background = 'var(--surface2)'; }}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                            onClick={() => { if (!falta && !editando) agregarTarea(t); }}>
                            <div style={{ fontSize: 11, lineHeight: 1.3 }}>{t.nombre}</div>
                            {editando ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 3 }}
                                onClick={e => e.stopPropagation()}>
                                <input autoFocus type="number" step="0.01" className="input"
                                  style={{ fontSize: 10, padding: '3px 6px', width: 64 }}
                                  value={editTareaValor} onChange={e => setEditTareaValor(e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') handleGuardarValorTarea(t); if (e.key === 'Escape') setEditandoTareaId(null); }}
                                  onBlur={() => handleGuardarValorTarea(t)} />
                                <span style={{ fontSize: 9.5, color: 'var(--muted)' }}>{porcentaje ? '% del honorario' : 'K por m²'}</span>
                              </div>
                            ) : (
                              <div style={{ fontSize: 9.5, color: 'var(--muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 5 }}>
                                {porcentaje ? `${t.pct_etapa}% del honorario · por m²` : `${t.coef_k} K por m²`}
                                {/* El % o los K son la referencia del colegio, no un valor fijo: cada
                                    estudio lo sube o baja según lo que negoció con su cliente. */}
                                <span title="Ajustar precio"
                                  onClick={e => { e.stopPropagation(); setEditandoTareaId(t.id); setEditTareaValor(String(porcentaje ? t.pct_etapa : t.coef_k)); }}
                                  style={{ cursor: 'pointer', opacity: 0.7 }}>
                                  <Edit2 size={9} />
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                </div>
              </>
            )}

            {!cerrado && !esServicio && (
              <>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 7 }}>Agregar ítem</div>
                  {hayPropios && (
                    <select className="input" style={{ fontSize: 11, marginBottom: 7,
                              borderColor: catalogo ? 'var(--accent)' : undefined,
                              color: catalogo ? 'var(--accent)' : undefined, fontWeight: catalogo ? 700 : 400 }}
                      value={catalogo} onChange={e => setCatalogo(e.target.value)}>
                      <option value="">Los dos catálogos</option>
                      <option value="propio">Solo nuestro catálogo</option>
                      <option value="sistema">Solo el del sistema</option>
                    </select>
                  )}
                  <div style={{ position: 'relative', marginBottom: 7 }}>
                    <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                    <input className="input" data-tour="buscar-item" style={{ paddingLeft: 26, fontSize: 11 }} placeholder="Buscar ítem..."
                      value={busqueda} onChange={e => setBusqueda(e.target.value)} />
                  </div>
                  <select className="input" style={{ fontSize: 11 }} value={catSeleccionada || ''}
                    onChange={e => setCatSeleccionada(e.target.value || null)}>
                    <option value="">Todos los rubros</option>
                    {categorias.map(c => <option key={c.id} value={c.id}>{c.codigo || c.numero ? `${c.codigo || c.numero}. ` : ""}{c.nombre}</option>)}
                  </select>
                </div>
                <div data-tour="lista-items" style={{ flex: 1, overflowY: 'auto' }}>
                  {itemsFiltrados.slice(0, 80).map(item => (
                    <div key={item.id}
                      style={{ padding: '7px 14px', borderBottom: '1px solid rgba(46,46,56,0.5)', cursor: 'pointer' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      onClick={() => handleAgregarItem(item)}>
                      <div style={{ fontSize: 11, lineHeight: 1.3 }}>{item.nombre}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
                        <span style={{ fontSize: 9, fontFamily: 'var(--mono)', color: 'var(--muted)' }}>{item.codigo} · {item.unidad_ejecucion}</span>
                        <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--ejec)' }}>{fmt(item.costo_total)}</span>
                      </div>
                    </div>
                  ))}
                  <div style={{ padding: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <button className="btn btn-secondary btn-sm" style={{ width: '100%', justifyContent: 'center' }} onClick={() => { setModoLibre('global'); setRubroLibreSelec(''); setModalLibre(true); }}>
                      <Plus size={12} /> Ítem libre / subcontrato
                    </button>
                    <button className="btn btn-secondary btn-sm" style={{ width: '100%', justifyContent: 'center', color: 'var(--accent2)', borderColor: 'rgba(167,139,250,0.3)' }}
                      onClick={() => setModalNuevoRubro(true)}>
                      <Plus size={12} /> Crear rubro
                    </button>
                  </div>
                </div>
              </>
            )}

            {cerrado && adicionales.length > 0 && (
              <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: 'var(--accent2)', marginBottom: 8 }}>Adicionales</div>
                {adicionales.map(a => (
                  <div key={a.id} onClick={() => { abrirAdicional(a); setSidebarOpen(false); }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', marginBottom: 4, borderRadius: 6, cursor: 'pointer',
                      background: 'rgba(167,139,250,0.06)', border: '1px solid rgba(167,139,250,0.2)' }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent2)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(167,139,250,0.2)'}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--accent2)', fontWeight: 600 }}>Adicional {adicionales.indexOf(a) + 1}</div>
                      <div style={{ fontSize: 9, color: 'var(--muted)', display:'flex', alignItems:'center', gap:2 }}>{a.estado === 'cerrado' ? <Lock size={8} strokeWidth={2} /> : '●'} {a.estado}</div>
                    </div>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--precio)' }}>
                      {a.total_precio_con_iva > 0 ? fmt(a.total_precio_con_iva) : '—'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AREA CENTRAL */}
          <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
            <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <div className="toolbar-presupuesto" style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {/* «Ejec + Precio / Ejecución / Precio» no lo entiende nadie que
                    no haya visto el sistema antes. Se dice con todas las
                    letras qué muestra cada opción. */}
                {/* Los tres botones pegados se veían bien y se entienden de un
                    vistazo: lo que no se entendía eran las etiquetas. Antes
                    decían «Ejec + Precio», que no significa nada para quien no
                    vio el sistema antes. */}
                <div className="solo-escritorio" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <label style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: .8 }}>Mostrar</label>
                  <div style={{ display: 'flex', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
                    {[['comercial', 'Precio al cliente', 'Solo lo que se le cobra al cliente'],
                      ['ejec', 'Costo de ejecución', 'Solo lo que cuesta hacerlo: materiales, mano de obra y máquinas'],
                      ['ambos', 'Los dos y el margen', 'Costo y precio uno al lado del otro, con la diferencia']].map(([v, l, t]) => (
                      <button key={v} onClick={() => setVista(v)} title={t}
                        style={{ padding: '4px 11px', fontSize: 11, fontWeight: 600, border: 'none', cursor: 'pointer', fontFamily: 'var(--sans)',
                          background: vista === v ? 'var(--accent2)' : 'transparent', color: vista === v ? 'white' : 'var(--muted)' }}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Mobile: botón para abrir sidebar */}
                {!cerrado && (
                  <button data-tour="agregar-item-trigger-mobile" className="btn btn-primary btn-sm sidebar-toggle-btn"
                    style={{ display: 'none' }}
                    onClick={() => { setSidebarOpen(true); setCoefsOpen(false); }}>
                    <Plus size={13} /> Agregar ítem
                  </button>
                )}
                {lineaSeleccionada && (
                  <span style={{ fontSize: 11, color: 'var(--accent2)', fontFamily: 'var(--mono)', display:'flex', alignItems:'center', gap:4 }}><Settings size={11} strokeWidth={1.5} /> {lineaSeleccionada.nombre_item}</span>
                )}
              </div>

              <div className="tabla-presupuesto-wrapper" style={{ flex: 1, minHeight: 0, overflow: 'auto', paddingBottom: 8 }}>
                {data?.es_adicional && data?.presupuesto_base_id && (
                  <div style={{ margin: 10, padding: '7px 12px', background: 'rgba(110,231,183,0.06)', border: '1px solid rgba(110,231,183,0.2)', borderRadius: 6, fontSize: 11, color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ display:'flex', alignItems:'center', gap:4 }}><FileText size={11} strokeWidth={1.5} /> Adicional de obra</span>
                    <button onClick={() => navigate('/cotizador/presupuesto/' + data.presupuesto_base_id)}
                      style={{ background: 'none', border: '1px solid rgba(110,231,183,0.3)', borderRadius: 5, padding: '2px 10px', color: 'var(--accent)', cursor: 'pointer', fontSize: 11, fontFamily: 'inherit' }}>
                      Ver base
                    </button>
                  </div>
                )}
                {cerrado && (
                  <div style={{ margin: 10, padding: '7px 12px', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 6, fontSize: 11, color: 'var(--warn)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span>
                      <Lock size={10} strokeWidth={2} style={{ display:'inline', verticalAlign:'middle', marginRight:4 }} />
                      Precios congelados al {new Date(data.fecha_cierre).toLocaleDateString('es-AR')}
                      {data.fecha_actualizacion_precios && ` · actualizados el ${new Date(data.fecha_actualizacion_precios).toLocaleDateString('es-AR')}`}
                    </span>
                    <button onClick={abrirModalPrecios}
                      style={{ background: 'none', border: '1px solid rgba(251,191,36,0.4)', borderRadius: 5, padding: '2px 10px', color: 'var(--warn)', cursor: 'pointer', fontSize: 11, fontFamily: 'inherit' }}>
                      Actualizar precios
                    </button>
                  </div>
                )}

                {modalPrecios && (
                  <div className="modal-overlay" onClick={() => !precioAccion && setModalPrecios(null)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
                      <h2>Actualizar precios</h2>
                      {modalPrecios === 'cargando' ? (
                        <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Calculando variación…</div>
                      ) : (
                        <>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>
                            Cerrado el {new Date(modalPrecios.fecha_cierre).toLocaleDateString('es-AR')}
                            {modalPrecios.fecha_actualizacion_precios && ` · última actualización ${new Date(modalPrecios.fecha_actualizacion_precios).toLocaleDateString('es-AR')}`}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, margin: '14px 0', padding: '10px 12px', background: 'var(--bg2)', borderRadius: 8 }}>
                            <div>
                              <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase' }}>Total actual</div>
                              <div style={{ fontSize: 15, fontWeight: 700 }}>{fmt(modalPrecios.total_actual)}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase' }}>Con precios de hoy</div>
                              <div style={{ fontSize: 15, fontWeight: 700 }}>{fmt(modalPrecios.total_con_precios_de_hoy)}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase' }}>Variación</div>
                              <div style={{ fontSize: 15, fontWeight: 700, color: modalPrecios.variacion_pct > 0 ? 'var(--warn)' : modalPrecios.variacion_pct < 0 ? 'var(--accent)' : 'var(--text)' }}>
                                {modalPrecios.variacion_pct > 0 ? '+' : ''}{modalPrecios.variacion_pct}%
                              </div>
                            </div>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5, marginBottom: 14 }}>
                            "Acá mismo" mueve el precio congelado de este presupuesto al de hoy — el número viejo no queda guardado en ningún lado.
                            "Hacer una copia" deja este tal cual está y abre una copia editable con los precios de hoy.
                          </div>
                          <div className="modal-actions" style={{ flexWrap: 'wrap' }}>
                            <button className="btn btn-secondary" disabled={!!precioAccion} onClick={() => setModalPrecios(null)}>Cancelar</button>
                            <button className="btn btn-secondary" disabled={!!precioAccion} onClick={handleActualizarComoCopia}>
                              {precioAccion === 'copia' ? 'Copiando…' : 'Hacer una copia'}
                            </button>
                            <button className="btn btn-primary" disabled={!!precioAccion} onClick={handleActualizarAca}>
                              {precioAccion === 'aca' ? 'Actualizando…' : 'Actualizar acá mismo'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* En un servicio lo que importa no es el cómputo: es qué se
                    entrega. Va arriba de todo, porque es lo primero que se
                    define y lo que después se certifica. */}
                {/* Una tira con lo que importa y un toque para abrir el
                    detalle. Tenerlo desplegado siempre le comía media pantalla
                    al presupuesto, que es lo que se está mirando. */}
                {esServicio && (
                  <div onClick={() => setVerEntregables(true)}
                    style={{ margin: 10, padding: '9px 13px', borderRadius: 10, cursor: 'pointer',
                             background: 'var(--surface)', border: '1px solid var(--border)',
                             display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>Qué se entrega</span>
                    {servicio?.total > 0 ? (
                      <>
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {servicio.etapas.length} etapa{servicio.etapas.length !== 1 ? 's' : ''} ·
                          {' '}{servicio.entregados} de {servicio.total} entregados
                          {servicio.no_incluye?.length ? ` · ${servicio.no_incluye.length} no incluido${servicio.no_incluye.length !== 1 ? 's' : ''}` : ''}
                        </span>
                        <span style={{ marginLeft: 'auto', fontFamily: 'var(--mono)', fontSize: 15,
                                       fontWeight: 800, color: 'var(--accent)' }}>{servicio.avance_pct}%</span>
                      </>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 'auto' }}>
                        sin cargar — tocá para armarlo
                      </span>
                    )}
                    <span style={{ color: 'var(--muted)', fontSize: 13 }}>▸</span>
                  </div>
                )}

                {verEntregables && (
                  <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 420,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
                    onClick={() => { setVerEntregables(false); api.get(`/presupuestos/${id}/servicio`).then(r => setServicio(r.data)).catch(() => {}); }}>
                    <div style={{ background: 'var(--surface)', borderRadius: 14, width: 'min(620px,100%)',
                                  maxHeight: '88dvh', overflowY: 'auto', border: '1px solid var(--border)' }}
                      onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '8px 10px 0' }}>
                        <button onClick={() => { setVerEntregables(false); api.get(`/presupuestos/${id}/servicio`).then(r => setServicio(r.data)).catch(() => {}); }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 22 }}>×</button>
                      </div>
                      <PanelEntregables presupuestoId={id} cerrado={cerrado} />
                    </div>
                  </div>
                )}

                {esServicio && !cerrado && !data?.valor_k_usado && (
                  <div style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10,
                                padding: 14, marginBottom: 12, fontSize: 13, lineHeight: 1.5 }}>
                    Elegí la <b>provincia</b> en el bloque Honorarios, a la izquierda. Después
                    tocás cada tarea y cargás sus m² en la cantidad, como en cualquier ítem.
                  </div>
                )}
                <table className="tabla-presupuesto" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--surface2)', position: 'sticky', top: 0, zIndex: 10 }}>
                      <th style={{ ...th, display: vista === 'comercial' ? 'none' : undefined }} className="col-cod">Cód.</th>
                      <th style={th}>Ítem</th>
                      <th style={{ ...th, textAlign: 'center' }} className="col-unid">Unid.</th>
                      <th style={{ ...th, textAlign: 'right' }}>Cant.</th>
                      {(vista === 'ambos' || vista === 'ejec') && <>
                        <th style={{ ...th, textAlign: 'right', color: 'var(--mat)' }} className="col-ejec">Mat</th>
                        <th style={{ ...th, textAlign: 'right', color: 'var(--mo)' }} className="col-ejec">MO</th>
                        <th style={{ ...th, textAlign: 'right', color: 'var(--maq)' }} className="col-ejec">Maq</th>
                        <th style={{ ...th, textAlign: 'right', color: 'var(--ejec)' }} className="col-ejec">T.Ejec</th>
                      </>}
                      {(vista === 'ambos' || vista === 'comercial') && <>
                        <th style={{ ...th, textAlign: 'right', color: 'var(--precio)' }}>Precio</th>
                        <th style={{ ...th, textAlign: 'right', color: 'var(--muted)', fontSize: 9 }} className="col-pct">%</th>
                      </>}
                      <th style={{ ...th, width: 30 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rubros?.map((rubro, idxRubro) => (
                      <React.Fragment key={rubro.numero}>
                        <tr className="fila-rubro">
                          <td colSpan={12} style={{ padding: '7px 12px', background: 'var(--surface2)', fontSize: 10, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase', color: 'var(--muted)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                            {editandoRubroNum === rubro.numero ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }} onClick={e => e.stopPropagation()}>
                                <input
                                  autoFocus
                                  value={rubroEditVal}
                                  onChange={e => setRubroEditVal(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') { handleRenombrarRubro(rubro.numero, rubroEditVal); setEditandoRubroNum(null); }
                                    if (e.key === 'Escape') setEditandoRubroNum(null);
                                  }}
                                  style={{ fontSize: 11, padding: '2px 6px', borderRadius: 4, border: '1px solid var(--accent2)', background: 'var(--bg2)', color: 'var(--text)', width: 200, textTransform: 'none', letterSpacing: 0 }}
                                />
                                <button onClick={() => { handleRenombrarRubro(rubro.numero, rubroEditVal); setEditandoRubroNum(null); }}
                                  style={{ fontSize: 11, padding: '2px 7px', borderRadius: 4, border: 'none', background: 'var(--accent2)', color: '#fff', cursor: 'pointer' }}>✓</button>
                                <button onClick={() => setEditandoRubroNum(null)}
                                  style={{ fontSize: 11, padding: '2px 7px', borderRadius: 4, border: 'none', background: 'var(--border2)', color: 'var(--text)', cursor: 'pointer' }}>✕</button>
                              </div>
                            ) : (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                {!cerrado && (
                                  <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 0.7, marginRight: 2 }}>
                                    <span title="Subir rubro"
                                      style={{ fontSize: 9, color: idxRubro === 0 ? 'var(--border2)' : 'var(--muted)', cursor: idxRubro === 0 ? 'default' : 'pointer', opacity: idxRubro === 0 ? 0.35 : 1 }}
                                      onClick={e => { e.stopPropagation(); if (idxRubro > 0) handleMoverRubro(rubro, 'arriba'); }}>▲</span>
                                    <span title="Bajar rubro"
                                      style={{ fontSize: 9, color: idxRubro === data.rubros.length - 1 ? 'var(--border2)' : 'var(--muted)', cursor: idxRubro === data.rubros.length - 1 ? 'default' : 'pointer', opacity: idxRubro === data.rubros.length - 1 ? 0.35 : 1 }}
                                      onClick={e => { e.stopPropagation(); if (idxRubro < data.rubros.length - 1) handleMoverRubro(rubro, 'abajo'); }}>▼</span>
                                  </span>
                                )}
                                {rubro.numero} — {rubro.nombre}
                                {!cerrado && (
                                  <span title="Renombrar rubro" style={{ marginLeft: 2, fontSize: 10, color: 'var(--border2)', cursor: 'pointer', opacity: 0.6 }}
                                    onMouseEnter={e => { e.currentTarget.style.color = 'var(--accent2)'; e.currentTarget.style.opacity = '1'; }}
                                    onMouseLeave={e => { e.currentTarget.style.color = 'var(--border2)'; e.currentTarget.style.opacity = '0.6'; }}
                                    onClick={e => {
                                      e.stopPropagation();
                                      setRubroEditVal(rubro.nombre || '');
                                      setEditandoRubroNum(rubro.numero);
                                    }}>
                                    ✏
                                  </span>
                                )}
                                {!cerrado && (
                                  <span title="Eliminar rubro" style={{ display: 'inline-flex', marginLeft: 2, color: 'var(--border2)', cursor: 'pointer', opacity: 0.6 }}
                                    onMouseEnter={e => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.opacity = '1'; }}
                                    onMouseLeave={e => { e.currentTarget.style.color = 'var(--border2)'; e.currentTarget.style.opacity = '0.6'; }}
                                    onClick={e => { e.stopPropagation(); handleEliminarRubro(rubro); }}>
                                    <Trash2 size={11} />
                                  </span>
                                )}
                              </span>
                            )}
                          </td>
                        </tr>
                        {rubro.lineas?.map((linea, idxLinea) => {
                          const isSelected = lineaSeleccionada?.id === linea.id;
                          return (
                            <tr key={linea.id} className="fila-item" data-linea-id={linea.id}
                              style={{ borderBottom: '1px solid rgba(46,46,56,0.6)',
                                       background: isSelected ? 'rgba(167,139,250,0.08)' : (linea.marca_color ? hexToRgba(linea.marca_color, 0.10) : undefined) }}>
                              <td style={{ ...td, fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--muted)' }} className="col-cod">{linea.tipo === 'libre' ? '—' : linea.item_obra_id}</td>
                              <td style={td} className="celda-nombre">
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {!cerrado && (
                                      <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 0.7, flexShrink: 0 }}>
                                        <span title="Subir ítem"
                                          style={{ fontSize: 9, color: idxLinea === 0 ? 'var(--border2)' : 'var(--muted)', cursor: idxLinea === 0 ? 'default' : 'pointer', opacity: idxLinea === 0 ? 0.35 : 1 }}
                                          onClick={e => { e.stopPropagation(); if (idxLinea > 0) handleMoverLinea(linea.id, 'arriba'); }}>▲</span>
                                        <span title="Bajar ítem"
                                          style={{ fontSize: 9, color: idxLinea === rubro.lineas.length - 1 ? 'var(--border2)' : 'var(--muted)', cursor: idxLinea === rubro.lineas.length - 1 ? 'default' : 'pointer', opacity: idxLinea === rubro.lineas.length - 1 ? 0.35 : 1 }}
                                          onClick={e => { e.stopPropagation(); if (idxLinea < rubro.lineas.length - 1) handleMoverLinea(linea.id, 'abajo'); }}>▼</span>
                                      </span>
                                    )}
                                    <span style={{ fontFamily: 'var(--mono)', fontSize: 9.5, color: 'var(--border2)', flexShrink: 0 }}>{linea.item_numero}</span>
                                    <div style={{ position: 'relative', flexShrink: 0 }}>
                                      <button
                                        onClick={e => { e.stopPropagation(); if (!cerrado) setMarcaPickerId(marcaPickerId === linea.id ? null : linea.id); }}
                                        title={cerrado ? '' : (linea.marca_color ? 'Cambiar o quitar la marca' : 'Marcar este ítem (ej: falta cómputo, precio a confirmar)')}
                                        style={{ width: 11, height: 11, borderRadius: '50%', padding: 0, flexShrink: 0,
                                                 cursor: cerrado ? 'default' : 'pointer',
                                                 border: linea.marca_color ? 'none' : '1.5px dashed var(--border2)',
                                                 background: linea.marca_color || 'transparent' }} />
                                      {marcaPickerId === linea.id && (
                                        <div onClick={e => e.stopPropagation()}
                                          style={{ position: 'absolute', top: 16, left: 0, zIndex: 20, display: 'flex', gap: 4, padding: 6, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,0.25)' }}>
                                          {PALETA_MARCAS.map(c => (
                                            <span key={c} onClick={() => handleMarcarColor(linea.id, c)} title="Marcar con este color"
                                              style={{ width: 16, height: 16, borderRadius: '50%', background: c, cursor: 'pointer', border: linea.marca_color === c ? '2px solid var(--text)' : '1px solid rgba(0,0,0,0.15)' }} />
                                          ))}
                                          <span onClick={() => handleMarcarColor(linea.id, null)} title="Quitar marca"
                                            style={{ width: 16, height: 16, borderRadius: '50%', cursor: 'pointer', border: '1.5px dashed var(--border2)' }} />
                                        </div>
                                      )}
                                    </div>
                                    {editandoNombreId === linea.id ? (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }} onClick={e => e.stopPropagation()}>
                                        <input
                                          autoFocus
                                          value={nombreEditVal}
                                          onChange={e => setNombreEditVal(e.target.value)}
                                          onKeyDown={e => {
                                            if (e.key === 'Enter') handleRenombrarLinea(linea.id, nombreEditVal);
                                            if (e.key === 'Escape') { setEditandoNombreId(null); setNombreEditVal(''); }
                                          }}
                                          style={{ fontSize: 12, padding: '2px 6px', borderRadius: 4, border: '1px solid var(--accent2)', background: 'var(--bg2)', color: 'var(--text)', width: 200 }}
                                        />
                                        <button onClick={() => handleRenombrarLinea(linea.id, nombreEditVal)}
                                          style={{ fontSize: 11, padding: '2px 7px', borderRadius: 4, border: 'none', background: 'var(--accent2)', color: '#fff', cursor: 'pointer' }}>✓</button>
                                        <button onClick={() => { setEditandoNombreId(null); setNombreEditVal(''); }}
                                          style={{ fontSize: 11, padding: '2px 7px', borderRadius: 4, border: 'none', background: 'var(--border2)', color: 'var(--text)', cursor: 'pointer' }}>✕</button>
                                      </div>
                                    ) : (
                                      <>
                                        <span data-tour="nombre-item" style={{ fontSize: 12, lineHeight: 1.3, cursor: !cerrado ? 'pointer' : 'default', color: isSelected ? 'var(--accent2)' : 'inherit' }}
                                          onClick={() => { if(cerrado) return; if(linea.tipo === 'catalogo') toggleLinea(linea); else { setModoLibre(linea.costo_directo_libre > 0 ? 'global' : 'desglosado'); setItemLibre({ ...linea, _editId: linea.id }); setModalLibre(true); } }}
                                          title={!cerrado ? (linea.tipo === 'catalogo' ? 'Click para editar análisis de costos' : 'Click para editar ítem') : ''}>
                                          {linea.nombre_override || linea.nombre_item || linea.nombre_libre}
                                        </span>
                                        {!cerrado && (
                                          <span title="Renombrar ítem"
                                            style={{ fontSize: 10, color: 'var(--border2)', cursor: 'pointer', flexShrink: 0, padding: '1px 4px', borderRadius: 3, opacity: 0.6 }}
                                            onMouseEnter={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.color = 'var(--accent2)'; }}
                                            onMouseLeave={e => { e.currentTarget.style.opacity = '0.6'; e.currentTarget.style.color = 'var(--border2)'; }}
                                            onClick={e => {
                                              e.stopPropagation();
                                              setNombreEditVal(linea.nombre_override || linea.nombre_item || linea.nombre_libre || '');
                                              setEditandoNombreId(linea.id);
                                            }}>
                                            ✏
                                          </span>
                                        )}
                                        {linea.tipo === 'catalogo' && !cerrado && (
                                          <span style={{ fontSize: 11, color: isSelected ? 'var(--accent2)' : 'var(--border2)', cursor: 'pointer', flexShrink: 0 }} onClick={() => toggleLinea(linea)}>⚙</span>
                                        )}
                                        {linea.tipo === 'libre' && !cerrado && (
                                          <span title="Desglosar costos / ver análisis"
                                            style={{ fontSize: 11, color: isSelected ? 'var(--accent)' : 'var(--border2)', cursor: 'pointer', flexShrink: 0 }}
                                            onClick={e => { e.stopPropagation(); setLineaSeleccionada(linea); }}>⚙</span>
                                        )}

                                      </>
                                    )}
                                  </div>
                                {linea.tipo === 'libre' && <div style={{ fontSize: 9, color: (linea.costo_mat || linea.costo_mo || linea.costo_maq) ? 'var(--warn)' : 'var(--accent2)', fontFamily: 'var(--mono)' }}>{(linea.costo_mat || linea.costo_mo || linea.costo_maq) ? 'desglosado' : 'subcontrato'}</div>}
                              </td>
                              <td style={{ ...td, textAlign: 'center', fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--muted)' }} className="col-unid">{linea.unidad_item || linea.unidad_libre}</td>
                              <td style={{ ...td, textAlign: 'right' }} className="celda-cant">
                                {/* Cerrado no se edita: mostrar un campo de
                                    formulario gris confunde y ocupa lugar. */}
                                {cerrado ? (
                                  <span style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>
                                    {linea.cantidad} {linea.unidad_item || linea.unidad_libre || ''}
                                  </span>
                                ) : (
                                <input data-tour="cantidad-item" key={`cant-${linea.id}-${linea.cantidad}`} type="number" min="0" step="0.01" defaultValue={linea.cantidad} disabled={cerrado}
                                  style={{ width: 55, background: 'var(--bg)', border: '1px solid var(--border2)', borderRadius: 4, padding: '3px 5px', color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: 11, textAlign: 'right' }}
                                  onBlur={e => handleCantidad(linea.id, e.target.value)} />
                                )}
                                {!cerrado && (
                                  <div data-tour="boton-computo"
                                    onClick={e => { e.stopPropagation(); setComputoLinea(computoLinea?.id === linea.id ? null : linea); setLineaSeleccionada(null); }}
                                    style={{ fontSize: 9, fontFamily: 'var(--mono)', color: computoLinea?.id === linea.id ? 'var(--accent2)' : 'var(--border2)', cursor: 'pointer', textAlign: 'right', marginTop: 2, letterSpacing: 0.3, textTransform: 'uppercase', userSelect: 'none' }}
                                    onMouseEnter={e => e.currentTarget.style.color = 'var(--accent2)'}
                                    onMouseLeave={e => e.currentTarget.style.color = computoLinea?.id === linea.id ? 'var(--accent2)' : 'var(--border2)'}>
                                    {computoLinea?.id === linea.id ? '▸ cómputo' : 'cómputo'}
                                  </div>
                                )}
                              </td>
                              {(vista === 'ambos' || vista === 'ejec') && <>
                                <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11, color: linea.costo_mat ? 'var(--mat)' : 'var(--border2)' }} className="col-ejec">{linea.costo_mat ? fmt(linea.costo_mat) : '—'}</td>
                                <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11, color: linea.costo_mo ? 'var(--mo)' : 'var(--border2)' }} className="col-ejec">{linea.costo_mo ? fmt(linea.costo_mo) : '—'}</td>
                                <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11, color: linea.costo_maq ? 'var(--maq)' : 'var(--border2)' }} className="col-ejec">{linea.costo_maq ? fmt(linea.costo_maq) : '—'}</td>
                                <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ejec)', fontWeight: 500 }} className="col-ejec">{fmt(linea.total_ejecucion)}</td>
                              </>}
                              {(vista === 'ambos' || vista === 'comercial') && <>
                                <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)' }} className="celda-precio">
                                  <div style={{ color: 'var(--precio)' }}>{fmt(linea.precio_venta_con_iva)}</div>
                                  <div style={{ fontSize: 9.5, color: 'var(--muted)', marginTop: 1, fontWeight: 400 }}>
                                    {fmt(linea.cantidad > 0 ? linea.precio_venta_con_iva / linea.cantidad : 0)} por {linea.unidad_item || linea.unidad_libre || 'u'}
                                  </div>
                                </td>
                                <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--muted)' }} className="col-pct">
                                  {totales.total_precio_con_iva > 0 ? (linea.precio_venta_con_iva / totales.total_precio_con_iva * 100).toFixed(1) + '%' : '—'}
                                </td>
                              </>}
                              <td style={td} className="celda-acciones">
                                {!cerrado && (
                                  <button onClick={() => handleEliminar(linea.id)}
                                    style={{ background: 'none', border: 'none', color: 'var(--border2)', fontSize: 15, cursor: 'pointer', padding: '1px 5px', borderRadius: 4 }}
                                    onMouseEnter={e => e.currentTarget.style.color = 'var(--danger)'}
                                    onMouseLeave={e => e.currentTarget.style.color = 'var(--border2)'}>×</button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        <tr style={{ borderBottom: '1px solid var(--border)', background: 'rgba(167,139,250,0.04)' }}>
                          <td colSpan={4} style={{ ...td, fontSize: 9, color: 'var(--muted)' }}>Subtotal {rubro.numero}</td>
                          {(vista === 'ambos' || vista === 'ejec') && <>
                            <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--mat)', fontWeight: 600 }} className="col-ejec">{fmt(subtotalMat(rubro))}</td>
                            <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--mo)', fontWeight: 600 }} className="col-ejec">{fmt(subtotalMo(rubro))}</td>
                            <td className="col-ejec"></td>
                            <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ejec)', fontWeight: 600 }} className="col-ejec">{fmt(rubro.subtotal_ejecucion)}</td>
                          </>}
                          {(vista === 'ambos' || vista === 'comercial') && <><td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--precio)', fontWeight: 600 }}>{fmt(rubro.subtotal_precio)}</td><td colSpan={2}></td></>}
                        </tr>
                      </React.Fragment>
                    ))}
                    {(!data.rubros || data.rubros.length === 0) && (
                      <tr><td colSpan={12}><div className="empty"><h3>Sin ítems</h3><p>Agregá ítems desde el panel izquierdo</p></div></td></tr>
                    )}

                    {adicionales.map(a => (
                      <React.Fragment key={'adic-' + a.id}>
                        <tr onClick={() => abrirAdicional(a)} style={{ cursor: 'pointer' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'rgba(167,139,250,0.06)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                          <td colSpan={12} style={{ padding: '8px 12px', background: 'rgba(167,139,250,0.08)', borderTop: '2px solid rgba(167,139,250,0.3)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent2)' }}>{a.nombre_obra}</span>
                                <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4,
                                  background: a.estado === 'cerrado' ? 'rgba(251,191,36,.15)' : 'rgba(110,231,183,.15)',
                                  color: a.estado === 'cerrado' ? 'var(--warn)' : 'var(--accent)' }}>
                                  {a.estado === 'cerrado' ? <Lock size={9} strokeWidth={2} /> : '●'} {a.estado}
                                </span>
                                <span style={{ fontSize: 10, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{cantItemsDe(a)} ítem{cantItemsDe(a) !== 1 ? 's' : ''}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <span style={{ fontFamily: 'var(--mono)', fontSize: 13, fontWeight: 700, color: 'var(--accent2)', whiteSpace: 'nowrap' }}>{fmt(totalAdicDe(a))}</span>
                                <button onClick={e => { e.stopPropagation(); eliminarAdicional(a.id); }}
                                  style={{ background: 'none', border: '1px solid rgba(248,113,113,.3)', borderRadius: 4, color: 'var(--danger)', cursor: 'pointer', padding: '2px 7px', fontSize: 11 }}>×</button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="totales-bar" style={{ position: 'sticky', bottom: 0, zIndex: 30, flexShrink: 0,
                            background: 'var(--surface)', borderTop: '1px solid var(--border)',
                            boxShadow: '0 -2px 10px rgba(0,0,0,0.06)',
                            padding: '5px 12px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                {[
                  { label: 'Material', val: totalMat, color: 'var(--mat)', size: 12 },
                  { label: 'M. Obra', val: totalMo, color: 'var(--mo)', size: 12 },
                  ...(totalGestion > 0 ? [{ label: 'Gestión', title: 'Incluida dentro de M. Obra, no se suma aparte', val: totalGestion, color: 'var(--accent2)', size: 12 }] : []),
                  { label: 'Costo Ejec', val: totales?.total_ejecucion, color: 'var(--ejec)', size: 13 },
                  { label: 'Precio s/IVA', val: totales?.total_precio_sin_iva, color: 'var(--precio)', size: 13 },
                  { label: 'IVA', val: totales?.total_iva, color: 'var(--muted)', size: 12 },
                  { label: 'Total c/IVA', val: totales?.total_precio_con_iva, color: 'var(--precio)', size: 16 },
                  { label: 'Margen', extra: `${totales?.margen_pct?.toFixed(1)}%`, color: 'var(--warn)', size: 14 },
                ].map((t, i) => (
                  <React.Fragment key={t.label}>
                    {i > 0 && <div style={{ width: 1, height: 20, background: 'var(--border)' }}></div>}
                    {/* La etiqueta al lado del número, no arriba: la barra baja
                        de dos renglones a uno y se recupera media pulgada de
                        pantalla en cada obra. */}
                    <div data-tour={t.label === 'Total c/IVA' ? 'total-obra' : undefined} title={t.title} style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                      <span style={{ fontSize: 9, letterSpacing: .6, textTransform: 'uppercase', color: 'var(--muted)' }}>{t.label}{t.title ? ' ①' : ''}</span>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: t.size, fontWeight: 700, color: t.color }}>{t.extra || fmt(t.val)}</span>
                    </div>
                  </React.Fragment>
                ))}
                {totalAdic > 0 && <>
                  <div style={{ width: 1, height: 20, background: 'rgba(167,139,250,0.4)' }}></div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                    <span style={{ fontSize: 9, letterSpacing: .6, textTransform: 'uppercase', color: 'var(--accent2)' }}>Adicionales</span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 13, fontWeight: 700, color: 'var(--accent2)' }}>{fmt(totalAdic)}</span>
                  </div>
                  <div style={{ width: 1, height: 20, background: 'rgba(167,139,250,0.4)' }}></div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                    <span style={{ fontSize: 9, letterSpacing: .6, textTransform: 'uppercase', color: 'var(--accent2)' }}>Total obra</span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 16, fontWeight: 800, color: 'var(--accent2)' }}>{fmt((totales?.total_precio_con_iva || 0) + totalAdic)}</span>
                  </div>
                </>}
              </div>
            </div>

            {lineaSeleccionada && (
              <PanelAnalisis key={lineaSeleccionada.id} presupuestoId={id} linea={lineaSeleccionada} onClose={() => setLineaSeleccionada(null)} onCostoChange={() => cargar(true)} />
            )}
            {computoLinea && (
              <PanelComputo key={computoLinea.id} presupuestoId={id} linea={computoLinea} onClose={() => setComputoLinea(null)}
                lineas={(data?.rubros || []).flatMap(r => r.lineas || [])}
                onCantidadChange={(lineaId, cant) => { cargar(true); }} />
            )}
          </div>
        </div>

        {/* INTRODUCCIÓN — botón flotante, apilado arriba de Observaciones */}
        <div style={{ position: 'fixed', bottom: 140, right: 28, zIndex: 40 }}>
          {introOpen && (
            <div style={{ position: 'absolute', bottom: 48, right: 0, width: 320, background: 'var(--surface)', border: '1px solid var(--border2)', borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.18)', padding: 14 }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--muted)', marginBottom: 8 }}>Introducción</div>
              {!cerrado ? (
                <textarea
                  value={introduccion}
                  onChange={e => setIntroduccion(e.target.value)}
                  onBlur={() => { if (coefs) actualizarPresupuesto(id, { introduccion: introduccion || null }); }}
                  placeholder="Alcance, plazo, forma de pago..."
                  rows={5}
                  autoFocus
                  style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', background: 'var(--bg)', border: '1px solid var(--border2)', borderRadius: 6, color: 'var(--text)', fontSize: 12, fontFamily: 'inherit', resize: 'vertical' }}
                />
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text)', whiteSpace: 'pre-wrap', padding: '8px 10px', background: 'var(--bg)', borderRadius: 6, border: '1px solid var(--border)', minHeight: 60 }}>{introduccion || 'Sin introducción'}</div>
              )}
              <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 6 }}>Aparece antes del listado de ítems, en ambas impresiones</div>
            </div>
          )}
          <button
            onClick={() => setIntroOpen(v => !v)}
            title="Introducción"
            style={{ width: 40, height: 40, borderRadius: '50%', background: introduccion ? 'var(--accent)' : 'var(--surface)', border: '1px solid var(--border2)', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: introduccion ? '#fff' : 'var(--muted)' }}>
            <AlignLeft size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* OBSERVACIONES — botón flotante */}
        <div style={{ position: 'fixed', bottom: 88, right: 28, zIndex: 40 }}>
          {obsOpen && (
            <div style={{ position: 'absolute', bottom: 48, right: 0, width: 320, background: 'var(--surface)', border: '1px solid var(--border2)', borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.18)', padding: 14 }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--muted)', marginBottom: 8 }}>Observaciones generales</div>
              {!cerrado ? (
                <textarea
                  value={observaciones}
                  onChange={e => setObservaciones(e.target.value)}
                  onBlur={() => { if (coefs) actualizarPresupuesto(id, { observaciones: observaciones || null }); }}
                  placeholder="Notas, aclaraciones o condiciones para el cliente..."
                  rows={5}
                  autoFocus
                  style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', background: 'var(--bg)', border: '1px solid var(--border2)', borderRadius: 6, color: 'var(--text)', fontSize: 12, fontFamily: 'inherit', resize: 'vertical' }}
                />
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text)', whiteSpace: 'pre-wrap', padding: '8px 10px', background: 'var(--bg)', borderRadius: 6, border: '1px solid var(--border)', minHeight: 60 }}>{observaciones || 'Sin observaciones'}</div>
              )}
              <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 6 }}>Aparece al pie de la impresión cliente</div>
            </div>
          )}
          <button
            onClick={() => setObsOpen(v => !v)}
            title="Observaciones generales"
            style={{ width: 40, height: 40, borderRadius: '50%', background: observaciones ? 'var(--accent)' : 'var(--surface)', border: '1px solid var(--border2)', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: observaciones ? '#fff' : 'var(--muted)' }}>
            <FileText size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* MODAL ÍTEM LIBRE BASE */}
        {modalLibre && (
          <div className="modal-overlay" onClick={() => setModalLibre(false)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <h2>{itemLibre._editId ? 'Editar ítem' : 'Nuevo ítem'}</h2>

              {/* Toggle modo — siempre visible */}
              <div style={{ display: 'flex', gap: 0, marginBottom: 16, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                {[['global', '$ Monto global'], ['desglosado', '⚙ Desglosar costos']].map(([val, label]) => (
                  <button key={val} onClick={() => setModoLibre(val)}
                    style={{ flex: 1, padding: '7px 0', fontSize: 12, border: 'none', cursor: 'pointer', fontWeight: modoLibre === val ? 700 : 400,
                      background: modoLibre === val ? 'var(--accent2)' : 'var(--surface2)',
                      color: modoLibre === val ? '#fff' : 'var(--muted)' }}>
                    {label}
                  </button>
                ))}
              </div>

              <div className="form-group">
                <label>Descripción *</label>
                <input className="input" value={itemLibre.nombre_libre}
                  onChange={e => setItemLibre({ ...itemLibre, nombre_libre: e.target.value })}
                  placeholder="Ej: Instalación eléctrica subcontratada" />
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <div className="form-group" style={{ flex: 1, minWidth: 120 }}>
                  <label>Unidad</label>
                  <input className="input" value={itemLibre.unidad_libre}
                    onChange={e => setItemLibre({ ...itemLibre, unidad_libre: e.target.value })} />
                </div>
                <div className="form-group" style={{ flex: 1, minWidth: 120 }}>
                  <label>Cantidad</label>
                  <input className="input input-mono" type="text" inputMode="decimal" value={itemLibre.cantidad}
                    onChange={e => setItemLibre({ ...itemLibre, cantidad: e.target.value })} />
                </div>
              </div>

              {/* Selector de rubro destino — solo al crear */}
              {!itemLibre._editId && (() => {
                const usados = data?.rubros || [];
                // Rubros del sistema (los mismos ~21 de "Todos los rubros" en
                // el catálogo) que esta obra todavía no usó: antes el select
                // solo ofrecía los que YA tenían algún ítem, así que un rubro
                // preexistente sin nada cargado todavía (ej. "Instalaciones"
                // en una obra que todavía no compró nada de eso) no aparecía.
                const nombresUsados = new Set(usados.map(r => (r.nombre || '').trim().toLowerCase()));
                const sistemaNoUsados = categorias.filter(c => !nombresUsados.has((c.nombre || '').trim().toLowerCase()));
                return (
                  <div className="form-group">
                    <label>Rubro</label>
                    <select className="input" value={rubroLibreSelec} onChange={e => setRubroLibreSelec(e.target.value)}>
                      <option value="">Sin rubro específico</option>
                      {usados.length > 0 && (
                        <optgroup label="Ya tienen ítems en esta obra">
                          {usados.map(r => (
                            <option key={r.numero} value={r.numero}>{r.numero} — {r.nombre}</option>
                          ))}
                        </optgroup>
                      )}
                      {sistemaNoUsados.length > 0 && (
                        <optgroup label="Rubros del sistema (sin ítems todavía)">
                          {sistemaNoUsados.map(c => (
                            <option key={c.id} value={`sistema:${c.id}`}>{c.nombre}</option>
                          ))}
                        </optgroup>
                      )}
                      <option value="__nuevo__">+ Rubro con otro nombre</option>
                    </select>
                    {rubroLibreSelec === '__nuevo__' && (
                      <input className="input" style={{ marginTop: 6 }} autoFocus
                        value={rubroLibreNuevoNombre} onChange={e => setRubroLibreNuevoNombre(e.target.value)}
                        placeholder="Nombre del rubro nuevo, ej: Instalaciones" />
                    )}
                  </div>
                );
              })()}

              {modoLibre === 'global' ? (
                <div className="form-group">
                  <label>Costo directo de ejecución *</label>
                  <input className="input input-mono" type="text" inputMode="decimal"
                    value={itemLibre.costo_directo_libre}
                    onChange={e => setItemLibre({ ...itemLibre, costo_directo_libre: e.target.value })}
                    placeholder="0" />
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Se aplican los coeficientes GG + BEN + IVA del presupuesto.</div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8, fontSize: 12, color: 'var(--text)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={!!itemLibre.es_material}
                      onChange={e => setItemLibre({ ...itemLibre, es_material: e.target.checked })} />
                    Es una compra de materiales
                  </label>
                  <div style={{ fontSize: 10.5, color: 'var(--border2)', marginTop: 2 }}>
                    Si lo tildás, también se le aplica K Materiales — igual que a un ítem del catálogo.
                  </div>
                </div>
              ) : (
                <div style={{ padding: '10px 12px', borderRadius: 6, background: 'var(--surface2)', fontSize: 12, color: 'var(--muted)', border: '1px solid var(--border)' }}>
                  {itemLibre._editId ? 'Al guardar se abrirá el panel de análisis.' : 'Después de agregar, se abre el panel de análisis para cargar materiales, mano de obra y maquinaria.'}
                </div>
              )}

              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => setModalLibre(false)}>Cancelar</button>
                <button className="btn btn-primary" onClick={handleAgregarLibre}>
                  {modoLibre === 'desglosado' ? (itemLibre._editId ? 'Guardar y abrir análisis →' : 'Agregar y desglosar →') : (itemLibre._editId ? 'Guardar cambios' : 'Agregar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL SELECTOR DE RUBRO DESTINO */}
        {itemPendiente && (
          <div className="modal-overlay" onClick={() => setItemPendiente(null)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <h2>¿A qué rubro agregás este ítem?</h2>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}><b>{itemPendiente.nombre}</b></div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 12 }}>Elegí el rubro destino dentro de este presupuesto.</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
                <button data-tour="rubro-original"
                  onClick={() => handleAgregarItem(itemPendiente, null)}
                  style={{ padding: '10px 14px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface2)', cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>Rubro original del catálogo</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>{itemPendiente.categoria_nombre || 'Sin rubro'}</div>
                </button>
                {/* r.numero es la posición del rubro en la lista (1, 2, 3...),
                    reordenada cada vez que se arma data.rubros — no es el
                    categoria_numero real con el que están guardadas sus líneas
                    (que puede ser el id de categoría del catálogo). Mandar
                    r.numero como categoria_numero de la línea nueva la deja en
                    un grupo propio con el mismo nombre en vez de sumarse al
                    rubro elegido: aparece como "rubro nuevo" sin que se note por qué. */}
                {(data?.rubros || []).map(r => (
                  <button key={r.numero}
                    onClick={() => handleAgregarItem(itemPendiente, { numero: r.lineas?.[0]?.categoria_numero ?? r.numero, nombre: r.nombre })}
                    style={{ padding: '10px 14px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface2)', cursor: 'pointer', textAlign: 'left' }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{r.numero} — {r.nombre}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{r.lineas?.length || 0} ítems</div>
                  </button>
                ))}
              </div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => setItemPendiente(null)}>Cancelar</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL NUEVA TAREA DE ARANCEL — para agregar cosas como "Medición de
            obra" que el colegio no siempre lista como tarea aparte, con el %
            o los K que el estudio quiera (no hace falta que coincida con
            ningún reglamento: es la referencia del estudio, no una obligación). */}
        {modalNuevaTarea && (
          <div className="modal-overlay" onClick={() => setModalNuevaTarea(false)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <h2>Nueva tarea de arancel</h2>
              <div className="form-group">
                <label>Nombre *</label>
                <input className="input" autoFocus placeholder="Ej: Medición de obra"
                  value={nuevaTareaForm.nombre}
                  onChange={e => setNuevaTareaForm(f => ({ ...f, nombre: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Cómo se cobra</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[['pct_obra', '% del honorario (por m²)'], ['k', 'Múltiplo de K (por m²)']].map(([v, l]) => (
                    <button key={v} type="button"
                      onClick={() => setNuevaTareaForm(f => ({ ...f, modo: v }))}
                      style={{ flex: 1, padding: '8px 10px', borderRadius: 6, fontSize: 11.5, cursor: 'pointer',
                               border: `1px solid ${nuevaTareaForm.modo === v ? 'var(--accent)' : 'var(--border)'}`,
                               background: nuevaTareaForm.modo === v ? 'rgba(5,150,105,.08)' : 'var(--surface2)' }}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label>{nuevaTareaForm.modo === 'pct_obra' ? 'Porcentaje del honorario *' : 'Múltiplo de K *'}</label>
                <input className="input" type="number" step="0.01"
                  placeholder={nuevaTareaForm.modo === 'pct_obra' ? 'Ej: 15' : 'Ej: 0.5'}
                  value={nuevaTareaForm.valor}
                  onChange={e => setNuevaTareaForm(f => ({ ...f, valor: e.target.value }))} />
              </div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => setModalNuevaTarea(false)}>Cancelar</button>
                <button className="btn btn-primary" onClick={handleCrearTarea}
                  disabled={!nuevaTareaForm.nombre.trim() || !parseFloat(nuevaTareaForm.valor)}>
                  Crear
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL CREAR RUBRO VACÍO */}
        {modalNuevoRubro && (
          <div className="modal-overlay" onClick={() => setModalNuevoRubro(false)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <h2>Crear rubro</h2>
              <div className="form-group">
                <label>Nombre del rubro *</label>
                <input className="input" autoFocus value={nuevoRubroNombre}
                  onChange={e => setNuevoRubroNombre(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleCrearRubro(); if (e.key === 'Escape') setModalNuevoRubro(false); }}
                  placeholder="Ej: Escalera, Fachada, Instalaciones..." />
              </div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Se crea el rubro vacío. Después podés agregarle ítems del catálogo o ítems libres.</div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => setModalNuevoRubro(false)}>Cancelar</button>
                <button className="btn btn-primary" onClick={handleCrearRubro}>Crear</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL ADICIONAL */}
        {modalCierre && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300, padding: 16 }}
            onClick={() => setModalCierre(false)}>
            <div style={{ width: 'min(560px, 100%)', background: 'var(--surface)', borderRadius: 14, padding: 24,
                          maxHeight: '90dvh', overflowY: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,0.4)' }}
              onClick={e => e.stopPropagation()}>
              <div style={{ fontWeight: 800, fontSize: 17 }}>Cerrar el presupuesto</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6, lineHeight: 1.5 }}>
                Los precios quedan congelados. Elegí cómo vas a gestionar y cobrar esta obra:
                de esto dependen las pantallas que vas a usar y lo que va a ver el cliente.
              </div>
              <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
                {[
                  ['certificacion', 'Por avance de obra',
                   'Se mide el avance y se emiten certificados. El cobro sigue a lo certificado.'],
                  ['desembolsos', 'Por desembolsos pactados',
                   'Etapas acordadas con el cliente, cada una con su monto y su fecha. Sin certificar.'],
                ].map(([valor, titulo, ayuda]) => (
                  <button key={valor} data-tour={valor === 'certificacion' ? 'cerrar-metodologia' : undefined} onClick={() => confirmarCierre(valor)}
                    style={{ textAlign: 'left', background: 'var(--surface2)', border: '1px solid var(--border)',
                             borderRadius: 10, padding: '14px 16px', cursor: 'pointer', font: 'inherit' }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{titulo}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, lineHeight: 1.45 }}>{ayuda}</div>
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 14, lineHeight: 1.5 }}>
                Cualquiera de las dos admite anticipo, y en las dos podés registrar el avance de obra.
                Se puede cambiar después desde la gestión de obra.
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setModalCierre(false)}>Cancelar</button>
              </div>
            </div>
          </div>
        )}

        {modalAdicional && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'stretch', justifyContent: 'flex-end', zIndex: 200 }}
            onClick={() => { setModalAdicional(null); setLineaSeleccionadaAdic(null); setComputoAdicLinea(null); }}>
            <div className="panel-adicional" style={{ width: 'min(900px, 100vw)', maxHeight: '100dvh', background: 'var(--surface)', display: 'flex', flexDirection: 'column', boxShadow: '-4px 0 32px rgba(0,0,0,0.4)', position: 'relative' }}
              onClick={e => e.stopPropagation()}>

              {/* Header */}
              <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(167,139,250,0.08)', flexShrink: 0 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--accent2)' }}>{modalAdicional.nombre_obra}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                    {modalAdicional.estado === 'cerrado' ? <span style={{display:'flex',alignItems:'center',gap:4}}><Lock size={10} strokeWidth={2}/>Cerrado</span> : '● Abierto — podés agregar ítems'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => {
                    const adicData = modalAdicional;
                    const fmt2 = n => n ? '$ '+Math.round(n).toLocaleString('es-AR') : '$ 0';
                    const rubrosHTML2 = (adicData.rubros||[]).map(r => {
                      const filas = (r.lineas||[]).map(l => `<tr><td>${l.nombre_override||l.nombre_item||l.nombre_libre||''}</td><td style="text-align:center">${l.unidad_item||l.unidad_libre||''}</td><td style="text-align:right">${l.cantidad}</td><td style="text-align:right;color:#5b21b6">${fmt2(l.total_ejecucion)}</td><td style="text-align:right;color:#065f46;font-weight:700">${fmt2(l.precio_venta_con_iva)}</td></tr>`).join('');
                      return `<tr style="background:#f0f0f0"><td colspan="5" style="font-weight:700;padding:5px 8px">${r.numero} — ${r.nombre}</td></tr>${filas}`;
                    }).join('');
                    imprimirHTML(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${adicData.nombre_obra}</title><style>body{font-family:Arial,sans-serif;font-size:10pt;padding:20px}table{width:100%;border-collapse:collapse}th{background:#1a1a1a;color:#fff;padding:5px 8px;text-align:left;font-size:8pt}td{padding:4px 8px;border-bottom:1px solid #eee}h2{margin-bottom:4px}h3{color:#666;font-size:9pt;margin-bottom:16px}@media print{@page{margin:1.5cm}}</style></head><body><h2>${adicData.nombre_obra}</h2><h3>Adicional de obra</h3><table><thead><tr><th>Ítem</th><th>Unid.</th><th>Cant.</th><th>Total Ejec.</th><th>Precio c/IVA</th></tr></thead><tbody>${rubrosHTML2}</tbody></table><div style="margin-top:16px;text-align:right;font-size:13pt;font-weight:700">Total: ${fmt2(adicData.totales?.total_precio_con_iva || adicData.total_precio_con_iva)}</div></body></html>`, { titulo: 'Adicional' });
                  }} style={{display:'flex',alignItems:'center',gap:4}}><Printer size={12} strokeWidth={1.5}/>Imprimir</button>
                  {modalAdicional.estado === 'abierto' ? (
                    <button onClick={cerrarAdicional} className="btn btn-warn btn-sm"><Lock size={12} /> Cerrar</button>
                  ) : (
                    <button onClick={reabrirAdicional} className="btn btn-secondary btn-sm"><Unlock size={12} /> Reabrir</button>
                  )}
                  <button onClick={() => { setModalAdicional(null); setLineaSeleccionadaAdic(null); setComputoAdicLinea(null); }} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', padding: 4 }}>
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Coeficientes del adicional */}
              {modalAdicional.coeficientes && (
                <div style={{ padding: '8px 20px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', background: 'var(--surface2)', flexShrink: 0, fontSize: 11 }}>
                  <span style={{ fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.8, fontSize: 10 }}>Coeficientes:</span>
                  {[['GG%', 'gg_porcentaje'], ['Ben%', 'ben_porcentaje'], ['IVA%', 'iva_porcentaje'], ['K Mat', 'k_materiales'], ['K MO', 'k_mano_obra'], ['K Maq', 'k_maquinaria'], ['CS%', 'cargas_sociales_factor']].map(([label, key]) => (
                    <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ color: 'var(--muted)', fontSize: 10 }}>{label}:</span>
                      <input type="text" inputMode="decimal" value={modalAdicional.coeficientes?.[key] ?? ''} style={{ width: 54, background: 'var(--bg)', border: '1px solid var(--border2)', borderRadius: 4, padding: '2px 5px', fontSize: 11, fontFamily: 'var(--mono)', textAlign: 'right', color: 'var(--text)' }}
                        onBlur={async e => {
                          const val = parseNum(e.target.value);
                          if (isNaN(val)) return;
                          await api.put(`/presupuestos/${modalAdicional.id}`, { [key]: val });
                          await refreshModalAdicional(modalAdicional.id);
                        }} onChange={e => setModalAdicional(p => ({ ...p, coeficientes: { ...p.coeficientes, [key]: e.target.value } }))} />
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
                {/* Catálogo */}
                {modalAdicional.estado === 'abierto' && (
                  <div style={{ width: 220, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0 }}>
                    <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--muted)', marginBottom: 8 }}>Agregar ítem</div>
                      <div style={{ position: 'relative', marginBottom: 7 }}>
                        <Search size={11} style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                        <input className="input" style={{ paddingLeft: 24, fontSize: 11 }} placeholder="Buscar..."
                          value={busquedaAdic} onChange={e => setBusquedaAdic(e.target.value)} />
                      </div>
                      <select className="input" style={{ fontSize: 11 }} value={catAdic || ''} onChange={e => setCatAdic(e.target.value || null)}>
                        <option value="">Todos los rubros</option>
                        {categorias.map(c => <option key={c.id} value={c.id}>{c.codigo || c.numero ? `${c.codigo || c.numero}. ` : ""}{c.nombre}</option>)}
                      </select>
                    </div>
                    <div style={{ flex: 1, overflowY: 'auto' }}>
                      {itemsAdicFiltrados.slice(0, 80).map(item => (
                        <div key={item.id}
                          style={{ padding: '6px 12px', borderBottom: '1px solid rgba(46,46,56,0.5)', cursor: 'pointer', fontSize: 11 }}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                          onClick={() => agregarItemAlAdicional(item)}>
                          <div style={{ lineHeight: 1.3 }}>{item.nombre}</div>
                          <div style={{ fontSize: 9, color: 'var(--muted)', fontFamily: 'var(--mono)', marginTop: 1 }}>{item.codigo}</div>
                        </div>
                      ))}
                      <div style={{ padding: 10 }}>
                        <button className="btn btn-secondary btn-sm" style={{ width: '100%', justifyContent: 'center' }}
                          onClick={() => setShowLibreAdic(true)}>
                          <Plus size={11} /> Ítem libre
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Lista ítems */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
                  <div style={{ flex: 1, overflowY: 'auto' }}>
                    {(!modalAdicional.rubros || modalAdicional.rubros.flatMap(r => r.lineas).length === 0) ? (
                      <div style={{ textAlign: 'center', color: 'var(--muted)', padding: 40, fontSize: 13 }}>
                        Sin ítems aún<br />
                        <span style={{ fontSize: 11 }}>Seleccioná del catálogo a la izquierda</span>
                      </div>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ background: 'var(--surface2)', position: 'sticky', top: 0 }}>
                            <th style={th}>Ítem</th>
                            <th style={{ ...th, textAlign: 'center' }}>Unid</th>
                            <th style={{ ...th, textAlign: 'right' }}>Cant</th>
                            <th style={{ ...th, textAlign: 'right' }}>∑</th>
                            <th style={{ ...th, textAlign: 'right', color: 'var(--ejec)' }}>Ejec</th>
                            <th style={{ ...th, textAlign: 'right', color: 'var(--precio)' }}>Precio</th>
                            <th style={{ ...th, width: 24 }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {modalAdicional.rubros?.map(rubro => (
                            <React.Fragment key={rubro.numero}>
                              <tr>
                                <td colSpan={7} style={{ padding: '5px 12px', background: 'var(--surface2)', fontSize: 9, fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)', letterSpacing: 0.8 }}>
                                  {rubro.numero} — {rubro.nombre}
                                </td>
                              </tr>
                              {rubro.lineas?.map(linea => (
                                <tr key={linea.id} style={{ borderBottom: '1px solid rgba(46,46,56,0.4)', background: computoAdicLinea?.id === linea.id ? 'rgba(167,139,250,0.07)' : lineaSeleccionadaAdic?.id === linea.id ? 'rgba(110,231,183,0.07)' : 'transparent' }}>
                                  <td style={{ ...td, fontSize: 12 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <span style={{ cursor: 'pointer', color: lineaSeleccionadaAdic?.id === linea.id ? 'var(--accent)' : 'inherit' }}
                                        onClick={() => { if (linea.tipo === 'catalogo' && modalAdicional.estado === 'abierto') setLineaSeleccionadaAdic(lineaSeleccionadaAdic?.id === linea.id ? null : linea); setComputoAdicLinea(null); }}>
                                        {linea.nombre_override || linea.nombre_item || linea.nombre_libre}
                                      </span>
                                    </div>
                                    {linea.tipo === 'libre' && <div style={{ fontSize: 9, color: 'var(--accent2)', fontFamily: 'var(--mono)' }}>subcontrato</div>}
                                  </td>
                                  <td style={{ ...td, textAlign: 'center', fontSize: 10, color: 'var(--muted)', fontFamily: 'var(--mono)' }}>{linea.unidad_item || linea.unidad_libre}</td>
                                  <td style={{ ...td, textAlign: 'right' }}>
                                    <input key={`cant-adic-${linea.id}-${linea.cantidad}`} type="number" min="0" step="0.01" defaultValue={linea.cantidad}
                                      disabled={modalAdicional.estado === 'cerrado'}
                                      style={{ width: 55, background: 'var(--bg)', border: '1px solid var(--border2)', borderRadius: 4, padding: '2px 5px', color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: 11, textAlign: 'right' }}
                                      onBlur={e => handleCantidadAdicional(linea.id, e.target.value)} />
                                  </td>
                                  <td style={{ ...td, textAlign: 'right' }}>
                                    {modalAdicional.estado === 'abierto' && (
                                      <button title="Cómputo" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: computoAdicLinea?.id === linea.id ? 'var(--accent2)' : 'var(--muted)' }}
                                        onClick={() => { setComputoAdicLinea(computoAdicLinea?.id === linea.id ? null : linea); setLineaSeleccionadaAdic(null); }}>∑</button>
                                    )}
                                  </td>
                                  <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ejec)' }}>{fmt(linea.total_ejecucion)}</td>
                                  <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--accent2)', fontWeight: 600 }}>{fmt(linea.precio_venta_con_iva)}</td>
                                  <td style={td}>
                                    {modalAdicional.estado === 'abierto' && (
                                      <button onClick={() => eliminarLineaAdicional(linea.id)}
                                        style={{ background: 'none', border: 'none', color: 'var(--border2)', fontSize: 14, cursor: 'pointer' }}
                                        onMouseEnter={e => e.currentTarget.style.color = 'var(--danger)'}
                                        onMouseLeave={e => e.currentTarget.style.color = 'var(--border2)'}>×</button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(167,139,250,0.05)', flexShrink: 0 }}>
                    <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.8 }}>Total adicional c/IVA</span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 18, fontWeight: 700, color: 'var(--accent2)' }}>{fmt(modalAdicional.totales?.total_precio_con_iva || modalAdicional.total_precio_con_iva)}</span>
                  </div>
                </div>

                {/* Panel análisis - overlay */}
                {lineaSeleccionadaAdic && !computoAdicLinea && (
                  <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(420px, 60vw)', background: 'var(--surface)', borderLeft: '1px solid var(--border)', zIndex: 10, overflow: 'hidden', boxShadow: '-4px 0 16px rgba(0,0,0,0.2)' }}>
                    <PanelAnalisis
                      presupuestoId={modalAdicional.id}
                      linea={lineaSeleccionadaAdic}
                      onClose={() => setLineaSeleccionadaAdic(null)}
                      onCostoChange={() => refreshModalAdicional(modalAdicional.id)}
                    />
                  </div>
                )}

                {/* Panel cómputo - overlay */}
                {computoAdicLinea && (
                  <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(420px, 60vw)', background: 'var(--surface)', borderLeft: '1px solid var(--border)', zIndex: 10, overflow: 'hidden', boxShadow: '-4px 0 16px rgba(0,0,0,0.2)' }}>
                    <PanelComputo
                      presupuestoId={modalAdicional.id}
                      linea={computoAdicLinea}
                      onClose={() => setComputoAdicLinea(null)}
                      onCantidadChange={async (lid, cant) => {
                        await handleCantidadAdicional(lid, cant);
                        setComputoAdicLinea(null);
                      }}
                    />
                  </div>
                )}
              </div>

              {showLibreAdic && (
                <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}
                  onClick={() => setShowLibreAdic(false)}>
                  <div className="modal" onClick={e => e.stopPropagation()} style={{ width: 'min(400px, 90vw)' }}>
                    <h2>Ítem libre — Adicional</h2>
                    <div className="form-group">
                      <label>Descripción *</label>
                      <input className="input" value={itemLibreAdic.nombre_libre} onChange={e => setItemLibreAdic(p => ({ ...p, nombre_libre: e.target.value }))} placeholder="Ej: Trabajo adicional" />
                    </div>
                    <div style={{ display: 'flex', gap: 12 }}>
                      <div className="form-group" style={{ flex: 1 }}>
                        <label>Unidad</label>
                        <input className="input" value={itemLibreAdic.unidad_libre} onChange={e => setItemLibreAdic(p => ({ ...p, unidad_libre: e.target.value }))} />
                      </div>
                      <div className="form-group" style={{ flex: 1 }}>
                        <label>Cantidad</label>
                        <input className="input input-mono" type="number" min="0" step="0.01" value={itemLibreAdic.cantidad} onChange={e => setItemLibreAdic(p => ({ ...p, cantidad: e.target.value }))} />
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Costo directo *</label>
                      <input className="input input-mono" type="number" min="0" value={itemLibreAdic.costo_directo_libre} onChange={e => setItemLibreAdic(p => ({ ...p, costo_directo_libre: e.target.value }))} placeholder="0" />
                    </div>
                    <div className="modal-actions">
                      <button className="btn btn-secondary" onClick={() => setShowLibreAdic(false)}>Cancelar</button>
                      <button className="btn btn-primary" onClick={agregarLibreAlAdicional}>Agregar</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <BarraDeshacer mensaje={avisoUndo} onDeshacer={hacerDeshacer} onCerrar={() => setAvisoUndo('')} />

      <PrintPresupuesto data={data} modo={printMode} />
    </>
  );
}

const th = { padding: '8px 12px', textAlign: 'left', fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--muted)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' };
const td = { padding: '8px 12px', verticalAlign: 'middle' };
