from datetime import datetime


def validar_turno_2027(fecha_str: str, hora_str: str, duracion_minutos: int, turnos_del_dia: list[dict]) -> tuple[bool, str]:
    try:
        fecha_dt = datetime.strptime(fecha_str, "%Y-%m-%d")
    except ValueError:
        return False, "Formato de fecha invalido. Use AAAA-MM-DD."

    if fecha_dt.year != 2027:
        return False, "Esta agenda corresponde unicamente al ano 2027."

    if duracion_minutos <= 0:
        return False, "La duracion del turno debe ser mayor a 0 minutos."

    try:
        hora_dt = datetime.strptime(hora_str, "%H:%M")
    except ValueError:
        return False, "Formato de hora invalido. Use HH:MM."

    inicio = hora_dt.hour * 60 + hora_dt.minute
    fin = inicio + duracion_minutos

    # weekday(): 0=Lunes, 1=Martes, 2=Miercoles, 3=Jueves, 4=Viernes, 5=Sabado, 6=Domingo
    dow = fecha_dt.weekday()
    if dow in (0, 2):  # Lunes y Miercoles: 07:30 a 12:00
        dentro_franja = (inicio >= 7 * 60 + 30) and (fin <= 12 * 60)
    elif dow in (1, 3):  # Martes y Jueves: 15:00 a 18:00
        dentro_franja = (inicio >= 15 * 60) and (fin <= 18 * 60)
    elif dow == 4:  # Viernes: 16:00 a 19:30
        dentro_franja = (inicio >= 16 * 60) and (fin <= 19 * 60 + 30)
    else:
        return False, "El consultorio atiende de lunes a viernes."

    if not dentro_franja:
        return False, "El turno queda fuera del horario normal de atencion de ese dia."

    for t in turnos_del_dia:
        if t.get("fecha") != fecha_str:
            continue
        try:
            t_hora_dt = datetime.strptime(str(t.get("hora", ""))[:5], "%H:%M")
        except ValueError:
            continue
        t_inicio = t_hora_dt.hour * 60 + t_hora_dt.minute
        t_dur = int(t.get("duracion_minutos") or 30)
        t_fin = t_inicio + t_dur

        if (inicio < t_fin) and (fin > t_inicio):
            return False, "Ya existe un turno agendado en ese horario."

    return True, "Turno valido."