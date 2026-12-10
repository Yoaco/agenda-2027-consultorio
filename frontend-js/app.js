const STORAGE_KEY_API = "agenda_2027_api_url";

function getApiUrl() {
  return localStorage.getItem(STORAGE_KEY_API) || "http://127.0.0.1:8000";
}

function setApiUrl(url) {
  const limpia = url.trim().replace(/\/+$/, "");
  localStorage.setItem(STORAGE_KEY_API, limpia);
  document.getElementById("apiUrlInput").value = limpia;
}

function mostrarEstado(texto, esError = false) {
  const el = document.getElementById("mensajeEstado");
  el.textContent = texto;
  el.style.color = esError ? "#dc2626" : "#15803d";
}

function actualizarCamposCobertura() {
  const tipo = document.getElementById("coberturaTipo").value;
  const esParticular = tipo === "particular";
  document.getElementById("campoObraSocial").style.display = esParticular ? "none" : "block";
  document.getElementById("campoAfiliado").style.display = esParticular ? "none" : "block";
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

function escapeHtml(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
    String(a.hora || "").localeCompare(String(b.hora || ""))
  );

  subtitulo.textContent = fecha
    ? `Turnos ocupados el ${fecha} (${turnos.length})`
    : `Mostrando todos los turnos cargados (${turnos.length})`;

  if (turnos.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7">${fecha ? `No hay turnos agendados para el ${escapeHtml(fecha)}.` : "No hay turnos cargados para mostrar."}</td>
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
      </tr>
    `;
  }).join("");
}

document.getElementById("coberturaTipo").addEventListener("change", actualizarCamposCobertura);

document.getElementById("fecha").addEventListener("change", (e) => {
  const fechaElegida = e.target.value;
  document.getElementById("filtroFecha").value = fechaElegida;
  cargarTurnos(fechaElegida).catch((err) => mostrarEstado(err.message, true));
});

document.getElementById("btnGuardarApi").addEventListener("click", async () => {
  setApiUrl(document.getElementById("apiUrlInput").value);
  try {
    await cargarCatalogos();
    await cargarTurnos(document.getElementById("filtroFecha").value);
    mostrarEstado("Conectado y actualizado.");
  } catch (err) {
    mostrarEstado(err.message, true);
  }
});

document.getElementById("formTurno").addEventListener("submit", async (e) => {
  e.preventDefault();
  mostrarEstado("Guardando turno...");

  const esParticular = document.getElementById("coberturaTipo").value === "particular";
  const payload = {
    fecha: document.getElementById("fecha").value,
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
    await cargarTurnos(document.getElementById("filtroFecha").value);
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

(async function iniciar() {
  setApiUrl(getApiUrl());
  actualizarCamposCobertura();
  try {
    await cargarCatalogos();
    await cargarTurnos();
  } catch (err) {
    mostrarEstado("Verificá que el servidor Python esté corriendo.", true);
  }
})();