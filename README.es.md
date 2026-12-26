<a href="https://github.com/Project-Olivaw"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/olivaw-lockup-project-dark.png">
  <img src="docs/brand/olivaw-lockup-project-light.png" alt="Project Olivaw" width="300">
</picture></a>

# Lázaro — el robot que aprendió solo a levantarse

> *«Lázaro, levántate y anda.»* Dos micro servos, una IMU y un ESP32-S2. Sin movimientos
> programados a mano: cada comportamiento es una red neuronal entrenada con **aprendizaje por
> refuerzo en MuJoCo** y convertida a **aritmética entera** para correr en un chip sin FPU.

<p align="center"><img src="docs/manual/img/hero.png" alt="Lázaro, cuerpo blanco y brazo naranja" width="320"></p>

**[English](README.md)** · Parte de [Project Olivaw](https://github.com/Project-Olivaw) ([marca](https://github.com/Project-Olivaw/.github/blob/main/brand/README.md)) · [CERN-OHL-P v2](#licencia-y-crédito). **Estado:** diseñado y verificado en simulación; falta la puesta en marcha en el banco.

## Qué hace
![Lázaro levantándose en simulación](docs/images/sim-getup.gif)

- **Se levanta solo.** Lo tumbas, detecta la caída, espera a quedarse quieto y usa el brazo como
  palanca para volver a su base. En simulación, el mismo código del firmware lo logra en
  **0,7 s de mediana, el 93 % de las veces** en el robot tal como quedó en el CAD.
- **Catálogo de habilidades aprendidas** (una política por habilidad): levantarse, levantarse
  suave, saludar y acostarse; inclinarse (modo inclinación con el teléfono) está listo de punta a
  punta pero ninguna política lo ha aprendido todavía.
- **App móvil** (Expo, iOS/Android): gemelo digital 2-D en vivo, botones de habilidades, modo
  inclinación, cronómetro de levantadas, estadísticas, Wi-Fi y calibración. Funciona con el robot
  real o con el simulador.
- **Se alimenta del USB del computador** — sin batería en la versión de banco. El límite de
  corriente del puerto está modelado en el simulador, así que las políticas aprenden a no
  provocar un *brown-out*.

## Cómo funciona
`hardware/params.toml` es la única fuente de verdad: de ahí salen el modelo de MuJoCo (con
modelos del servo MG90S, la IMU MPU-6500 y la alimentación USB) y las constantes del firmware.
PPO entrena cada habilidad con *domain randomization*; la política se cuantiza a enteros de 16
bits con una tabla de `tanh`, **idéntica bit a bit** en Python y en Rust (lo prueban archivos
*golden* compartidos). El núcleo del firmware (`lazaro-core`, Rust `no_std`) decide todo:
modos, detección de caídas, auto-levantarse y seguridad. El mismo núcleo corre dentro de MuJoCo
(SITL) antes de tocar el hardware.

## La guía paso a paso
La guía completa está en inglés en [`docs/`](docs/00-overview.md): materiales, herramientas,
cableado en el banco (antes de imprimir nada), flasheo, calibración, simulación, entrenamiento,
despliegue, app, impresión y ensamblaje, identificación del sistema, solución de problemas y
siguientes pasos (batería, Isaac Lab / MJX en GPU).

## Entrenamiento
La [guía de entrenamiento](docs/training/README.md) (en inglés) explica paso a paso cómo entrenar,
ver el aprendizaje (TensorBoard, visor en vivo de MuJoCo, cuadrículas de robots), evaluar, ajustar
con Optuna y depurar recompensas.

![aprendiendo a levantarse](docs/images/progress-getup.gif)

## Inicio rápido (sin hardware)
```bash
./scripts/setup.sh
./scripts/verify.sh
cd sim && uv run lazaro sitl getup      # el firmware, tumbado 60 veces en MuJoCo
uv run lazaro sim-server                # robot simulado para la app
```

## Materiales (≈ 25 USD)
Lolin S2 Mini · 2× MG90S · GY-6500 (MPU-6500) o GY-91 (MPU-9250) o GY-521 (MPU-6050) ·
condensador 1000 µF + 100 nF · cable USB-C de datos · cables Dupont · tornillos M2 · ≈ 35 g de PLA+ (blanco el cuerpo, naranja el brazo).
Detalle en [`hardware/bom.md`](hardware/bom.md).

**Estado honesto:** todo está verificado en simulación y con pruebas; todavía no ha corrido en un
robot real. El siguiente paso es la puesta en marcha en el banco.

## Licencia y crédito
Puedes construirlo, cambiarlo, compartirlo y venderlo bajo la [CERN Open Hardware Licence v2, permisiva](LICENSE). En corto (manda la licencia): el [`NOTICE`](NOTICE) acompaña las copias y las versiones
cambiadas, dices qué cambiaste, y quien recibe un producto hecho con esto debe poder encontrar ese aviso. La línea para copiar:

> Based on Lázaro by Juan Manuel Young Hoyos, Project Olivaw: https://github.com/Project-Olivaw/Lazaro
