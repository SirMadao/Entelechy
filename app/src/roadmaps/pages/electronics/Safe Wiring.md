---
section: Circuits
---
An Arduino on a USB cable runs at 5 V, which won't give you a shock. What you can do is burn out a part, or make one hot enough to hurt.

## Every time

- [ ] Unplug the USB before you move a wire
- [ ] Every LED has a resistor
- [ ] 5 V and ground never touch directly
- [ ] Check which way round it goes: LEDs, servos, sensors and electrolytic capacitors all care
- [ ] Nothing metal is under the board

> **Hot, smelly or smoking?**
> Pull the USB out first and think second. Let it cool before you touch it.

## What a pin can manage

Keep each Uno pin to about 20 mA. [Around 40 mA is the most it can take](https://forum.arduino.cc/t/how-much-current-can-i-drain-to-an-uno-digital-i-o-pin/343906), and that is a limit, not a target.

| Part | Straight from a pin? |
|---|---|
| LED with a resistor | Yes |
| Small buzzer | Usually. Check its current |
| Servo's signal wire | Yes. Its power comes from 5 V, not a pin |
| DC motor | **Never.** A small one needs [100 to 200 mA just to start](https://learn.sparkfun.com/tutorials/driving-motors-with-arduino/all) |

## Motors and servos

- A DC motor needs a transistor or a driver chip, plus a diode to catch the kick when it stops
- One small servo with nothing on its arm is usually fine from the board's 5 V. If the board restarts when it moves, the servo is taking too much
- With a separate supply, join its ground to the Arduino's ground. Don't join its plus to the board's 5 V

## Leave these alone

- Anything that plugs into the wall, including opening up a charger or power supply
- Loose lithium cells without a proper charger and protection. Use a USB power bank or AA batteries
- Soldering by yourself the first time. Get someone to show you, open a window and wear eye protection
