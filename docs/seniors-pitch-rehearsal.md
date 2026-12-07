# Windows client pitch rehearsal

From the Seniors checkout run `pwsh -NoProfile -File scripts/rehearse-seniors-pitch.ps1 -Show`. Omit `-Show` for the headless check. Install project dependencies first. The launcher uses Node, npm, PostgreSQL 16 and Chrome. Override `-PostgresBin` and `-Chrome` for other installation locations. It downloads a pinned browser driver, builds a temporary source copy, creates a fresh UTF-8 database and starts the app on loopback. Services stop when the rehearsal ends.

1. The teacher preview shows the numbered Photosynthesis lesson. Its unique suffix identifies this run's Class 10 A Science lesson.
2. In the student window, open Learn and the same lesson. Confirm the teacher explanation beginning "Leaves convert light energy".
3. Open Classwork, choose Graded and open the Leaf structure worksheet with the matching suffix. Read the evaluation and feedback. The automated run leaves the student on this evaluation and the teacher on the preview.
4. Press Enter in the launching terminal to end the demonstration.

Setup publishes, submits and grades using normal application requests. Chrome verifies the rendered topic in both roles, the worksheet in Graded and the feedback in the evaluation. Each role keeps its own session. A successful run prints three visible-content confirmations. Allow any login rate limit to expire normally.

Add -RestoreDrill to dump and restore the disposable database and validate record counts. Add -ProfileRoster to measure the admin roster endpoint with 300 and 1,500 extra synthetic students. Neither option uses an existing school database.
