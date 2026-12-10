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

@app.delete("/turnos/{turno_id}")
def cancelar_turno(turno_id: int):
    res = supabase.table("turnos").delete().eq("id", turno_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="No se encontró el turno a cancelar.")
    return {"ok": True, "mensaje": "Turno cancelado correctamente."}