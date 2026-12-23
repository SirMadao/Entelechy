---
section: Code
---
## The two parts of every sketch

- **setup()** runs once. Say what each pin is for
- **loop()** runs over and over, thousands of times a second if nothing slows it down

## The commands that do most of the work

| Command | What it does |
|---|---|
| pinMode(8, OUTPUT) | Pin 8 will send. Use INPUT_PULLUP for a button |
| digitalWrite(8, HIGH) | On. LOW is off |
| digitalRead(2) | HIGH or LOW |
| analogWrite(9, 128) | About half brightness. From 0 to 255 |
| analogRead(A0) | A number from 0 (0 V) to 1023 (5 V) |
| delay(500) | Wait half a second and do nothing else |
| Serial.begin(9600) | Start talking to the computer. Goes in setup() |
| Serial.println(x) | Show the value of x |

analogWrite only works on pins marked with a ~ on an Uno: 3, 5, 6, 9, 10 and 11.

## Turning one range into another

- **Volts from a reading:** reading x 5.0 / 1023
- **Brightness from a dial:** reading / 4
- **Angle from a dial:** map(reading, 0, 1023, 20, 160)

Write 5.0, not 5. With whole numbers only, the board throws away everything after the point.

## Habits that save hours

- Name everything: ledPin, not 8
- Change one thing, upload, look
- Print it. If you aren't sure what a value is, stop guessing and show it
- Save a copy of every version that works

## The mistakes everyone makes

- A missing semicolon. The error often points to the line **after** it
- = sets a value, == compares two
- The Serial Monitor set to a different speed from Serial.begin
- The wrong board or port chosen under Tools
