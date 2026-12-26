# Who says what

The talk takes about 16 minutes, including two and a half minutes of live demonstration. The full text for every slide is in the speaker notes (Presenter View: Alt+F5).

| Speaker | Slides | Topic | Time |
|---|---|---|---|
| Zaka Ullah Waheed | 1 to 6, then 22 and 23 | The problem, the idea, and the conclusion | 4.5 min |
| Syed Hammad Ali Shah | 7 to 11 | OrientDB, data model, constraints, transactions | 3.5 min |
| Syed Hassan Raza | 12 to 16 | Ring query, rules, score, results | 3 min |
| Saif Ullah Awan | 17 to 21 | Architecture, live demonstration, speed, security | 5 min |

## What can be clicked

| Slide | Click |
|---|---|
| Every slide with a menu at the bottom | The four part names jump to that part |
| 2, 7, 12, 17, 23 | The four boxes jump to a part |
| 3 | The transfer that the audience suspects. All three lead to the answer |
| 9 | Any class of the data model. Then another class, **Back** or **Continue** |
| 19 | A picture to see it large, or **Open the live application** |

On a detail slide (opened by clicking a class or a picture), use its buttons. The space bar and the arrow keys would end the show there.

## Slides that build up

Slides 5, 10, 11, 13, 15, 18 and 21 show one step for each click. The notes mark the moment with "(Click)".

## Names

The names, the instructor and the university are in `team.json`. After a change, run in the project folder:

1. `node presentation\build_slides.js`
2. `powershell -ExecutionPolicy Bypass -File presentation\finish_slides.ps1`

Or change them in PowerPoint on slides 1, 2, 7, 12, 17 and 23 and in the notes. Building again overwrites changes made in PowerPoint.

## Questions the audience may ask

- **Is OrientDB faster than MySQL?** We do not know. We measured only OrientDB.
- **Does it catch real fraud?** Not tested. The data is invented, and we planted the cases ourselves.
- **Who decided the points?** We did, by judgement. The next step would be to learn them from decided cases.
- **Why not only a relational database?** It can answer these questions. The graph makes paths of unknown length easier to ask for, and the records already store their links.
- **What if the backend's database password is stolen?** The thief could read the business data and change some fields, such as a customer's name or a balance. A changed balance no longer matches its payments, and our validation script finds it. The account cannot change past payments, delete evidence, or touch the schema, the roles or the audit log.
