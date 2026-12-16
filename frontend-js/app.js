const STORAGE_KEY_API = "agenda_2027_api_url";

// Horarios de atención 2027 (0=Dom, 1=Lun, 2=Mar, 3=Mié, 4=Jue, 5=Vie, 6=Sáb)
const HORARIOS_ATENCION = {
  1: { nombre: "Lunes", inicio: "07:30", fin: "12:00" },
  2: { nombre: "Martes", inicio: "15:00", fin: "20:00" },
  3: { nombre: "Miércoles", inicio: "07:30", fin: "12:00" },
  4: { nombre: "Jueves", inicio: "15:00", fin: "20:00" },
  5: { nombre: "Viernes", inicio: "16:00", fin: "20:00" },
};

let feriados2027 = new Map();

function obtenerFeriadoDeFecha(fecha) {
  return feriados2027.get(fecha) || null;
}

function getApiUrl() {
  return localStorage.getItem(STORAGE_KEY_API) || "http://127.0.0.1:8000";
}

function setApiUrl(url) {
  const limpia = url.trim().replace(/\/+$/, "");
  localStorage.setItem(STORAGE_KEY_API, limpia);
  const inputApi = document.getElementById("apiUrlInput");
  if (inputApi) inputApi.value = limpia;
}

function mostrarEstado(texto, esError = false) {
  const el = document.getElementById("mensajeEstado");
  if (!el) return;
  el.textContent = texto;
  el.style.color = esError ? "#dc2626" : "#15803d";
}

function escapeHtml(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function aMinutos(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function aHoraTexto(minutos) {
  const h = String(Math.floor(minutos / 60)).padStart(2, "0");
  const m = String(minutos % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function formatearFechaISO(fechaObj) {
  const y = fechaObj.getFullYear();
  const m = String(fechaObj.getMonth() + 1).padStart(2, "0");
  const d = String(fechaObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function obtenerFechaInicial2027() {
  const hoy = new Date();
  const anioMin = 2027;
  const anioMax = 2027;

  let candidata;
  if (hoy.getFullYear() < anioMin) {
    candidata = new Date(anioMin, 0, 1);
  } else if (hoy.getFullYear() > anioMax) {
    candidata = new Date(anioMax, 11, 31);
  } else {
    candidata = new Date(anioMax, hoy.getMonth(), hoy.getDate());
  }

  const limiteFin2027 = new Date(anioMax, 11, 31);
  while (candidata <= limiteFin2027 && !HORARIOS_ATENCION[candidata.getDay()]) {
    candidata.setDate(candidata.getDate() + 1);
  }

  return formatearFechaISO(candidata);
}

function generarBloques(inicio, fin, paso = 30) {
  const bloques = [];
  for (let min = aMinutos(inicio); min + paso <= aMinutos(fin); min += paso) {
    bloques.push(aHoraTexto(min));
  }
  return bloques;
}

function actualizarCamposCobertura() {
  const tipo = document.getElementById("coberturaTipo").value;
  const esParticular = tipo === "particular";
  document.getElementById("campoObraSocial").style.display = esParticular ? "none" : "block";
  document.getElementById("campoAfiliado").style.display = esParticular ? "none" : "block";
}

async function cargarFeriados() {
  const tbody = document.getElementById("listaFeriados");
  try {
    const res = await fetch(`${getApiUrl()}/feriados`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.detail || `Error ${res.status} al cargar feriados.`);
    }

    const lista = data.feriados || [];
    feriados2027 = new Map();
    for (const f of lista) {
      feriados2027.set(f.fecha, f.descripcion || "Feriado");
    }

    if (!tbody) return;

    if (lista.length === 0) {
      tbody.innerHTML = `<tr><td colspan="3">No hay feriados cargados para 2027.</td></tr>`;
      return;
    }

    tbody.innerHTML = lista.map((f) => `
      <tr>
        <td><strong>${escapeHtml(f.fecha)}</strong></td>
        <td>${escapeHtml(f.descripcion || "Feriado")}</td>
        <td>
          <button
            type="button"
            class="btn-danger btn-quitar-feriado"
            data-id="${f.id}"
            data-fecha="${escapeHtml(f.fecha)}"
          >
            Quitar
          </button>
        </td>
      </tr>
    `).join("");

    tbody.querySelectorAll(".btn-quitar-feriado").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        const fechaF = btn.getAttribute("data-fecha");
        if (!window.confirm(`¿Quitar el feriado del ${fechaF}?`)) return;

        const delRes = await fetch(`${getApiUrl()}/feriados/${id}`, { method: "DELETE" });
        if (delRes.ok) {
          mostrarEstado("Feriado eliminado.");
          await cargarFeriados();
          const fechaActual = document.getElementById("fecha").value;
          await renderizarDisponibilidadDia(fechaActual);
        } else {
          mostrarEstado("No se pudo eliminar el feriado.", true);
        }
      });
    });
  } catch (err) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="3">No disponible (${escapeHtml(err.message)})</td></tr>`;
    }
    throw err;
  }
}

async function renderizarDisponibilidadDia(fecha) {
  const grilla = document.getElementById("grillaHorarios");
  const info = document.getElementById("infoHorarioDia");

  if (!fecha) {
    info.textContent = "Seleccioná una fecha para ver disponibilidad.";
    grilla.innerHTML = "";
    return;
  }

  const [anio, mes, dia] = fecha.split("-").map(Number);
  const diaSemana = new Date(anio, mes - 1, dia).getDay();
  const franja = HORARIOS_ATENCION[diaSemana];

  if (!franja) {
    info.textContent = `El ${fecha} es fin de semana: el consultorio no atiende.`;
    grilla.innerHTML = "";
    return;
  }

  const descFeriado = obtenerFeriadoDeFecha(fecha);
  if (descFeriado) {
    info.textContent = `${franja.nombre} ${fecha} — FERIADO`;
    grilla.innerHTML = `<div class="aviso-feriado">Día marcado como feriado (${escapeHtml(descFeriado)}). No se pueden agendar turnos.</div>`;
    return;
  }

  info.textContent = `${franja.nombre} ${fecha} — Atención de ${franja.inicio} a ${franja.fin} hs`;

  const res = await fetch(`${getApiUrl()}/turnos?fecha=${encodeURIComponent(fecha)}`);
  const data = res.ok ? await res.json() : { turnos: [] };
  const ocupadosMap = new Map();

  for (const t of data.turnos || []) {
    const horaCorta = String(t.hora || "").slice(0, 5);
    ocupadosMap.set(horaCorta, t.paciente_nombre);
  }

  const bloques = generarBloques(franja.inicio, franja.fin, 30);
  const horaActualInput = document.getElementById("hora").value;

  grilla.innerHTML = bloques.map((hora) => {
    const paciente = ocupadosMap.get(hora);
    if (paciente) {
      return `
        <button type="button" class="slot-btn slot-ocupado" disabled title="Ocupado por ${escapeHtml(paciente)}">
          ${hora} hs — Ocupado
          <small>${escapeHtml(paciente)}</small>
        </button>
      `;
    }
    const seleccionado = hora === horaActualInput ? " slot-seleccionado" : "";
    return `
      <button type="button" class="slot-btn slot-libre${seleccionado}" data-hora="${hora}">
        ${hora} hs — Libre
      </button>
    `;
  }).join("");

  grilla.querySelectorAll(".slot-libre").forEach((btn) => {
    btn.addEventListener("click", () => {
      const horaElegida = btn.getAttribute("data-hora");
      document.getElementById("hora").value = horaElegida;
      grilla.querySelectorAll(".slot-libre").forEach((b) => b.classList.remove("slot-seleccionado"));
      btn.classList.add("slot-seleccionado");
      mostrarEstado(`Horario ${horaElegida} hs seleccionado.`);
    });
  });
}

async function cargarCatalogos() {
  const res = await fetch(`${getApiUrl()}/catalogos`);
  if (!res.ok) throw new Error("No se pudieron cargar los catálogos.");
  const data = await res.json();

  const selectMotivo = document.getElementById("motivo_id");
  selectMotivo.innerHTML = "";
  for (const m of data.motivos || []) {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.nombre;
    selectMotivo.appendChild(opt);
  }

  const selectObra = document.getElementById("obra_social_id");
  selectObra.innerHTML = "";
  for (const o of data.obras_sociales || []) {
    if (o.nombre.toLowerCase() === "particular") continue;
    const opt = document.createElement("option");
    opt.value = o.id;
    opt.textContent = o.nombre;
    selectObra.appendChild(opt);
  }
}

async function cancelarTurno(id, paciente, fecha, hora) {
  const confirmado = window.confirm(`¿Cancelar el turno de ${paciente} el ${fecha} a las ${hora} hs?`);
  if (!confirmado) return;

  mostrarEstado("Cancelando turno...");
  try {
    const res = await fetch(`${getApiUrl()}/turnos/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      mostrarEstado(data.detail || "No se pudo cancelar el turno.", true);
      return;
    }
    mostrarEstado("Turno cancelado y horario liberado.");
    const fechaForm = document.getElementById("fecha").value;
    const filtro = document.getElementById("filtroFecha").value;
    await renderizarDisponibilidadDia(fechaForm);
    await cargarTurnos(filtro);
  } catch (err) {
    mostrarEstado("Error de conexión al cancelar el turno.", true);
  }
}

async function cargarTurnos(fecha = "") {
  const url = fecha
    ? `${getApiUrl()}/turnos?fecha=${encodeURIComponent(fecha)}`
    : `${getApiUrl()}/turnos`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("No se pudieron cargar los turnos.");
  const data = await res.json();

  const tbody = document.getElementById("listaTurnos");
  const subtitulo = document.getElementById("subtituloTurnosDia");
  const turnos = [...(data.turnos || [])].sort((a, b) =>
    `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`)
  );

  subtitulo.textContent = fecha
    ? `Turnos ocupados el ${fecha} (${turnos.length})`
    : `Mostrando todos los turnos cargados (${turnos.length})`;

  if (turnos.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8">${fecha ? `No hay turnos agendados para el ${escapeHtml(fecha)}.` : "No hay turnos cargados para mostrar."}</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = turnos.map((t) => {
    const motivo = escapeHtml(t.motivos_consulta?.nombre || "Sin especificar");
    const horaCorta = escapeHtml(String(t.hora || "").slice(0, 5));
    const coberturaTexto = t.es_particular
      ? `<span class="badge-particular">Particular</span>`
      : `<span class="badge-obra">${escapeHtml(t.obras_sociales?.nombre || "Obra social")}</span>${t.numero_afiliado ? `<br /><small>Af.: ${escapeHtml(t.numero_afiliado)}</small>` : ""}`;

return `
      <tr>
        <td>${escapeHtml(t.fecha)}</td>
        <td><strong>${horaCorta} hs</strong></td>
        <td><strong>${escapeHtml(t.paciente_nombre)}</strong></td>
        <td>${motivo}</td>
        <td>${coberturaTexto}</td>
        <td>${escapeHtml(t.paciente_telefono || "-")}</td>
        <td>${escapeHtml(t.observaciones || "-")}</td>
        <td class="acciones-cell">
          <button
            type="button"
            class="btn-hc btn-abrir-hc"
            data-nombre="${escapeHtml(t.paciente_nombre)}"
            data-telefono="${escapeHtml(t.paciente_telefono || "")}"
          >
            Historia clínica
          </button>
          <button
            type="button"
            class="btn-danger btn-cancelar-turno"
            data-id="${t.id}"
            data-paciente="${escapeHtml(t.paciente_nombre)}"
            data-fecha="${escapeHtml(t.fecha)}"
            data-hora="${horaCorta}"
          >
            Cancelar
          </button>
        </td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll(".btn-cancelar-turno").forEach((btn) => {
    btn.addEventListener("click", () => {
      cancelarTurno(
        btn.getAttribute("data-id"),
        btn.getAttribute("data-paciente"),
        btn.getAttribute("data-fecha"),
        btn.getAttribute("data-hora")
      );
    });
  });

  tbody.querySelectorAll(".btn-abrir-hc").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nombre = btn.getAttribute("data-nombre") || "";
      const telefono = btn.getAttribute("data-telefono") || "";
      const params = new URLSearchParams({ nombre, telefono });
      window.location.href = `historia-clinica.html?${params.toString()}`;
    });
  });
}

document.getElementById("coberturaTipo").addEventListener("change", actualizarCamposCobertura);

document.getElementById("fecha").addEventListener("change", async (e) => {
  const fechaElegida = e.target.value;
  document.getElementById("filtroFecha").value = fechaElegida;
  try {
    await renderizarDisponibilidadDia(fechaElegida);
    await cargarTurnos(fechaElegida);
  } catch (err) {
    mostrarEstado(err.message, true);
  }
});

document.getElementById("btnGuardarApi").addEventListener("click", async () => {
  setApiUrl(document.getElementById("apiUrlInput").value);
  try {
    const fechaActual = document.getElementById("fecha").value;
    await cargarCatalogos();
    await renderizarDisponibilidadDia(fechaActual);
    await cargarTurnos(document.getElementById("filtroFecha").value);
    await cargarFeriados().catch(() => {});
    mostrarEstado("Conectado y actualizado.");
  } catch (err) {
    mostrarEstado(err.message, true);
  }
});

document.getElementById("formTurno").addEventListener("submit", async (e) => {
  e.preventDefault();
  mostrarEstado("Guardando turno...");

  const fechaElegida = document.getElementById("fecha").value;
  const esParticular = document.getElementById("coberturaTipo").value === "particular";
  const payload = {
    fecha: fechaElegida,
    hora: document.getElementById("hora").value,
    duracion_minutos: 30,
    paciente_nombre: document.getElementById("paciente_nombre").value.trim(),
    paciente_telefono: document.getElementById("paciente_telefono").value.trim() || null,
    motivo_id: Number(document.getElementById("motivo_id").value) || null,
    es_particular: esParticular,
    obra_social_id: esParticular ? null : (Number(document.getElementById("obra_social_id").value) || null),
    numero_afiliado: esParticular ? null : (document.getElementById("numero_afiliado").value.trim() || null),
    observaciones: document.getElementById("observaciones").value.trim() || null,
  };

  try {
    const feriadoActual = obtenerFeriadoDeFecha(fechaElegida);
    if (feriadoActual) {
      mostrarEstado(`No se puede agendar: el ${fechaElegida} es feriado (${feriadoActual}).`, true);
      return;
    }

    const res = await fetch(`${getApiUrl()}/turnos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      mostrarEstado(data.detail || "No se pudo agendar el turno.", true);
      return;
    }

    document.getElementById("paciente_nombre").value = "";
    document.getElementById("paciente_telefono").value = "";
    document.getElementById("numero_afiliado").value = "";
    document.getElementById("observaciones").value = "";
    mostrarEstado("Turno agendado correctamente.");

    document.getElementById("filtroFecha").value = fechaElegida;
    await renderizarDisponibilidadDia(fechaElegida);
    await cargarTurnos(fechaElegida);
  } catch (err) {
    mostrarEstado("Error de conexión con el servidor.", true);
  }
});

document.getElementById("btnFiltrar").addEventListener("click", () => {
  cargarTurnos(document.getElementById("filtroFecha").value).catch((e) => mostrarEstado(e.message, true));
});

document.getElementById("btnVerTodos").addEventListener("click", () => {
  document.getElementById("filtroFecha").value = "";
  cargarTurnos("").catch((e) => mostrarEstado(e.message, true));
});

document.getElementById("btnAgregarMotivo").addEventListener("click", async () => {
  const nombre = document.getElementById("nuevoMotivo").value.trim();
  if (!nombre) return;
  const res = await fetch(`${getApiUrl()}/catalogos/motivos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  if (res.ok) {
    document.getElementById("nuevoMotivo").value = "";
    await cargarCatalogos();
    mostrarEstado("Motivo agregado.");
  } else {
    mostrarEstado("No se pudo agregar el motivo.", true);
  }
});

document.getElementById("btnAgregarObra").addEventListener("click", async () => {
  const nombre = document.getElementById("nuevaObra").value.trim();
  if (!nombre) return;
  const res = await fetch(`${getApiUrl()}/catalogos/obras-sociales`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  if (res.ok) {
    document.getElementById("nuevaObra").value = "";
    await cargarCatalogos();
    mostrarEstado("Obra social agregada.");
  } else {
    mostrarEstado("No se pudo agregar la obra social.", true);
  }
});

const btnAgregarFeriado = document.getElementById("btnAgregarFeriado");
if (btnAgregarFeriado) {
  btnAgregarFeriado.addEventListener("click", async () => {
    const inputFechaF = document.getElementById("fechaFeriado");
    const inputDescF = document.getElementById("descFeriado");
    const fechaF = inputFechaF ? inputFechaF.value : "";
    const descripcion = inputDescF ? (inputDescF.value.trim() || "Feriado") : "Feriado";

    if (!fechaF) {
      mostrarEstado("Elegí una fecha de 2027 para marcar como feriado.", true);
      return;
    }

    try {
      const res = await fetch(`${getApiUrl()}/feriados`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fecha: fechaF, descripcion }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        mostrarEstado(data.detail || `No se pudo guardar el feriado (código ${res.status}).`, true);
        return;
      }

      if (inputDescF) inputDescF.value = "";
      mostrarEstado(`Feriado guardado para el ${fechaF}.`);
      await cargarFeriados();

      const fechaForm = document.getElementById("fecha").value;
      if (fechaForm === fechaF) {
        await renderizarDisponibilidadDia(fechaForm);
      }
    } catch (err) {
      mostrarEstado("Error de conexión al guardar el feriado.", true);
    }
  });
}

(async function iniciar() {
  setApiUrl(getApiUrl());
  actualizarCamposCobertura();

  const inputFecha = document.getElementById("fecha");
  if (!inputFecha.value) {
    inputFecha.value = obtenerFechaInicial2027();
  }

  try {
    const fechaInicial = inputFecha.value;
    document.getElementById("filtroFecha").value = fechaInicial;
    await cargarCatalogos();
    await cargarFeriados().catch(() => {});
    await renderizarDisponibilidadDia(fechaInicial);
    await cargarTurnos(fechaInicial);
  } catch (err) {
    mostrarEstado("Verificá que el servidor esté conectado.", true);
  }
})();
