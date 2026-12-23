---
section: Components
---
What each part does, how it goes in, and the usual mistake.

| Part | What it does | How it connects | Usual mistake |
|---|---|---|---|
| LED | Lights up | Long leg towards plus, with a resistor | Backwards, or no resistor |
| Resistor | Limits current | Either way round | Reading the colours wrong |
| Potentiometer | A dial | Outer legs to 5 V and GND, middle to an A pin | Middle leg on the wrong pin |
| Photoresistor | Resistance drops in the light | With a 10k resistor, as a divider | No second resistor |
| Push button | Joins two sides while pressed | Pin to one side, GND to the other, INPUT_PULLUP | Using two legs that are always joined |
| Active buzzer | Beeps by itself | Pin and GND | Expecting it to play a tune |
| Passive buzzer | Plays the note you send | Pin and GND, with tone() | Mixing it up with the active one |
| Servo | Turns to an angle | Signal to a pin, power to 5 V, ground to GND | Powering it from a pin |
| HC-SR04 | Measures distance with sound | 5 V, GND, TRIG and ECHO | TRIG and ECHO swapped |

## Photoresistor, wired

| From | To |
|---|---|
| 5 V | Photoresistor, first leg |
| Photoresistor, second leg | A0 **and** a 10k resistor |
| 10k resistor, other end | GND |

Wired this way, brighter means a higher number.

## Resistor colours you will meet

For the common four-band kind.

| Value | Bands |
|---|---|
| 220 ohm | Red, red, brown |
| 330 ohm | Orange, orange, brown |
| 1k | Brown, black, red |
| 10k | Brown, black, orange |

The fourth band, often gold, is how exact it is. Kits often have five-band ones, which read differently. If you aren't sure, measure it.

## My kit

Add each part when you first use it, with a link to the project.

-
