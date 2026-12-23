/**
 * Starter 12-step plans for Skills (D-082), for a skill that has no plan from
 * a routine file. General beginner material: Dan's own plan is data and loads
 * from a file (D-072), and a plan of his own always replaces the starter.
 */
import type { Step, TrackBody } from "./tracks";
import type { Skill } from "./skills";

type Row = [goal: string, practice: string, test: string, resource?: [name: string, url: string]];

const PIANO: Row[] = [
  ["Find C", "Find middle C. Play C to G and back slowly with each hand. Use your right thumb for C, then your left little finger.", "Find three Cs. Play C to G and back twice with each hand without a wrong note."],
  ["Steady beat", "Play C to G with a click at 60 bpm. One note a beat, then hold each note for two.", "Stay with the click for 16 beats, twice."],
  ["Read skips", "Read and play steps and skips from C to G. Say whether each one is a step or a skip before you play it.", "Play a new eight-note line twice without stopping."],
  ["First phrase", "Choose a tune you like and learn its first four bars. Right hand only, two bars at a time.", "Play the four bars from memory twice."],
  ["Full melody", "Learn the rest of the melody in short groups. Repeat each join five times before moving on.", "Play the whole melody twice with at most one wrong note each time."],
  ["Both hands", "Loop four bars with both hands at 60 bpm. Hold one low note for each bar under the tune.", "Play the four bars three times without stopping or missing a left-hand change."],
  ["Bass notes", "Find the lowest note of each bar and play just those in time. Say each name as you change.", "Hit every change on time three runs in a row."],
  ["Join hands", "Add the bass notes under the whole melody, slowly. Go back two notes before every slip.", "Play the first half with both hands three times without a pause."],
  ["Smooth shifts", "Practise each hand move on its own. Look at the next place before your hand leaves.", "Make every move on time in two of three runs."],
  ["Dynamics", "Play the tune louder than the bass. Then try one quiet bar and one loud bar.", "Record a take where the tune is clear over every bass note."],
  ["Full take", "Record the whole piece without stopping. Listen back and choose one bar to fix.", "Record one take with no restart and at most two wrong notes."],
  ["Performance", "Play the piece for someone, or as if you were. Warm up once, then keep going whatever happens.", "Perform it once from start to finish with a steady beat."],
];
const lichess = (name: string, theme: string): [string, string] => [name, `https://lichess.org/training/${theme}`];
const CHESS: Row[] = [
  ["Loose pieces", "Find two undefended pieces in a puzzle. Name what attacks and what defends each one.", "Solve four of five without guessing.", lichess("Hanging piece puzzles", "hangingPiece")],
  ["Mate in one", "Solve three mates in one. Check each escape, capture and block before you move.", "Get five in a row right.", lichess("Mate in one puzzles", "mateIn1")],
  ["Safe moves", "Replay two positions from your last game. Before each move, look for every capture your opponent would have.", "In four of five positions, choose a move that loses nothing."],
  ["Double hits", "Solve three puzzles where one move makes two threats. Say both threats aloud.", "Solve four of five and name both threats.", ["Mixed puzzles", "https://lichess.org/training"]],
  ["Knight forks", "Solve five knight forks. Name both targets.", "Solve four of five new forks and name both targets before moving.", lichess("Fork puzzles", "fork")],
  ["Pins", "Solve three pins. Trace the line through the pinned piece to what is behind it.", "Solve three of four and say what was behind each pinned piece.", lichess("Pin puzzles", "pin")],
  ["Defence", "In three positions, name the threat first. Then compare moving, defending and a bigger threat.", "Find the right defence in three of five.", lichess("Defensive move puzzles", "defensiveMove")],
  ["Development", "Play the first eight moves for both sides. Take the centre, bring out knights and bishops, then castle.", "Castle with three pieces developed by move eight, twice, losing nothing."],
  ["Queen mate", "Mate a lone king with your king and queen. Check for stalemate before every move.", "Deliver mate twice without a hint or a stalemate.", ["Checkmate practice", "https://lichess.org/practice"]],
  ["Pawn races", "Set up two king and pawn endings. Predict whether the pawn queens, then play it out.", "Predict three of four correctly.", ["Endgame practice", "https://lichess.org/practice"]],
  ["Mate in two", "Solve two mates in two. Name the best defence before your first move.", "Solve three of five full lines without a hint.", lichess("Mate in two puzzles", "mateIn2")],
  ["Mixed tactics", "Solve five puzzles with no theme shown. Tag each miss with the pattern you did not see.", "Solve seven of ten in one week.", ["Mixed puzzles", "https://lichess.org/training"]],
];
/** One step of the electronics roadmap each: its core lessons, then a test. */
const LESSONS: [string, string] = ["Paul McWhorter's Arduino tutorials", "https://toptechboy.com/?p=91"];
const ELECTRONICS: Row[] = [
  ["Blink", "Watch lessons 1 and 2 and build along. Then set both delays to 500 and say how fast it will blink before you upload.", "Count five full blinks in five seconds, and say which leg of an LED goes towards plus.", LESSONS],
  ["Breadboard", "Lessons 3 and 4. Build an LED and resistor on the breadboard, with the pin and the delay in named variables.", "Take it apart and rebuild it without the video. Say what the resistor does.", LESSONS],
  ["Brightness", "Lessons 8 and 9. Fade an LED with analogWrite, then work out its current with Ohm's law.", "Show four brightnesses. Work out the current for a red LED, 5 V and 330 ohm: about 9 mA.", LESSONS],
  ["Read a voltage", "Lessons 10 and 11. Read a voltage on A0 and print it. Turn the reading into volts.", "Say what 0, 512 and 1023 mean in volts, then check one on the screen.", LESSONS],
  ["Dial and decide", "Lessons 12 and 13. Read a dial and light an LED past a value you choose. Change the value and predict what happens.", "Predict the LED correctly for six dial positions.", LESSONS],
  ["Dimmer", "Lessons 14 and 15. Set an LED's brightness with the dial. Then blink it with a for loop.", "The dial goes smoothly from off to full. A loop blinks exactly five times.", LESSONS],
  ["Night light", "Lesson 25. Read the light sensor and write down its value in light and in shade. Pick a limit between them.", "Cover and uncover the sensor three times. The LED is right every time.", LESSONS],
  ["Button", "Lessons 27 and 28. Make one button turn an LED on, then off.", "Ten presses, ten changes. Explain why a press reads LOW with a pull-up.", LESSONS],
  ["Servo", "Lessons 30 and 31. Move the servo, then steer it with the dial from 20 to 160 degrees.", "Reach both ends and the middle within a few degrees.", LESSONS],
  ["Distance", "Lessons 53 and 55. Read the distance sensor and print centimetres ten times a second.", "Read 10, 30 and 100 cm, each within 1 cm.", LESSONS],
  ["Automatic gate", "No lesson: join the sensor and the servo. Open below 15 cm, close above 20 cm, and ignore a reading of 0.", "At 25, 17, 12, 17 and 22 cm the gate is closed, closed, open, open, closed.", ["Smoothing readings", "https://docs.arduino.cc/built-in-examples/analog/Smoothing/"]],
  ["Make it yours", "Change the gate in one way nobody told you to, such as a button that holds it open or a buzzer that warns.", "Show it in 30 seconds. Say what it senses, decides and does.", ["Arduino examples", "https://docs.arduino.cc/built-in-examples/"]],
];
const SPEAKING: Row[] = [
  ["Introduction", "Record a 30-second introduction. Say your name, one interest and why it matters to you.", "Finish in 25 to 35 seconds without a script."],
  ["Eye contact", "Talk for one minute to the camera or a mark on the wall. Look away only between sentences.", "Hold your gaze for three full sentences in a row."],
  ["Pauses", "Deliver a one-minute opening with two pauses. Count two beats in each.", "Give a one-minute opening with two deliberate pauses and no filler in either gap."],
  ["Pacing", "Read one paragraph at three speeds. Then tell it in your own words at the middle one.", "Speak for one minute at a pace you can follow when you listen back."],
  ["Structure", "Plan a talk as one point, two reasons and an ending. Speak from four words, not sentences.", "Give a two-minute talk in that order without notes."],
  ["Story", "Tell a true story in 90 seconds. Start in the middle of the action.", "Tell it twice, with the same ending both times."],
  ["Emphasis", "Choose one word to stress in each sentence. Overdo it once, then halve it.", "Listen back and pick out the key word of every sentence."],
  ["Gestures", "Talk standing up with your hands free. Use one gesture for each main point.", "Record two minutes with no fidgeting."],
  ["Explain", "Explain something technical to someone who has never met it. Use one everyday comparison.", "They can say it back to you, or you can in one sentence."],
  ["Questions", "Answer three surprise questions, one minute each. Pause before every answer.", "Answer all three without starting on a filler word."],
  ["Rehearsal", "Rehearse a three-minute talk twice. Change one thing between the two.", "Score the second run higher than the first."],
  ["Final talk", "Give your three-minute talk to someone, or record it in one take.", "Finish in time, with a clear opening, two pauses and a planned last line."],
];

const PHILOSOPHY: Row[] = [
  ["Arguments", "Write one belief as two reasons and a conclusion. Then ask whether the conclusion really follows.", "Explain valid and sound with an example of your own for each.", ["Valid or Invalid?", "https://www.philosophyexperiments.com/validorinvalid"]],
  ["Socrates on trial", "Read half of Plato's Apology. Mark each place where Socrates gives a reason.", "Give Socrates' main defence in three sentences, then the best objection.", ["Plato's Apology", "https://classics.mit.edu/Plato/apology.html"]],
  ["Good and God", "Play Talking with God. Then write both sides of the Euthyphro dilemma.", "Explain the dilemma aloud in under a minute.", ["Talking with God", "https://www.philosophyexperiments.com/euthyphro"]],
  ["Results", "Answer the trolley cases from the gut. Then name the principle behind your answers.", "Give the best case for utilitarianism and the best case against it.", ["Should You Kill the Fat Man?", "https://www.philosophyexperiments.com/fatman"]],
  ["Duty", "Decide whether you would lie to protect a friend. Answer as Kant, then as a utilitarian.", "Say why Kant thinks lying is wrong even when it helps.", ["Kant's ethics", "https://1000wordphilosophy.com/2014/06/09/introduction-to-deontology-kantian-ethics/"]],
  ["Flourishing", "Pick one virtue you want. Describe too little and too much of it.", "Explain what Aristotle means by a good life, and why it isn't a feeling.", ["Aristotle's Ethics, Book I", "https://classics.mit.edu/Aristotle/nicomachaen.1.i.html"]],
  ["Strangers", "Play the Drowning Child. Then choose the premise you would reject and say why.", "Argue for the moral view you like least for two minutes, fairly.", ["The Drowning Child", "https://www.philosophyexperiments.com/singer"]],
  ["Doubt", "Read Descartes' first Meditation. Stop at the first sentence you disagree with.", "Name one thing you can't doubt and defend it against one attack.", ["Meditations 1 and 2", "https://earlymoderntexts.com/assets/pdfs/descartes1641_1.pdf"]],
  ["Knowledge", "Read the Gettier essay. Find the piece of luck in each example.", "Invent your own case of a true, justified belief that isn't knowledge.", ["The Gettier Problem", "https://1000wordphilosophy.com/2014/04/10/the-gettier-problem/"]],
  ["Free will", "Take one choice you made today. Say what caused it, and whether it was still free.", "Explain determinism, libertarianism and compatibilism in a sentence each.", ["Free Will and Free Choice", "https://1000wordphilosophy.com/2014/04/03/free-will-and-free-choice/"]],
  ["Machines", "Explain the Chinese room in your own words. Then write the best reply to it.", "Say whether a chatbot understands you, with one reason and one objection answered.", ["The Chinese Room Argument", "https://plato.stanford.edu/entries/chinese-room/"]],
  ["First essay", "Write 500 words on the question you liked most. One claim, one reason, one objection and a reply.", "A reader tells you your claim, your reason and the objection without asking you anything.", ["How to write an essay", "https://1000wordphilosophy.com/teaching/writing-essays/"]],
];

const PLANS: Record<Skill, { name: string; rows: Row[] }> = {
  piano: { name: "Piano", rows: PIANO },
  chess: { name: "Chess", rows: CHESS },
  electronics: { name: "Electronics", rows: ELECTRONICS },
  speaking: { name: "Public speaking", rows: SPEAKING },
  philosophy: { name: "Philosophy", rows: PHILOSOPHY },
};
const ORDER = Object.keys(PLANS) as Skill[];

/** The starter plan's fixed track ID, so setting it up on two devices makes one plan (tracks.ts, `isStarter`). */
export const starterId = (skill: Skill) => `00000000-0000-7000-8000-0000000b000${ORDER.indexOf(skill) + 1}`;

export function starterPlan(skill: Skill, start: string): TrackBody {
  const { name, rows } = PLANS[skill];
  const steps = rows.map(([goal, practice, test, link]): Step => ({ goal, practice, test, ...(link ? { resource: { name: link[0], url: link[1] } } : {}) }));
  return { name, order: 10 + ORDER.indexOf(skill), start, steps, lightWeek: null };
}
