#include "agenda_motor.h"
#include <iostream>

int main() {
    AgendaMotor motor;
    std::vector<TurnoExistente> turnos_miercoles = {
        { "2027-03-10", "09:30", 30 }
    };

    auto r1 = motor.validarTurno2027("2027-03-10", "10:00", 30, turnos_miercoles);
    std::cout << "Prueba 1 (Miercoles 10:00): " << (r1.valido ? "OK" : "ERROR") << " - " << r1.motivo << "\n";

    auto r2 = motor.validarTurno2027("2027-03-10", "09:45", 30, turnos_miercoles);
    std::cout << "Prueba 2 (Superpuesto 09:45): " << (r2.valido ? "OK" : "ERROR") << " - " << r2.motivo << "\n";

    auto r3 = motor.validarTurno2027("2027-03-12", "17:00", 30, {});
    std::cout << "Prueba 3 (Viernes): " << (r3.valido ? "OK" : "ERROR") << " - " << r3.motivo << "\n";

    return 0;
}