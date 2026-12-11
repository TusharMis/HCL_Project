# 05. Demo Video Script (2 to 3 minutes)

**Target length:** 2 min 40 s. **Format:** screen recording with voice-over. Pace: about 140 words a
minute, so the full script is roughly 370 words.

| Time | On screen | Voice-over |
|------|-----------|------------|
| 0:00–0:20 | Title card, then the README architecture diagram | "Banks lose money from fraud that is rare but expensive. This project builds the pipeline a fraud analyst would use: clean data, explainable rules, an Oracle star schema, and a Power BI investigation view." |
| 0:20–0:45 | Terminal: `python src/01_data_generator_and_cleaning.py`, then the summary block in `logs/cleaning_log.txt` | "The pipeline generates 50,000 realistic transactions with planted problems: duplicates, sign errors, nulls and midnight bursts. Cleaning removed 300 duplicates and 15 sign errors. All 84 fraud rows survived. The script checks that after cleaning." |
| 0:45–1:10 | Terminal: `python src/02_fraud_rules_and_evaluation.py`; the metrics table | "Three rules run on the clean data: high amount, velocity of three transactions in ten minutes, and odd-hour or merchant shift. Each one gets precision, recall, F1 and a confusion matrix against the true label. The combined engine catches 65 percent of fraud." |
| 1:10–1:35 | `sql/03` in SQL Developer, Q1 highlighted, then the output grid | "The same logic runs in Oracle. This is a RANGE window over ten minutes. It handles the midnight boundary because it works on full timestamps, not the time of day. Q2 uses LAG to compute the gap to the previous card transaction." |
| 1:35–1:50 | Results grid from `VW_RULE_PRECISION_RECALL` | "The SQL and Python agree on every rule count. That reconciliation runs as a check in the load script." |
| 1:50–2:30 | Power BI: Page 1 (KPI cards, trend, slicers), then Page 2 (rule table and confusion matrix) | "The executive page shows fraud rate, loss and average ticket, with slicers for date, hour, category and risk level. The rule page shows the trade-off. Velocity is precise. The amount rule has broad recall. Night-time shows up in the hour slicer." |
| 2:30–2:50 | Page 3: click a High-risk row, drill through to the investigation page with the card timeline | "The investigation view drills through from an alert to the card's full timeline, with the gap to each previous transaction. The High tier is 11 of 11 correct, so it is the candidate for automatic action." |
| 2:50–3:00 | Title card with GitHub link | "All code, SQL and documentation are in the repository. Thank you." |

## Notes for the presenter

* Keep the terminal font large. Run the Python scripts before recording so the output is cached
  and fast to show.
* If Oracle is not connected on the day, show the `sql/03` file and the expected results block in
  Part 5. Say that the SQL was checked for syntax and that expected results are listed for the first
  live run.
* Have the High-tier number (11 of 11) on screen during the close. It is the most memorable result.
