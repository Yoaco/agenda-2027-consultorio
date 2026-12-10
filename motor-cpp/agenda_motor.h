#pragma once
#include <string>
#include <vector>

struct TurnoExistente {
    std::string fecha;       // Formato YYYY-MM-DD (ej. "2027-03-10")
    std::string hora;        // Formato HH:MM (ej. "16:30")
    int duracion_minutos;    // Ej. 30
};

struct ResultadoValidacion {
    bool valido;
    std::string motivo;
};

class AgendaMotor {
public:
    // Valida si una fecha y hora de 2027 es permitida y no choca con otros turnos
    ResultadoValidacion validarTurno2027(
        const std::string& fecha,
        const std::string& hora,
        int duracion_minutos,
        const std::vector<TurnoExistente>& turnos_del_dia
    ) const;
};