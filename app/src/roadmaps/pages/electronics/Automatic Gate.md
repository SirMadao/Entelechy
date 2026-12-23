---
section: Projects
---
Step 11. Something comes close, the gate opens. It leaves, the gate closes. A sensor, a decision and a motor: the shape of most robots.

## Parts

Arduino Uno, HC-SR04, small servo, LED, 330 ohm resistor, breadboard, wires. Read [[Safe Wiring]] first.

| From | To |
|---|---|
| HC-SR04 VCC | 5 V |
| HC-SR04 GND | GND |
| HC-SR04 TRIG | Pin 6 |
| HC-SR04 ECHO | Pin 7 |
| Servo power (red) | 5 V |
| Servo ground (brown or black) | GND |
| Servo signal | Pin 9 |
| Pin 8 | 330 ohm resistor, then the LED's long leg |
| LED short leg | GND |

## Build it in this order

Test each one before the next.

- [ ] **Servo only:** move between 20 and 160 degrees
- [ ] **Sensor only:** print the distance ten times a second
- [ ] **Join them:** open below 15 cm, close otherwise
- [ ] **Stop the twitching:** open below 15 cm, close above 20 cm. See pattern 2 in [[Code Patterns]]
- [ ] **Light:** the LED is on while the gate is open

## Measuring the distance

Send a click of 10 microseconds on TRIG, then time the echo.

digitalWrite(trigPin, HIGH);
delayMicroseconds(10);
digitalWrite(trigPin, LOW);
long us = pulseIn(echoPin, HIGH, 30000);
float cm = us / 58.0;

**Why 58?** Sound takes about 29 microseconds to travel a centimetre, and it has to go there and back.

**Watch for zero.** When no echo comes back, pulseIn gives 0. That looks like something very close, and the gate would open for nothing. Only use a reading above 0.

## The test

Move something slowly to each distance in turn.

| Distance | Gate should be |
|---|---|
| 25 cm | Closed |
| 17 cm | Closed |
| 12 cm | Open |
| 17 cm | Open |
| 22 cm | Closed |

- [ ] Right all the way down, three times in a row

17 cm gives two different answers. If you can say why, you've understood it.

## Step 12: make it yours

Choose one, or invent something.

- A button that holds the gate open
- A buzzer that beeps before it moves
- A count of how many times it has opened
- A gate made of card, with a proper arm

Then show it to someone in 30 seconds: what it senses, what it decides, what it does.
