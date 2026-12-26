# What was tested

| What | How | Where |
|---|---|---|
| Turning on every library tweak, checking it, undoing it and comparing with before | Real settings | Windows Server 2022 and 2025 in GitHub Actions |
| Services, scheduled tasks, driver list and backup, crash list, health check | Real | Same |
| Game mode: notices a program, changes the plan and priorities, puts them back | Real, with a small test program as the game | Same |
| DNS speed, PresentMon starting | Real | Same |
| Installing and opening the app | Real | Same |
| FPS math, before and after comparison, ping math, Steam files, undo after errors | Automatic tests with made-up data | Any PC |
| Every new page | Opened in the real app with made-up data, on Linux | Development machine |

Run them with `npm test`. `npm run test:library` and `npm run test:windows` change real settings, so they refuse to run
outside CI.

## Not tested

- FPS in a real game, and whether any tweak changes it
- Graphics temperature and fan on a real graphics card (the test machines have none)
- Ping, jitter and loss (the test machines block ping), and the speed test
- Finding games from each store (none are installed there), and game mode with a real game
- Repairing Windows, and turning on TRIM
- Windows 10 and 11 Home or Pro, laptops, ARM
