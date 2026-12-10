#include "agenda_motor.h"
#include <cstdio>

namespace {
    // Convierte "YYYY-MM-DD" a dia de la semana (0=Domingo, 1=Lunes, ..., 6=Sabado)
    // Algoritmo de Sakamoto (funciona para cualquier fecha gregoriana)
    int diaSemana(int y, int m, int d) {
        static int t[] = { 0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4 };
        if (m < 3) y -= 1;
        return (y + y / 4 - y / 100 + y / 400 + t[m - 1] + d) % 7;
    }

    // Convierte "HH:MM" a minutos desde las 00:00
    int horaAMinutos(const std::string& hora, bool& ok) {
        int hh = 0, mm = 0;
        if (std::sscanf(hora.c_str(), "%d:%d", &hh, &mm) != 2) {
            ok = false;
            return 0;
        }
        if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
            ok = false;
            return 0;
        }
        ok = true;
        return hh * 60 + mm;
    }

    bool parsearFecha(const std::string& fecha, int& y, int& m, int& d) {
        if (std::sscanf(fecha.c_str(), "%d-%d-%d", &y, &m, &d) != 3) {
            return false;
        }
        if (m < 1 || m > 12 || d < 1 || d > 31) {
            return false;
        }
        return true;
    }
}

ResultadoValidacion AgendaMotor::validarTurno2027(
    const std::string& fecha,
    const std::string& hora,
    int duracion_minutos,
    const std::vector<TurnoExistente>& turnos_del_dia
) const {
    int anio = 0, mes = 0, dia = 0;
    if (!parsearFecha(fecha, anio, mes, dia)) {
        return { false, "Formato de fecha invalido. Use AAAA-MM-DD." };
    }

    if (anio != 2027) {
        return { false, "Esta agenda corresponde unicamente al ano 2027." };
    }

    if (duracion_minutos <= 0) {
        return { false, "La duracion del turno debe ser mayor a 0 minutos." };
    }

    // 1 = Lunes, 2 = Martes, 3 = Miercoles, 4 = Jueves, 5 = Viernes
    int dow = diaSemana(anio, mes, dia);
    bool hora_ok = false;
    int inicio = horaAMinutos(hora, hora_ok);
    if (!hora_ok) {
        return { false, "Formato de hora invalido. Use HH:MM." };
    }
    int fin = inicio + duracion_minutos;

    // Horarios normales de atencion:
    // Lunes (1) y Miercoles (3): 07:30 (450 min) a 12:00 (720 min)
    // Martes (2) y Jueves (4): 15:00 (900 min) a 18:00 (1080 min)
    // Viernes (5): 16:00 (960 min) a 19:30 (1170 min)
    bool dentro_franja = false;
    if (dow == 1 || dow == 3) {
        dentro_franja = (inicio >= 7 * 60 + 30) && (fin <= 12 * 60);
    } else if (dow == 2 || dow == 4) {
        dentro_franja = (inicio >= 15 * 60) && (fin <= 18 * 60);
    } else if (dow == 5) {
        dentro_franja = (inicio >= 16 * 60) && (fin <= 19 * 60 + 30);
    } else {
        return { false, "El consultorio atiende de lunes a viernes." };
    }

    if (!dentro_franja) {
        return { false, "El turno queda fuera del horario normal de atencion de ese dia." };
    }

    // Verificar superposicion con turnos existentes en la misma fecha
    for (const auto& t : turnos_del_dia) {
        if (t.fecha != fecha) continue;
        bool t_ok = false;
        int t_inicio = horaAMinutos(t.hora, t_ok);
        if (!t_ok) continue;
        int t_fin = t_inicio + (t.duracion_minutos > 0 ? t.duracion_minutos : 30);

        bool hay_cruce = (inicio < t_fin) && (fin > t_inicio);
        if (hay_cruce) {
            return { false, "Ya existe un turno agendado en ese horario." };
        }
    }

    return { true, "Turno valido." };
}