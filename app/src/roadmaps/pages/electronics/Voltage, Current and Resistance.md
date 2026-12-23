---
section: Circuits
---
| Word | What it is | Measured in | Water picture |
|---|---|---|---|
| Voltage | The push | Volts (V) | Pressure |
| Current | How much flows | Amps (A), or milliamps (mA) | Litres a minute |
| Resistance | How hard it is to flow | Ohms | A narrow pipe |

> **Ohm's law**
> Voltage = current x resistance. So current = voltage ÷ resistance.

## The one you will use most

What current flows through a red LED on a 5 V pin with a 330 ohm resistor?

1. The LED uses up about 2 V, so the resistor has 5 - 2 = 3 V across it
2. 3 ÷ 330 = 0.009 A, which is 9 mA
3. An Uno pin is comfortable up to about 20 mA, so that's fine

With 220 ohm it is about 14 mA: brighter, still fine. With no resistor nothing limits the current, and the LED or the pin can burn out.

Blue and white LEDs use up about 3 V, so they get less current from the same resistor.

## A circuit is a loop

Current has to get back to where it started. No path to ground means nothing happens, however good the rest looks.

- **Series:** one after another. The same current goes through each part
- **Parallel:** side by side. Each part gets the same voltage

## Voltage dividers

Two resistors in a row share the voltage in proportion. With two equal ones on 5 V, the middle sits at 2.5 V.

A dial is a divider you can turn. A light sensor with a fixed resistor is a divider that light can turn. That is how nearly every simple sensor works.

## Practise

- [ ] A red LED, 5 V and a 1,000 ohm resistor. What current? (3 mA)
- [ ] You want about 15 mA through a red LED on 5 V. Which resistor? (200 ohm, so use 220)
- [ ] A 10k and a 10k across 5 V. What is in the middle? (2.5 V)
- [ ] analogRead gives 256. How many volts? (About 1.25 V)
