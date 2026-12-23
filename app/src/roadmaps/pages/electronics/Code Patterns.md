---
section: Code
---
Four patterns that turn up in nearly every project. Type them yourself, then change them.

## 1. Remember a state

One press for on, one for off. Act only when the button **changes**.

int now = digitalRead(buttonPin);
if (now == LOW && before == HIGH) { lightOn = !lightOn; delay(30); }
before = now;
digitalWrite(ledPin, lightOn ? HIGH : LOW);

The short delay ignores the button's bounce, when the contacts flicker for a few thousandths of a second. "before" starts as HIGH, and it has to be made outside loop() or it forgets.

See also: [state change example](https://docs.arduino.cc/built-in-examples/digital/StateChangeDetection/) and [debounce](https://docs.arduino.cc/built-in-examples/digital/Debounce/).

## 2. Two limits instead of one

With one limit, a reading that wobbles around it switches on and off like mad. Use a gap.

if (cm < 15) isOpen = true;
if (cm > 20) isOpen = false;

Between 15 and 20 it stays as it was.

## 3. Wait without stopping

delay() freezes everything, buttons included. Check the clock instead.

if (millis() - last >= 500) { last = millis(); ledOn = !ledOn; }

"last" is an unsigned long, made outside loop(). See [Blink Without Delay](https://docs.arduino.cc/built-in-examples/digital/BlinkWithoutDelay/).

## 4. Smooth a jumpy sensor

Take a few readings and use the average, or the middle one if some are wildly wrong. See [Smoothing](https://docs.arduino.cc/built-in-examples/analog/Smoothing/).

## Mine

-
