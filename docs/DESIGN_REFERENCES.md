# Interface design: idea, decisions and references

## The idea

Fraud investigation is bookkeeping: someone follows money from account to account. The interface therefore looks like a ledger, with green paper, dark ink and ruled rows, and draws suspicious transfers as a **money trail**.

- Every account is a horizontal line and time runs from left to right.
- Every transfer is an arrow between two lines, with its amount. A longer pause takes more room.
- Money that returns to its starting account is drawn in red. A ring can be recognised without reading a number.

## What was decided, and why

| Decision | Reason | Reference |
|---|---|---|
| Alerts and the chosen alert stand side by side; the keys J and K move on | Analysts decide quickly and want everything in one place with few clicks | 1, 2, 6 |
| The money trail uses only lines and arrows, with the same transfers listed below it | Analysts avoided complex charts they did not know, and also found tables alone costly | 1 |
| The score is shown as a running total of the rules that apply, each with its facts | A score has to be explained by its signals | 1, 3 |
| Every rule has its own small sign: a loop, stairs, a row of strokes | A type of alert is recognised in a long list before it is read | own idea |
| Red is used for risk and for money that returns; green marks what can be used | A colour should have one meaning | 3 |
| The menu has words only and is darker than the page | Navigation should step back behind the work | 4 |
| Lines and space separate sections instead of boxes and shadows | Fewer borders leave more attention for the content | 4, 5 |
| The dashboard opens with one sentence and the next alerts to review, before any chart | The first question is "what do I do now?" | 3, 6 |
| Rows are banded, the first column is readable, active filters stay visible | Long tables are easier to follow | 2 |
| Atkinson Hyperlegible as typeface | It separates 0 from O and 1 from l and I, which matters for account numbers | 7 |

## References

These pages were read in December 2026. The kind of source is named because they do not carry the same weight.

1. Feedzai, *Show Me What's Wrong!*, a study with fraud analysts. **Research.** <https://arxiv.org/pdf/2410.00727v2>
2. Nielsen Norman Group, *Data Tables*. **Usability research.** <https://www.nngroup.com/articles/data-tables>
3. Facephi, *Design for fraud investigation* (Spanish). **Professional opinion.** <https://facephi.com/observatory/en/diseno-investigacion-fraude/>
4. Linear, on its [design refresh](https://linear.app/now/behind-the-latest-design-refresh) and [redesign](https://linear.app/now/how-we-redesigned-the-linear-ui). **Company report.**
5. *What makes an app look vibe coded*. **Opinion**, used as a list of things to avoid. <https://dev.to/alichherawalla/what-makes-an-app-look-vibe-coded-5142>
6. Alloy, *What Investigations helps you do*. **Product documentation.** <https://help.alloy.com/en/articles/16818485-what-investigations-helps-you-do>
7. Braille Institute, *Atkinson Hyperlegible* (SIL Open Font License 1.1), installed from Fontsource and served by the application itself.

Known only from search summaries, not read in full: the paper [GUDIE](https://arxiv.org/pdf/2108.09200) on graph exploration for fraud analysts, [Mark Lombardi](https://en.wikipedia.org/wiki/Mark_Lombardi)'s drawings of financial networks as inspiration, [Bloomberg](https://www.bloomberg.com/company/stories/how-bloomberg-terminal-ux-designers-conceal-complexity) on its terminal, and [Palantir Blueprint](https://github.com/palantir/blueprint).

No code, picture or text was copied from these sources.

## Limits

The design was checked with automatic accessibility rules and by looking at every page. It was not tested with real investigators, so its benefit for them is an assumption based on the references.
