const STORAGE_KEY_API = "agenda_2027_api_url";

const LISTA_ANTECEDENTES = [
  { key: "alergias", label: "Alergias" },
  { key: "reumaticas", label: "Reumáticas" },
  { key: "cardiovasculares", label: "Cardiovasculares" },
  { key: "convulsiones", label: "Convulsiones" },
  { key: "diabetes", label: "Diabetes" },
  { key: "hepatitis", label: "Hepatitis" },
  { key: "enf_venereas", label: "Enf. Venéreas" },
  { key: "enf_respiratorias", label: "Enf. Respiratorias" },
  { key: "enf_renales", label: "Enf. Renales" },
  { key: "embarazo", label: "Embarazo" },
  { key: "fuma", label: "Fuma" },
  { key: "presion_arterial", label: "Presión arterial" },
  { key: "hemorragias", label: "Hemorragias" },
  { key: "medicamentos", label: "Medicamentos" },
  { key: "otras_enfermedades", label: "Otras enfermedades" },
];

const CUADRANTES = {
  "q-18-11": { dientes: [18, 17, 16, 15, 14, 13, 12, 11], numArriba: true },
  "q-21-28": { dientes: [21, 22, 23, 24, 25, 26, 27, 28], numArriba: true },
  "q-48-41": { dientes: [48, 47, 46, 45, 44, 43, 42, 41], numArriba: false },
  "q-31-38": { dientes: [31, 32, 33, 34, 35, 36, 37, 38], numArriba: false },
  "q-55-51": { dientes: [55, 54, 53, 52, 51], numArriba: true },
  "q-61-65": { dientes: [61, 62, 63, 64, 65], numArriba: true },
  "q-85-81": { dientes: [85, 84, 83, 82, 81], numArriba: false },
  "q-71-75": { dientes: [71, 72, 73, 74, 75], numArriba: false },
};

const NOMBRES_CARAS = {
  top: "Vestibular / Superior",
  bottom: "Lingual / Inferior",
  left: "Izquierda",
  right: "Derecha",
  center: "Oclusal / Incisal",
};

const NOMBRES_PRACTICAS = {
  endodoncia: "Endodoncia (TC)",
  implante: "Implante / Perno",
  corona: "Corona",
  sellador: "Sellador (S)",
  extraccion: "Extracción / Ausente",
};

let estadoSeleccionado = "realizado"; // "realizado" (rojo) | "pendiente" (azul) | "borrar"
let herramientaSeleccionada = "cara";   // "cara" | "endodoncia" | "implante" | "corona" | "sellador" | "extraccion"
let estadoOdontograma = {};           // { "18": { caras: { top: "realizado" }, pieza: { tipo: "corona", estado: "pendiente" } } }

function escapeHtml(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getApiUrl() {
  return localStorage.getItem(STORAGE_KEY_API) || "https://agenda-odontologia.onrender.com";
}

function setApiUrl(url) {
  const limpia = url.trim().replace(/\/+$/, "");
  localStorage.setItem(STORAGE_KEY_API, limpia);
  document.getElementById("apiUrlInput").value = limpia;
}

function mostrarEstadoHC(texto, esError = false) {
  const el = document.getElementById("mensajeEstadoHC");
  el.textContent = texto;
  el.style.color = esError ? "#dc2626" : "#15803d";
}

function calcularEdad(fechaNacStr) {
  if (!fechaNacStr) return "";
  const [anio, mes, dia] = fechaNacStr.split("-").map(Number);
  if (!anio || !mes || !dia) return "";
  const hoy = new Date();
  let edad = hoy.getFullYear() - anio;
  const difMes = hoy.getMonth() + 1 - mes;
  if (difMes < 0 || (difMes === 0 && hoy.getDate() < dia)) {
    edad--;
  }
  return edad >= 0 ? `${edad} años` : "";
}

function actualizarCamposCoberturaHC() {
  const esParticular = document.getElementById("hc_cobertura").value === "particular";
  document.getElementById("hc_wrap_obra").style.display = esParticular ? "none" : "block";
  document.getElementById("hc_wrap_afiliado").style.display = esParticular ? "none" : "block";
}

/* 2da sección: renderizar antecedentes médicos */
function renderizarAntecedentes() {
  const contenedor = document.getElementById("gridAntecedentes");
  contenedor.innerHTML = LISTA_ANTECEDENTES.map((item) => `
    <div class="ant-item" data-key="${item.key}">
      <span class="ant-title">${item.label}</span>
      <div class="ant-radios">
        <label>
          <input type="radio" name="ant_${item.key}" value="no" checked />
          No
        </label>
        <label>
          <input type="radio" name="ant_${item.key}" value="si" />
          Sí
        </label>
      </div>
      <input
        type="text"
        id="det_${item.key}"
        class="ant-detalle"
        placeholder="Especificar ${item.label.toLowerCase()}..."
      />
    </div>
  `).join("");

  contenedor.querySelectorAll('input[type="radio"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      const key = e.target.name.replace("ant_", "");
      const inputDetalle = document.getElementById(`det_${key}`);
      if (e.target.value === "si") {
        inputDetalle.classList.add("visible");
        inputDetalle.focus();
      } else {
        inputDetalle.classList.remove("visible");
        inputDetalle.value = "";
      }
    });
  });
}

function obtenerAntecedentesForm() {
  const resultado = {};
  for (const item of LISTA_ANTECEDENTES) {
    const marcado = document.querySelector(`input[name="ant_${item.key}"]:checked`);
    const esSi = marcado && marcado.value === "si";
    const detalle = document.getElementById(`det_${item.key}`).value.trim();
    resultado[item.key] = {
      tiene: esSi,
      detalle: esSi ? detalle : "",
    };
  }
  return resultado;
}

function cargarAntecedentesEnForm(antecedentes = {}) {
  for (const item of LISTA_ANTECEDENTES) {
    const dato = antecedentes[item.key] || { tiene: false, detalle: "" };
    const valorRadio = dato.tiene ? "si" : "no";
    const radio = document.querySelector(`input[name="ant_${item.key}"][value="${valorRadio}"]`);
    if (radio) radio.checked = true;

    const inputDetalle = document.getElementById(`det_${item.key}`);
    if (dato.tiene) {
      inputDetalle.classList.add("visible");
      inputDetalle.value = dato.detalle || "";
    } else {
      inputDetalle.classList.remove("visible");
      inputDetalle.value = "";
    }
  }
}

/* 3ra sección: Odontograma */
function crearSvgDiente(numero) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 40 40");
  svg.classList.add("tooth-svg");
  svg.dataset.diente = String(numero);

  const caras = [
    { name: "top", tag: "polygon", attrs: { points: "1,1 39,1 29,11 11,11" } },
    { name: "bottom", tag: "polygon", attrs: { points: "11,29 29,29 39,39 1,39" } },
    { name: "left", tag: "polygon", attrs: { points: "1,1 11,11 11,29 1,39" } },
    { name: "right", tag: "polygon", attrs: { points: "29,11 39,1 39,39 29,29" } },
    { name: "center", tag: "circle", attrs: { cx: "20", cy: "20", r: "8.5" } },
  ];

  for (const c of caras) {
    const el = document.createElementNS(ns, c.tag);
    for (const [k, v] of Object.entries(c.attrs)) {
      el.setAttribute(k, v);
    }
    el.classList.add("tooth-face");
    el.dataset.cara = c.name;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      aplicarAccionOdontograma(String(numero), c.name);
    });
    svg.appendChild(el);
  }

  return svg;
}

function renderizarOdontogramaBase() {
  for (const [quadId, config] of Object.entries(CUADRANTES)) {
    const contenedor = document.getElementById(quadId);
    contenedor.innerHTML = "";
    for (const num of config.dientes) {
      const unit = document.createElement("div");
      unit.className = "tooth-unit";

      const label = document.createElement("span");
      label.className = "tooth-number";
      label.textContent = num;

      const svg = crearSvgDiente(num);

      if (config.numArriba) {
        unit.appendChild(label);
        unit.appendChild(svg);
      } else {
        unit.appendChild(svg);
        unit.appendChild(label);
      }
      contenedor.appendChild(unit);
    }
  }
}

function aplicarAccionOdontograma(diente, cara) {
  if (!estadoOdontograma[diente]) {
    estadoOdontograma[diente] = { caras: {}, pieza: null };
  }

  if (estadoSeleccionado === "borrar") {
    if (herramientaSeleccionada === "cara") {
      delete estadoOdontograma[diente].caras[cara];
    } else {
      estadoOdontograma[diente].pieza = null;
    }
  } else if (herramientaSeleccionada === "cara") {
    estadoOdontograma[diente].caras[cara] = estadoSeleccionado;
  } else {
    estadoOdontograma[diente].pieza = {
      tipo: herramientaSeleccionada,
      estado: estadoSeleccionado,
    };
  }

  // Limpiar entrada vacía si no quedó nada
  const tieneCaras = Object.keys(estadoOdontograma[diente].caras).length > 0;
  if (!tieneCaras && !estadoOdontograma[diente].pieza) {
    delete estadoOdontograma[diente];
  }

  refrescarVisualOdontograma();
}

function refrescarVisualOdontograma() {
  const ns = "http://www.w3.org/2000/svg";

  document.querySelectorAll(".tooth-svg").forEach((svg) => {
    const diente = svg.dataset.diente;
    const data = estadoOdontograma[diente];

    // Reset caras
    svg.querySelectorAll(".tooth-face").forEach((faceEl) => {
      faceEl.classList.remove("face-realizado", "face-pendiente");
      const estadoCara = data?.caras?.[faceEl.dataset.cara];
      if (estadoCara === "realizado") faceEl.classList.add("face-realizado");
      if (estadoCara === "pendiente") faceEl.classList.add("face-pendiente");
    });

    // Eliminar marca de pieza previa
    svg.querySelectorAll(".tooth-overlay").forEach((el) => el.remove());

    if (data?.pieza) {
      const { tipo, estado } = data.pieza;
      const color = estado === "realizado" ? "#b91c1c" : "#1d4ed8";

      if (tipo === "extraccion") {
        const l1 = document.createElementNS(ns, "line");
        l1.setAttribute("x1", "3"); l1.setAttribute("y1", "3");
        l1.setAttribute("x2", "37"); l1.setAttribute("y2", "37");
        l1.setAttribute("stroke", color); l1.setAttribute("stroke-width", "3.5");
        l1.classList.add("tooth-overlay");

        const l2 = document.createElementNS(ns, "line");
        l2.setAttribute("x1", "37"); l2.setAttribute("y1", "3");
        l2.setAttribute("x2", "3"); l2.setAttribute("y2", "37");
        l2.setAttribute("stroke", color); l2.setAttribute("stroke-width", "3.5");
        l2.classList.add("tooth-overlay");

        svg.appendChild(l1);
        svg.appendChild(l2);
      } else if (tipo === "corona") {
        const rect = document.createElementNS(ns, "rect");
        rect.setAttribute("x", "2.5"); rect.setAttribute("y", "2.5");
        rect.setAttribute("width", "35"); rect.setAttribute("height", "35");
        rect.setAttribute("rx", "6");
        rect.setAttribute("fill", "none");
        rect.setAttribute("stroke", color);
        rect.setAttribute("stroke-width", "3.5");
        rect.classList.add("tooth-overlay");
        svg.appendChild(rect);
      } else {
        const siglas = { endodoncia: "TC", implante: "IMP", sellador: "S" };
        const txt = document.createElementNS(ns, "text");
        txt.setAttribute("x", "20");
        txt.setAttribute("y", "21");
        txt.textContent = siglas[tipo] || "•";
        txt.classList.add("tooth-overlay", "tooth-overlay-text");
        txt.classList.add(estado === "realizado" ? "overlay-realizado" : "overlay-pendiente");
        if (tipo === "implante") txt.setAttribute("font-size", "15");
        svg.appendChild(txt);
      }
    }
  });

  actualizarResumenOdontograma();
}

function actualizarResumenOdontograma() {
  const ul = document.getElementById("listaPracticasOdonto");
  const dientesOrdenados = Object.keys(estadoOdontograma).sort((a, b) => Number(a) - Number(b));

  if (dientesOrdenados.length === 0) {
    ul.innerHTML = "<li>Sin prácticas marcadas todavía.</li>";
    return;
  }

  const items = [];
  for (const diente of dientesOrdenados) {
    const info = estadoOdontograma[diente];
    if (info.pieza) {
      const clase = info.pieza.estado === "realizado" ? "tag-rojo" : "tag-azul";
      const textoEst = info.pieza.estado === "realizado" ? "Realizado" : "A realizar";
      items.push(
        `<li><strong>Pieza ${diente}:</strong> ${NOMBRES_PRACTICAS[info.pieza.tipo] || info.pieza.tipo} — <span class="${clase}">${textoEst}</span></li>`
      );
    }
    for (const [cara, est] of Object.entries(info.caras || {})) {
      const clase = est === "realizado" ? "tag-rojo" : "tag-azul";
      const textoEst = est === "realizado" ? "Realizado" : "A realizar";
      items.push(
        `<li><strong>Pieza ${diente} (${NOMBRES_CARAS[cara]}):</strong> Obturación/Restauración — <span class="${clase}">${textoEst}</span></li>`
      );
    }
  }
  ul.innerHTML = items.join("");
}

/* Carga de catálogos y pacientes */
async function cargarObrasSocialesHC() {
  const res = await fetch(`${getApiUrl()}/catalogos`);
  if (!res.ok) return;
  const data = await res.json();
  const select = document.getElementById("hc_obra_social_id");
  select.innerHTML = "";
  for (const o of data.obras_sociales || []) {
    if (o.nombre.toLowerCase() === "particular") continue;
    const opt = document.createElement("option");
    opt.value = o.id;
    opt.textContent = o.nombre;
    select.appendChild(opt);
  }
}

async function cargarListaPacientes(filtro = "") {
  const url = filtro
    ? `${getApiUrl()}/historias-clinicas?q=${encodeURIComponent(filtro)}`
    : `${getApiUrl()}/historias-clinicas`;
  const res = await fetch(url);
  if (!res.ok) return;
  const data = await res.json();
  const select = document.getElementById("selectorPacientes");
  select.innerHTML = `<option value="">-- Seleccionar paciente (${(data.historias || []).length}) --</option>`;
  for (const h of data.historias || []) {
    const opt = document.createElement("option");
    opt.value = h.id;
    opt.textContent = `${h.paciente_nombre} (DNI: ${h.dni})`;
    select.appendChild(opt);
  }
}

function limpiarFormularioHC() {
  document.getElementById("formHistoriaClinica").reset();
  document.getElementById("hc_edad").value = "";
  actualizarCamposCoberturaHC();
  cargarAntecedentesEnForm({});
  estadoOdontograma = {};
  refrescarVisualOdontograma();
  mostrarEstadoHC("");
  cargarContabilidadPaciente(null);

}

function rellenarFormularioHC(hc) {
  document.getElementById("hc_nombre").value = hc.paciente_nombre || "";
  document.getElementById("hc_dni").value = hc.dni || "";
  document.getElementById("hc_fecha_nac").value = hc.fecha_nacimiento || "";
  document.getElementById("hc_edad").value = calcularEdad(hc.fecha_nacimiento);
  document.getElementById("hc_domicilio").value = hc.domicilio || "";
  document.getElementById("hc_telefono").value = hc.telefono || "";
  document.getElementById("hc_cobertura").value = hc.es_particular ? "particular" : "obra_social";
  actualizarCamposCoberturaHC();
  


  if (!hc.es_particular && hc.obra_social_id) {
    document.getElementById("hc_obra_social_id").value = hc.obra_social_id;
  }
  document.getElementById("hc_nro_afiliado").value = hc.numero_afiliado || "";

  cargarAntecedentesEnForm(hc.antecedentes || {});
  estadoOdontograma = hc.odontograma || {};
  refrescarVisualOdontograma();
  cargarContabilidadPaciente(hc.id);
}

/* Eventos */
document.getElementById("hc_fecha_nac").addEventListener("change", (e) => {
  document.getElementById("hc_edad").value = calcularEdad(e.target.value);
});

document.getElementById("hc_cobertura").addEventListener("change", actualizarCamposCoberturaHC);

document.querySelectorAll(".mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    estadoSeleccionado = btn.dataset.estado;
  });
});

document.querySelectorAll("#herramientasOdonto .tool-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#herramientasOdonto .tool-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    herramientaSeleccionada = btn.dataset.tool;
  });
});

document.getElementById("btnLimpiarOdontograma").addEventListener("click", () => {
  if (!window.confirm("¿Limpiar todas las marcas del odontograma?")) return;
  estadoOdontograma = {};
  refrescarVisualOdontograma();
});

document.getElementById("btnNuevaFicha").addEventListener("click", () => {
  document.getElementById("selectorPacientes").value = "";
  limpiarFormularioHC();
  mostrarEstadoHC("Ficha nueva lista para completar.");
});

document.getElementById("btnBuscarPaciente").addEventListener("click", () => {
  const q = document.getElementById("busquedaPaciente").value;
  cargarListaPacientes(q);
});

document.getElementById("selectorPacientes").addEventListener("change", async (e) => {
  const id = e.target.value;
  if (!id) return;
  const res = await fetch(`${getApiUrl()}/historias-clinicas/${id}`);
  if (res.ok) {
    const data = await res.json();
    rellenarFormularioHC(data.historia);
    mostrarEstadoHC(`Ficha de ${data.historia.paciente_nombre} cargada.`);
  }
});

document.getElementById("btnGuardarApi").addEventListener("click", async () => {
  setApiUrl(document.getElementById("apiUrlInput").value);
  await cargarObrasSocialesHC();
  await cargarListaPacientes();
  mostrarEstadoHC("Conectado.");
});

document.getElementById("formHistoriaClinica").addEventListener("submit", async (e) => {
  e.preventDefault();
  mostrarEstadoHC("Guardando historia clínica...");

  const esParticular = document.getElementById("hc_cobertura").value === "particular";
  const payload = {
    paciente_nombre: document.getElementById("hc_nombre").value.trim(),
    dni: document.getElementById("hc_dni").value.trim(),
    fecha_nacimiento: document.getElementById("hc_fecha_nac").value || null,
    domicilio: document.getElementById("hc_domicilio").value.trim() || null,
    telefono: document.getElementById("hc_telefono").value.trim() || null,
    es_particular: esParticular,
    obra_social_id: esParticular ? null : (Number(document.getElementById("hc_obra_social_id").value) || null),
    numero_afiliado: esParticular ? null : (document.getElementById("hc_nro_afiliado").value.trim() || null),
    antecedentes: obtenerAntecedentesForm(),
    odontograma: estadoOdontograma,
  };

  try {
    const res = await fetch(`${getApiUrl()}/historias-clinicas`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      mostrarEstadoHC(data.detail || "No se pudo guardar la historia clínica.", true);
      return;
    }
    mostrarEstadoHC(data.mensaje || "Historia clínica guardada correctamente.");
    await cargarListaPacientes();
    if (data.historia?.id) {
      historiaActualId = data.historia.id;
      await cargarContabilidadPaciente(historiaActualId);
    }

  } catch (err) {
    mostrarEstadoHC("Error de conexión al guardar la historia clínica.", true);
  }
});

document.getElementById("btnAgregarMovimiento").addEventListener("click", async () => {
  if (!historiaActualId) {
    mostrarEstadoContabilidad("Primero guardá la historia clínica del paciente para habilitar su cuenta corriente.", true);
    return;
  }

  const fecha = document.getElementById("conta_fecha").value;
  const practica_realizada = document.getElementById("conta_practica").value.trim();
  const haber = parseFloat(document.getElementById("conta_haber").value || "0") || 0;
  const debe = parseFloat(document.getElementById("conta_debe").value || "0") || 0;
  const es_historico = Boolean(document.getElementById("conta_es_historico")?.checked);

  if (!fecha || !practica_realizada) {
    mostrarEstadoContabilidad("Completá la fecha y la práctica realizada.", true);
    return;
  }

  if (haber < 0 || debe < 0 || (haber === 0 && debe === 0)) {
    mostrarEstadoContabilidad("Ingresá un monto mayor a 0 en Haber o en Debe.", true);
    return;
  }

  mostrarEstadoContabilidad("Guardando movimiento...");

  const payload = {
    fecha,
    practica_realizada,
    haber,
    debe,
    es_historico,
  };

  try {
    const res = await fetch(`${getApiUrl()}/historias-clinicas/${historiaActualId}/contabilidad`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    let data = {};
    try {
      data = await res.json();
    } catch (_) {
      data = {};
    }

    if (!res.ok) {
      mostrarEstadoContabilidad(data.detail || `Error al guardar (HTTP ${res.status}).`, true);
      return;
    }

    document.getElementById("conta_practica").value = "";
    document.getElementById("conta_haber").value = "";
    document.getElementById("conta_debe").value = "";
    const chkHist = document.getElementById("conta_es_historico");
    if (chkHist) chkHist.checked = false;

    mostrarEstadoContabilidad("Movimiento agregado correctamente.");
    await cargarContabilidadPaciente(historiaActualId);
  } catch (err) {
    mostrarEstadoContabilidad("Error de conexión al guardar el movimiento.", true);
  }
});


(async function iniciarHC() {
  setApiUrl(getApiUrl());
  actualizarCamposCoberturaHC();
  renderizarAntecedentes();
  renderizarOdontogramaBase();
  refrescarVisualOdontograma();

  try {
    await cargarObrasSocialesHC();
    await cargarListaPacientes();
    const paramsUrl = new URLSearchParams(window.location.search);
    const nombreParam = (paramsUrl.get("nombre") || "").trim();
    const telefonoParam = (paramsUrl.get("telefono") || "").trim();

    if (nombreParam) {
      const resBuscar = await fetch(`${getApiUrl()}/historias-clinicas?q=${encodeURIComponent(nombreParam)}`);
      const dataBuscar = resBuscar.ok ? await resBuscar.json() : { historias: [] };
      const coincidencia = (dataBuscar.historias || []).find(
        (h) => String(h.paciente_nombre || "").trim().toLowerCase() === nombreParam.toLowerCase()
      );

      if (coincidencia) {
        document.getElementById("selectorPacientes").value = coincidencia.id;
        rellenarFormularioHC(coincidencia);
        mostrarEstadoHC(`Historia clínica de ${coincidencia.paciente_nombre} cargada.`);
      } else {
        document.getElementById("hc_nombre").value = nombreParam;
        if (telefonoParam) {
          document.getElementById("hc_telefono").value = telefonoParam;
        }
        mostrarEstadoHC(`Nueva ficha iniciada para ${nombreParam}. Completá DNI y datos faltantes.`);
      }
    }
  } catch (err) {
    mostrarEstadoHC("Verificá que el servidor esté conectado.", true);
  }
})();

let historiaActualId = null;

function formatearMoneda(valor) {
  const num = Number(valor || 0);
  return num.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
  });
}

function mostrarEstadoContabilidad(texto, esError = false) {
  const el = document.getElementById("mensajeContabilidad");
  if (!el) return;
  el.textContent = texto;
  el.style.color = esError ? "#dc2626" : "#15803d";
}

function renderizarTablaContabilidad(movimientos) {
  const tbody = document.getElementById("tbodyContabilidadPaciente");
  const saldoEl = document.getElementById("saldoActualPaciente");
  if (!tbody) return;

  if (!Array.isArray(movimientos) || movimientos.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-msg">Sin movimientos contables registrados para este paciente.</td>
      </tr>
    `;
    if (saldoEl) saldoEl.textContent = "$ 0,00";
    return;
  }

  let saldoAcumulado = 0;

  tbody.innerHTML = movimientos
    .map((m) => {
      const haber = Number(m.haber || 0);
      const debe = Number(m.debe || 0);
      const esHist = Boolean(m.es_historico);

      if (!esHist) {
        saldoAcumulado += haber - debe;
      }

      const etiquetaHist = esHist
        ? ` <span class="badge-egreso">Histórico</span>`
        : "";

      const botonActivar = esHist
        ? `<button type="button" class="btn-hc btn-activar-mov-pac" data-id="${m.id}">Activar 2027</button>`
        : "";

      const botonBorrar = `<button type="button" class="btn-danger btn-borrar-mov" data-id="${m.id}">Quitar</button>`;

      return `
        <tr>
          <td>${escapeHtml(m.fecha || "")}</td>
          <td>${escapeHtml(m.practica_realizada || "")}${etiquetaHist}</td>
          <td>${haber ? `$ ${haber.toFixed(2)}` : "-"}</td>
          <td>${debe ? `$ ${debe.toFixed(2)}` : "-"}</td>
          <td>$ ${saldoAcumulado.toFixed(2)}</td>
          <td class="acciones-fila">${botonActivar} ${botonBorrar}</td>
        </tr>
      `;
    })
    .join("");

  if (saldoEl) {
    saldoEl.textContent = `$ ${saldoAcumulado.toFixed(2)}`;
  }

  tbody.querySelectorAll(".btn-activar-mov-pac").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const movId = btn.getAttribute("data-id");
      if (!movId) return;

      const res = await fetch(`${getApiUrl()}/contabilidad/${movId}/activar-2027`, {
        method: "PATCH",
      });

      if (res.ok) {
        mostrarEstadoContabilidad("Movimiento activado para 2027.");
        await cargarContabilidadPaciente(historiaActualId);
      } else {
        mostrarEstadoContabilidad("No se pudo activar el movimiento.", true);
      }
    });
  });

  tbody.querySelectorAll(".btn-borrar-mov").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const movId = btn.getAttribute("data-id");
      if (!movId) return;

      const res = await fetch(`${getApiUrl()}/contabilidad/${movId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        mostrarEstadoContabilidad("Movimiento eliminado.");
        await cargarContabilidadPaciente(historiaActualId);
      } else {
        mostrarEstadoContabilidad("No se pudo eliminar el movimiento.", true);
      }
    });
  });
}

  totalEl.textContent = formatearMoneda(saldoAcumulado);

  tbody.querySelectorAll(".btn-activar-mov-pac").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const movId = btn.getAttribute("data-id");
      const res = await fetch(`${getApiUrl()}/contabilidad/${movId}/activar`, {
        method: "PATCH",
      });
      if (res.ok) {
        mostrarEstadoContabilidad("Movimiento activado en la cuenta corriente.");
        await cargarContabilidadPaciente(historiaActualId);
      } else {
        mostrarEstadoContabilidad("No se pudo activar el movimiento.", true);
      }
    });
  });
}

async function cargarContabilidadPaciente(hcId) {
  historiaActualId = hcId || null;
  const subtitulo = document.getElementById("subtituloContabilidad");

  if (!historiaActualId) {
    subtitulo.textContent = "Guardá primero la historia clínica del paciente para registrar movimientos contables.";
    renderizarTablaContabilidad([]);
    return;
  }

  subtitulo.textContent = "Cuenta corriente del paciente (Haber − Debe = Saldo acumulado).";
  const res = await fetch(`${getApiUrl()}/historias-clinicas/${historiaActualId}/contabilidad`);
  if (!res.ok) {
    mostrarEstadoContabilidad("No se pudo cargar la contabilidad del paciente.", true);
    return;
  }
  const data = await res.json();
  renderizarTablaContabilidad(data.movimientos || []);
}


