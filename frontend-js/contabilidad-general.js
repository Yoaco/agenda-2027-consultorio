const STORAGE_KEY_API = "agenda_2027_api_url";

let categoriasCache = [];
let movimientosMesCache = [];

function getApiUrl() {
  return localStorage.getItem(STORAGE_KEY_API) || "https://agenda-odontologia.onrender.com";
}

function setApiUrl(url) {
  const limpia = url.trim().replace(/\/+$/, "");
  localStorage.setItem(STORAGE_KEY_API, limpia);
  document.getElementById("apiUrlInput").value = limpia;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatearMoneda(valor) {
  const num = Number(valor || 0);
  return num.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
  });
}

function mostrarMsgMov(texto, esError = false) {
  const el = document.getElementById("mensajeMovimientoCG");
  el.textContent = texto;
  el.style.color = esError ? "#dc2626" : "#15803d";
}

function mostrarMsgCat(texto, esError = false) {
  const el = document.getElementById("mensajeCategoriaCG");
  el.textContent = texto;
  el.style.color = esError ? "#dc2626" : "#15803d";
}

function sincronizarSelectCategorias() {
  const tipoActual = document.getElementById("cg_tipo").value;
  const select = document.getElementById("cg_categoria");
  const filtradas = categoriasCache.filter((c) => c.tipo === tipoActual);

  if (!filtradas.length) {
    select.innerHTML = `<option value="">-- Agregá una categoría --</option>`;
    return;
  }

  select.innerHTML = filtradas
    .map((c) => `<option value="${escapeHtml(c.nombre)}">${escapeHtml(c.nombre)}</option>`)
    .join("");
}

function renderizarListasCategorias() {
  const ulIng = document.getElementById("listaCatsIngreso");
  const ulEgr = document.getElementById("listaCatsEgreso");

  const ingresos = categoriasCache.filter((c) => c.tipo === "ingreso");
  const egresos = categoriasCache.filter((c) => c.tipo === "egreso");

  ulIng.innerHTML = ingresos.length
    ? ingresos.map((c) => `
        <li class="cat-chip">
          <span>${escapeHtml(c.nombre)}</span>
          <button type="button" class="btn-cat-del" data-id="${c.id}" title="Quitar categoría">✕</button>
        </li>
      `).join("")
    : `<li class="subtitle-dark">Sin categorías de ingreso</li>`;

  ulEgr.innerHTML = egresos.length
    ? egresos.map((c) => `
        <li class="cat-chip">
          <span>${escapeHtml(c.nombre)}</span>
          <button type="button" class="btn-cat-del" data-id="${c.id}" title="Quitar categoría">✕</button>
        </li>
      `).join("")
    : `<li class="subtitle-dark">Sin categorías de egreso</li>`;

  document.querySelectorAll(".btn-cat-del").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const catId = btn.getAttribute("data-id");
      if (!window.confirm("¿Quitar esta categoría?")) return;
      const res = await fetch(`${getApiUrl()}/contabilidad-general/categorias/${catId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        mostrarMsgCat("Categoría eliminada.");
        await cargarCategorias();
      } else {
        mostrarMsgCat("No se pudo eliminar la categoría.", true);
      }
    });
  });
}

async function cargarCategorias() {
  const res = await fetch(`${getApiUrl()}/contabilidad-general/categorias`);
  if (!res.ok) return;
  const data = await res.json();
  categoriasCache = data.categorias || [];
  sincronizarSelectCategorias();
  renderizarListasCategorias();
}

function renderizarDashboardMes(movimientos) {
  const activos = movimientos.filter((m) => !m.es_historico);

  let totalIngresos = 0;
  let totalEgresos = 0;

  for (const m of activos) {
    const monto = Number(m.monto || 0);
    if (m.tipo === "ingreso") totalIngresos += monto;
    if (m.tipo === "egreso") totalEgresos += monto;
  }

  const bruto = totalIngresos - totalEgresos;

  document.getElementById("totalIngresos").textContent = formatearMoneda(totalIngresos);
  document.getElementById("totalEgresos").textContent = formatearMoneda(totalEgresos);
  const brutoEl = document.getElementById("totalBruto");
  brutoEl.textContent = formatearMoneda(bruto);
  brutoEl.style.color = bruto < 0 ? "#b91c1c" : "#166534";

  // 1. Tabla principal del mes (muestra todos: activos + históricos con badge)
  const tbodyMov = document.getElementById("tablaMovimientosMes");
  if (!movimientos.length) {
    tbodyMov.innerHTML = `<tr><td colspan="7">No hay movimientos registrados en este mes.</td></tr>`;
  } else {
    tbodyMov.innerHTML = movimientos.map((m) => {
      const esHist = Boolean(m.es_historico);
      const badge = m.tipo === "ingreso"
        ? `<span class="badge-ingreso">Ingreso</span>`
        : `<span class="badge-egreso">Egreso</span>`;
      const badgeHist = esHist
        ? ` <span class="badge-egreso">Histórico</span>`
        : "";
      const medioTexto = m.medio_pago === "transferencia" ? "Transferencia" : "Contado";
      const botonActivar = esHist
        ? `<button type="button" class="btn-hc btn-activar-mov-cg" data-id="${m.id}">Activar 2027</button>`
        : "";

      return `
        <tr style="${esHist ? "opacity: 0.72;" : ""}">
          <td>${escapeHtml(m.fecha)}</td>
          <td>${badge}${badgeHist}</td>
          <td>${escapeHtml(m.categoria)}</td>
          <td>${escapeHtml(m.concepto)}</td>
          <td>${medioTexto}</td>
          <td><strong>${formatearMoneda(m.monto)}</strong></td>
          <td class="acciones-cell">
            ${botonActivar}
            <button type="button" class="btn-danger btn-del-mov-cg" data-id="${m.id}">Borrar</button>
          </td>
        </tr>
      `;
    }).join("");

    tbodyMov.querySelectorAll(".btn-activar-mov-cg").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const movId = btn.getAttribute("data-id");
        const res = await fetch(`${getApiUrl()}/contabilidad-general/movimientos/${movId}/activar`, {
          method: "PATCH",
        });
        if (res.ok) {
          mostrarMsgMov("Movimiento activado en el dashboard mensual.");
          await cargarMovimientosMes();
        } else {
          mostrarMsgMov("No se pudo activar el movimiento.", true);
        }
      });
    });

    tbodyMov.querySelectorAll(".btn-del-mov-cg").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const movId = btn.getAttribute("data-id");
        if (!window.confirm("¿Eliminar este movimiento del mes?")) return;
        const res = await fetch(`${getApiUrl()}/contabilidad-general/movimientos/${movId}`, {
          method: "DELETE",
        });
        if (res.ok) {
          mostrarMsgMov("Movimiento eliminado.");
          await cargarMovimientosMes();
        } else {
          mostrarMsgMov("No se pudo eliminar el movimiento.", true);
        }
      });
    });
  }

  // 2 y 3. Detalle por categoría (solo movimientos activos)
  renderizarTablaPorCategoria("ingreso", activos, "tablaResumenIngresos");
  renderizarTablaPorCategoria("egreso", activos, "tablaResumenEgresos");

  // 4. Tabla de Impuestos pagados (solo activos)
  const impuestos = activos.filter(
    (m) => m.tipo === "egreso" && String(m.categoria || "").toLowerCase().includes("impuesto")
  );
  renderizarTablaFiltrada(impuestos, "tablaImpuestosMes", "No se registraron pagos de impuestos en este mes.");

  // 5. Tabla de Insumos (solo activos)
  const insumos = activos.filter(
    (m) => m.tipo === "egreso" && String(m.categoria || "").toLowerCase().includes("insumo")
  );
  renderizarTablaFiltrada(insumos, "tablaInsumosMes", "No se registraron gastos en insumos en este mes.");
}

function renderizarTablaPorCategoria(tipo, movimientos, tbodyId) {
  const tbody = document.getElementById(tbodyId);
  const mapa = new Map();

  for (const m of movimientos) {
    if (m.tipo !== tipo) continue;
    const cat = m.categoria || "Sin categoría";
    const actual = mapa.get(cat) || { cantidad: 0, total: 0 };
    actual.cantidad += 1;
    actual.total += Number(m.monto || 0);
    mapa.set(cat, actual);
  }

  const filas = Array.from(mapa.entries()).sort((a, b) => b[1].total - a[1].total);
  if (!filas.length) {
    tbody.innerHTML = `<tr><td colspan="3">Sin registros en este mes.</td></tr>`;
    return;
  }

  tbody.innerHTML = filas.map(([cat, info]) => `
    <tr>
      <td>${escapeHtml(cat)}</td>
      <td>${info.cantidad}</td>
      <td><strong>${formatearMoneda(info.total)}</strong></td>
    </tr>
  `).join("");
}

function renderizarTablaFiltrada(lista, tbodyId, mensajeVacio) {
  const tbody = document.getElementById(tbodyId);
  if (!lista.length) {
    tbody.innerHTML = `<tr><td colspan="5">${mensajeVacio}</td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map((m) => `
    <tr>
      <td>${escapeHtml(m.fecha)}</td>
      <td>${escapeHtml(m.categoria)}</td>
      <td>${escapeHtml(m.concepto)}</td>
      <td>${m.medio_pago === "transferencia" ? "Transferencia" : "Contado"}</td>
      <td><strong>${formatearMoneda(m.monto)}</strong></td>
    </tr>
  `).join("");
}

async function cargarMovimientosMes() {
  const mes = document.getElementById("mesOperacion").value;
  document.getElementById("tituloMovimientosMes").textContent = `Movimientos del mes (${mes})`;

  const res = await fetch(`${getApiUrl()}/contabilidad-general/movimientos?mes=${encodeURIComponent(mes)}`);
  if (!res.ok) {
    mostrarMsgMov("No se pudieron cargar los movimientos del mes.", true);
    return;
  }
  const data = await res.json();
  movimientosMesCache = data.movimientos || [];
  renderizarDashboardMes(movimientosMesCache);
}

/* Eventos */
document.getElementById("mesOperacion").addEventListener("change", (e) => {
  const mes = e.target.value;
  if (mes) {
    document.getElementById("cg_fecha").value = `${mes}-01`;
  }
  cargarMovimientosMes();
});

document.getElementById("cg_tipo").addEventListener("change", sincronizarSelectCategorias);

document.getElementById("btnAgregarCategoria").addEventListener("click", async () => {
  const tipo = document.getElementById("catTipoNuevo").value;
  const nombre = document.getElementById("catNombreNuevo").value.trim();
  if (!nombre) {
    mostrarMsgCat("Escribí el nombre de la categoría.", true);
    return;
  }

  try {
    const res = await fetch(`${getApiUrl()}/contabilidad-general/categorias`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, nombre }),
    });
    const data = await res.json();
    if (!res.ok) {
      mostrarMsgCat(data.detail || "No se pudo agregar la categoría.", true);
      return;
    }
    document.getElementById("catNombreNuevo").value = "";
    mostrarMsgCat("Categoría agregada.");
    await cargarCategorias();
  } catch (err) {
    mostrarMsgCat("Error de conexión al guardar la categoría.", true);
  }
});

document.getElementById("formMovimientoGeneral").addEventListener("submit", async (e) => {
  e.preventDefault();
  mostrarMsgMov("Guardando movimiento...");

  const payload = {
    fecha: document.getElementById("cg_fecha").value,
    tipo: document.getElementById("cg_tipo").value,
    categoria: document.getElementById("cg_categoria").value,
    concepto: document.getElementById("cg_concepto").value.trim(),
    monto: parseFloat(document.getElementById("cg_monto").value || "0"),
    medio_pago: document.getElementById("cg_medio_pago").value,
    es_historico: document.getElementById("cg_es_historico")?.checked || false,
  };

  try {
    const res = await fetch(`${getApiUrl()}/contabilidad-general/movimientos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      mostrarMsgMov(data.detail || "No se pudo guardar el movimiento.", true);
      return;
    }

    document.getElementById("cg_concepto").value = "";
    document.getElementById("cg_monto").value = "";
    const chkHist = document.getElementById("cg_es_historico");
    if (chkHist) chkHist.checked = false;
    mostrarMsgMov("Movimiento guardado.");

    // Si la fecha guardada pertenece a otro mes, cambiar el mes de operación para verlo al instante
    const mesGuardado = payload.fecha.slice(0, 7);
    if (mesGuardado && mesGuardado !== document.getElementById("mesOperacion").value) {
      document.getElementById("mesOperacion").value = mesGuardado;
    }
    await cargarMovimientosMes();
  } catch (err) {
    mostrarMsgMov("Error de conexión al guardar el movimiento.", true);
  }
});

document.getElementById("btnGuardarApi").addEventListener("click", async () => {
  setApiUrl(document.getElementById("apiUrlInput").value);
  await cargarCategorias();
  await cargarMovimientosMes();
  mostrarMsgMov("Conectado.");
});

(async function iniciarContabilidadGeneral() {
  setApiUrl(getApiUrl());
  const mesInicial = document.getElementById("mesOperacion").value || "2027-01";
  document.getElementById("cg_fecha").value = `${mesInicial}-01`;

  try {
    await cargarCategorias();
    await cargarMovimientosMes();
  } catch (err) {
    mostrarMsgMov("Verificá que la API esté conectada.", true);
  }
})();
