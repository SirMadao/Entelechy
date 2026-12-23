---
section: Code
---
> **Half and half**
> Find out which half works. Then halve the other one. Don't change three things at once.

## First minute

- [ ] Is it plugged in, and is the power light on?
- [ ] Did the upload finish without an error?
- [ ] Does the pin number in the code match the wire?
- [ ] Is there a ground wire, and is it in the right row?
- [ ] Is every part the right way round?

## Is it the code or the wiring?

- **Upload plain Blink.** If the board's own LED blinks, the board and cable are fine
- **Swap the clever part for something simple.** Turn the LED on in setup() and nothing else. Still dark? It's the wiring
- **Print the input.** If the number changes as you turn the dial, the wiring is fine and the fault is in the code

## What it's telling you

| What you see | Look at |
|---|---|
| Numbers jump about for no reason | A loose wire, or a pin connected to nothing |
| Always 0 or always 1023 | One outer leg isn't connected, or the wire is in the wrong row |
| A button that presses itself | No pull-up |
| The board restarts when something moves | The motor or servo needs its own supply |
| Distance is always 0 | TRIG and ECHO swapped, or nothing in range |
| Strange letters in the Serial Monitor | The speed doesn't match Serial.begin |
| Won't upload | Board, port, or something wired to pins 0 and 1 |

## Faults I have found

Write them down. You will meet each of them again.

| What I saw | What it was |
|---|---|
|  |  |
