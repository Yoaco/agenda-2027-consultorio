import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client

from validador_2027 import validar_turno_2027

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("Faltan SUPABASE_URL o SUPABASE_KEY en las variables de entorno / archivo .env")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

app = FastAPI(title="Agenda Turnos 2027 - Consultorio")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TurnoNuevo(BaseModel):
    fecha: str
    hora: str
    duracion_minutos: int = 30
    paciente_nombre: str
    paciente_telefono: str | None = None
    paciente_dni: str | None = None
    motivo_id: int | None = None
    es_particular: bool = False
    obra_social_id: int | None = None
    numero_afiliado: str | None = None
    estado: str = "Confirmado"
    observaciones: str | None = None

class CatalogoItem(BaseModel):
    nombre: str

class FeriadoItem(BaseModel):
    fecha: str
    descripcion: str | None = "Feriado"

@app.get("/")
def inicio():
    return {"estado": "ok", "mensaje": "API Agenda 2027 activa"}


@app.get("/catalogos")
def obtener_catalogos():
    motivos = supabase.table("motivos_consulta").select("*").eq("activo", True).order("nombre").execute().data
    obras = supabase.table("obras_sociales").select("*").eq("activo", True).order("nombre").execute().data
    return {"motivos": motivos, "obras_sociales": obras}
@app.post("/catalogos/motivos")
def crear_motivo(item: CatalogoItem):
    nombre = item.nombre.strip()
    if not nombre:
        raise HTTPException(status_code=400, detail="El nombre es obligatorio.")
    res = supabase.table("motivos_consulta").insert({"nombre": nombre, "activo": True}).execute()
    return {"ok": True, "item": res.data[0]}


@app.post("/catalogos/obras-sociales")
def crear_obra_social(item: CatalogoItem):
    nombre = item.nombre.strip()
    if not nombre:
        raise HTTPException(status_code=400, detail="El nombre es obligatorio.")
    res = supabase.table("obras_sociales").insert({"nombre": nombre, "activo": True}).execute()
    return {"ok": True, "item": res.data[0]}


@app.get("/turnos")
def listar_turnos(fecha: str | None = None):
    query = supabase.table("turnos").select(
        "*, motivos_consulta(nombre), obras_sociales(nombre)"
    ).order("fecha").order("hora")
    if fecha:
        query = query.eq("fecha", fecha)
    res = query.execute()
    return {"turnos": res.data}


@app.post("/turnos")
def crear_turno(turno: TurnoNuevo):
    feriados_dia = supabase.table("feriados").select("descripcion").eq("fecha", turno.fecha).execute().data
    if feriados_dia:
        motivo_feriado = feriados_dia[0].get("descripcion") or "Feriado"
        raise HTTPException(
            status_code=400,
            detail=f"No se pueden agendar turnos el {turno.fecha}: está marcado como feriado ({motivo_feriado})."
        )
    existentes = supabase.table("turnos").select("fecha, hora").eq("fecha", turno.fecha).execute().data
    valido, mensaje = validar_turno_2027(
        turno.fecha,
        turno.hora,
        turno.duracion_minutos,
        existentes,
    )
    if not valido:
        raise HTTPException(status_code=400, detail=mensaje)

    payload = {
        "fecha": turno.fecha,
        "hora": turno.hora,
        "paciente_nombre": turno.paciente_nombre,
        "paciente_telefono": turno.paciente_telefono,
        "paciente_dni": turno.paciente_dni,
        "motivo_id": turno.motivo_id,
        "es_particular": turno.es_particular,
        "obra_social_id": None if turno.es_particular else turno.obra_social_id,
        "numero_afiliado": None if turno.es_particular else turno.numero_afiliado,
        "estado": turno.estado,
        "observaciones": turno.observaciones,
    }
    insertado = supabase.table("turnos").insert(payload).execute()
    return {"ok": True, "turno": insertado.data[0]}

@app.get("/feriados")
def listar_feriados():
    res = supabase.table("feriados").select("*").order("fecha").execute()
    return {"feriados": res.data or []}


@app.post("/feriados")
def crear_feriado(item: FeriadoItem):
    fecha_limpia = item.fecha.strip()
    desc_limpia = (item.descripcion or "Feriado").strip() or "Feriado"
    if not fecha_limpia.startswith("2027-"):
        raise HTTPException(status_code=400, detail="Solo se pueden cargar feriados del año 2027.")

    existente = supabase.table("feriados").select("id").eq("fecha", fecha_limpia).execute().data
    if existente:
        raise HTTPException(status_code=400, detail="Esa fecha ya está registrada como feriado.")

    res = supabase.table("feriados").insert({
        "fecha": fecha_limpia,
        "descripcion": desc_limpia,
    }).execute()

    if not res.data:
        raise HTTPException(status_code=500, detail="No se pudo registrar el feriado en la base de datos.")

    return {"ok": True, "feriado": res.data[0]}



@app.delete("/feriados/{feriado_id}")
def eliminar_feriado(feriado_id: int):
    res = supabase.table("feriados").delete().eq("id", feriado_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="No se encontró el feriado.")
    return {"ok": True, "mensaje": "Feriado eliminado."}

@app.delete("/turnos/{turno_id}")
def cancelar_turno(turno_id: int):
    res = supabase.table("turnos").delete().eq("id", turno_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="No se encontró el turno a cancelar.")
    return {"ok": True, "mensaje": "Turno cancelado correctamente."}

class HistoriaClinicaPayload(BaseModel):
    paciente_nombre: str
    dni: str
    fecha_nacimiento: str | None = None
    domicilio: str | None = None
    telefono: str | None = None
    es_particular: bool = False
    obra_social_id: int | None = None
    numero_afiliado: str | None = None
    antecedentes: dict = {}
    odontograma: dict = {}
    observaciones_generales: str | None = None


@app.get("/historias-clinicas")
def listar_historias_clinicas(q: str | None = None):
    query = supabase.table("historias_clinicas").select(
        "*, obras_sociales(nombre)"
    ).order("paciente_nombre")
    res = query.execute()
    lista = res.data or []
    if q and q.strip():
        termino = q.strip().lower()
        lista = [
            h for h in lista
            if termino in str(h.get("paciente_nombre", "")).lower()
            or termino in str(h.get("dni", "")).lower()
        ]
    return {"historias": lista}


@app.get("/historias-clinicas/{hc_id}")
def obtener_historia_clinica(hc_id: int):
    res = supabase.table("historias_clinicas").select(
        "*, obras_sociales(nombre)"
    ).eq("id", hc_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Historia clínica no encontrada.")
    return {"historia": res.data[0]}


@app.post("/historias-clinicas")
def guardar_historia_clinica(data: HistoriaClinicaPayload):
    nombre = data.paciente_nombre.strip()
    dni_limpio = data.dni.strip()
    if not nombre or not dni_limpio:
        raise HTTPException(status_code=400, detail="Nombre y DNI son obligatorios.")

    payload = {
        "paciente_nombre": nombre,
        "dni": dni_limpio,
        "fecha_nacimiento": data.fecha_nacimiento or None,
        "domicilio": (data.domicilio or "").strip() or None,
        "telefono": (data.telefono or "").strip() or None,
        "es_particular": data.es_particular,
        "obra_social_id": None if data.es_particular else data.obra_social_id,
        "numero_afiliado": None if data.es_particular else ((data.numero_afiliado or "").strip() or None),
        "antecedentes": data.antecedentes or {},
        "odontograma": data.odontograma or {},
        "observaciones_generales": (data.observaciones_generales or "").strip() or None,
        "actualizado_en": "now()",
    }

    existente = supabase.table("historias_clinicas").select("id").eq("dni", dni_limpio).execute().data
    if existente:
        hc_id = existente[0]["id"]
        res = supabase.table("historias_clinicas").update(payload).eq("id", hc_id).execute()
        return {"ok": True, "historia": res.data[0], "mensaje": "Historia clínica actualizada."}

    res = supabase.table("historias_clinicas").insert(payload).execute()
    if not res.data:
        raise HTTPException(status_code=500, detail="No se pudo guardar la historia clínica.")
    return {"ok": True, "historia": res.data[0], "mensaje": "Historia clínica creada."}

class MovimientoContablePayload(BaseModel):
    fecha: str
    practica_realizada: str
    haber: float = 0.0
    debe: float = 0.0
    es_historico: bool = False


@app.get("/historias-clinicas/{hc_id}/contabilidad")
def listar_contabilidad_paciente(hc_id: int):
    res = (
        supabase.table("contabilidad_pacientes")
        .select("*")
        .eq("historia_clinica_id", hc_id)
        .order("fecha")
        .order("id")
        .execute()
    )
    return {"movimientos": res.data or []}


@app.post("/historias-clinicas/{hc_id}/contabilidad")
def agregar_movimiento_contable(hc_id: int, mov: MovimientoContablePayload):
    hc_res = (
        supabase.table("historias_clinicas")
        .select("id")
        .eq("id", hc_id)
        .execute()
    )
    if not hc_res.data:
        raise HTTPException(status_code=404, detail="Historia clínica no encontrada.")

    practica_limpia = (mov.practica_realizada or "").strip()
    if not practica_limpia:
        raise HTTPException(status_code=400, detail="La práctica realizada es obligatoria.")

    haber_val = round(float(mov.haber or 0.0), 2)
    debe_val = round(float(mov.debe or 0.0), 2)
    if haber_val < 0 or debe_val < 0 or (haber_val == 0 and debe_val == 0):
        raise HTTPException(status_code=400, detail="Ingresá un monto válido en Haber o Debe.")

    payload = {
        "historia_clinica_id": hc_id,
        "fecha": mov.fecha,
        "practica_realizada": practica_limpia,
        "haber": haber_val,
        "debe": debe_val,
        "es_historico": bool(mov.es_historico),
    }

    res = supabase.table("contabilidad_pacientes").insert(payload).execute()
    if not res.data:
        raise HTTPException(status_code=500, detail="No se pudo guardar el movimiento en Supabase.")

    return {"ok": True, "movimiento": res.data[0]}

@app.delete("/contabilidad/{movimiento_id}")
def eliminar_movimiento_paciente(movimiento_id: int):
    res = (
        supabase.table("contabilidad_pacientes")
        .delete()
        .eq("id", movimiento_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado.")
    return {"ok": True, "eliminado_id": movimiento_id}

class CategoriaContabilidadPayload(BaseModel):
    tipo: str  # "ingreso" | "egreso"
    nombre: str


class ContabilidadGeneralPayload(BaseModel):
    fecha: str
    tipo: str  # "ingreso" | "egreso"
    categoria: str
    concepto: str
    monto: float
    medio_pago: str  # "contado" | "transferencia"
    es_historico: bool = False

@app.patch("/contabilidad/{movimiento_id}/activar")
def activar_movimiento_paciente(movimiento_id: int):
    res = (
        supabase.table("contabilidad_pacientes")
        .update({"es_historico": False})
        .eq("id", movimiento_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado.")
    return {"ok": True, "movimiento": res.data[0]}


@app.patch("/contabilidad-general/movimientos/{movimiento_id}/activar")
def activar_movimiento_general(movimiento_id: int):
    res = (
        supabase.table("contabilidad_general")
        .update({"es_historico": False})
        .eq("id", movimiento_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado.")
    return {"ok": True, "movimiento": res.data[0]}



@app.get("/contabilidad-general/categorias")
def listar_categorias_contabilidad():
    res = (
        supabase.table("categorias_contabilidad")
        .select("*")
        .order("tipo")
        .order("nombre")
        .execute()
    )
    return {"categorias": res.data or []}


@app.post("/contabilidad-general/categorias")
def crear_categoria_contabilidad(item: CategoriaContabilidadPayload):
    tipo_limpio = (item.tipo or "").strip().lower()
    nombre_limpio = (item.nombre or "").strip()
    if tipo_limpio not in ("ingreso", "egreso"):
        raise HTTPException(status_code=400, detail="El tipo debe ser 'ingreso' o 'egreso'.")
    if not nombre_limpio:
        raise HTTPException(status_code=400, detail="El nombre de la categoría es obligatorio.")

    existente = (
        supabase.table("categorias_contabilidad")
        .select("id")
        .eq("tipo", tipo_limpio)
        .ilike("nombre", nombre_limpio)
        .execute()
        .data
    )
    if existente:
        raise HTTPException(status_code=400, detail="Esa categoría ya existe para ese tipo.")

    res = (
        supabase.table("categorias_contabilidad")
        .insert({"tipo": tipo_limpio, "nombre": nombre_limpio})
        .execute()
    )
    return {"ok": True, "categoria": res.data[0]}


@app.delete("/contabilidad-general/categorias/{cat_id}")
def eliminar_categoria_contabilidad(cat_id: int):
    res = supabase.table("categorias_contabilidad").delete().eq("id", cat_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Categoría no encontrada.")
    return {"ok": True, "mensaje": "Categoría eliminada."}


@app.get("/contabilidad-general/movimientos")
def listar_movimientos_generales(mes: str | None = None):
    query = (
        supabase.table("contabilidad_general")
        .select("*")
        .order("fecha", desc=True)
        .order("id", desc=True)
    )
    res = query.execute()
    movimientos = res.data or []
    if mes and len(mes) == 7:
        movimientos = [m for m in movimientos if str(m.get("fecha", "")).startswith(f"{mes}-")]
    return {"movimientos": movimientos}


@app.post("/contabilidad-general/movimientos")
def crear_movimiento_general(mov: ContabilidadGeneralPayload):
    tipo_limpio = (mov.tipo or "").strip().lower()
    categoria_limpia = (mov.categoria or "").strip()
    concepto_limpio = (mov.concepto or "").strip()
    medio_limpio = (mov.medio_pago or "").strip().lower()

    if tipo_limpio not in ("ingreso", "egreso"):
        raise HTTPException(status_code=400, detail="Tipo inválido.")
    if not categoria_limpia or not concepto_limpio:
        raise HTTPException(status_code=400, detail="Categoría y concepto son obligatorios.")
    if medio_limpio not in ("contado", "transferencia"):
        raise HTTPException(status_code=400, detail="Medio de pago inválido.")
    if float(mov.monto or 0) <= 0:
        raise HTTPException(status_code=400, detail="El monto debe ser mayor a cero.")

    payload = {
        "fecha": mov.fecha,
        "tipo": tipo_limpio,
        "categoria": categoria_limpia,
        "concepto": concepto_limpio,
        "monto": round(float(mov.monto), 2),
        "medio_pago": medio_limpio,
    }
    res = supabase.table("contabilidad_general").insert(payload).execute()
    if not res.data:
        raise HTTPException(status_code=500, detail="No se pudo guardar el movimiento.")
    return {"ok": True, "movimiento": res.data[0]}


@app.delete("/contabilidad-general/movimientos/{mov_id}")
def eliminar_movimiento_general(mov_id: int):
    res = supabase.table("contabilidad_general").delete().eq("id", mov_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado.")
    return {"ok": True, "mensaje": "Movimiento eliminado."}
