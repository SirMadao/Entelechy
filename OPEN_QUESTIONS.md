# Open questions

Unresolved questions and problems. When one is answered, move the answer into [DECISIONS.md](DECISIONS.md) (if it is a decision) or the relevant document, then mark it resolved here with a link.

Priority: **P0** blocks the brief · **P1** blocks research · **P2** can wait.

## Identity and scope

- **Q1 (P0).** Who is Entelechy for? Only Dan, forever? Or might it one day be shared with friends or released as a product? This changes architecture, privacy and cost more than any other answer.
- **Q2 (P0).** Is the assistant still called Nexus after the rename, or should it get a name that fits Entelechy?
- **Q3 (P0).** What were Euly's biggest failures? Why start again rather than evolve Euly? Which Euly modules did Dan actually use every week, and which were built but ignored?
- **Q4 (P0).** If the first release could do only three things brilliantly, what would they be?
- **Q5 (P1).** "Comprehensive" risks building twelve half-finished modules. Which areas are core and which can wait a year?
- **Q6 (P1).** What does "evolving alongside me throughout my life" mean in practice? Should Entelechy plan for university, career and adult life now, or design for the next two years and migrate later?

## Daily use

- **Q7 (P0).** Walk through an ideal day with Entelechy: morning, school, training, evening. When and where (PC or phone) is it opened, and for what?
- **Q8 (P1).** How much manual entry will Dan honestly tolerate per day? Five minutes? Thirty seconds?
- **Q9 (P1).** Which tools does Dan use today that Entelechy must replace, and which must it merely connect to?

## Platforms and integrations

- **Q10 (P0).** Which devices must it run on: Windows PC, iPhone, iPad, Apple Watch, Mac, web browser anywhere?
- **Q11 (P1).** Apple Health has no web API. Reading it reliably probably means a native iOS app (and a paid Apple Developer account, about £79/year). Is Dan willing to accept that, or is health data a later phase?
- **Q12 (P1).** Beyond Google Calendar, Apple Health and Chess.com, which integrations matter? (Strava, Spotify, Lichess, GitHub, Anki, Duolingo, banking, school systems, Google Sheets…)
- **Q13 (P1).** Should Entelechy write to Google Calendar (for example, schedule study blocks) or only read from it?

## Nexus

- **Q14 (P1).** What should Nexus actually do day to day? Briefings, answering questions about Dan's data, logging by chat, planning, coaching, nagging?
- **Q15 (P1).** What data must Nexus never see or send to an AI provider (journal, health, finance)?
- **Q16 (P1).** What monthly budget is acceptable for AI usage? £0, £5, £20?

## Progression

- **Q17 (P1).** Which Euly progression rules stay: the daily XP cap, the level curve, "XP measures effort, mastery needs evidence", no streak multipliers?
- **Q18 (P1).** How "game-like" should it look and feel: subtle progress bars, or a full RPG character sheet with attributes, classes, avatar and quests?
- **Q19 (P2).** Should health and fitness earn XP? If so, how do we avoid rewarding overtraining or under-sleeping?

## Data, privacy and money

- **Q20 (P1).** Where should data live: only on Dan's devices, in a cloud Dan controls, or with a hosted provider? How important is offline use?
- **Q21 (P1).** What is the overall budget for hosting, accounts and services?
- **Q22 (P2).** Should Euly's data be migrated into Entelechy?

## Design

- **Q23 (P1).** Which visual direction: keep Euly's futuristic cockpit, go calmer and more minimal, lean into the classical "Entelechy" theme (Greek, philosophical), or something else? Any reference apps or images?
- **Q24 (P2).** Does Entelechy need a logo and brand before design work starts?

## Process

- **Q25 (P1).** Do the proposed roles in [AGENTS.md](AGENTS.md) fit? How does ChatGPT's work reach the repository (Dan pastes it in, or ChatGPT opens pull requests)?
- **Q26 (P1).** What timeline is realistic around school and exams? Is there a target date for a first usable version?
- **Q27 (P2).** Should the Euly repository be archived once Entelechy is under way?
