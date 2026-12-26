# How much proof there is

**No tweak in this app has been measured to raise FPS.** Nobody ran a before and after test on real gaming hardware for
this version, so the app gives no percentages. The FPS test on the Games page is there so you can measure your own PC.

| Verdict | Tweaks | What it means |
|---|---|---|
| proven | 48 | Changes a documented or visible Windows setting, and does what the text says. It does not mean "faster". |
| situational | 10 | Helps on some PCs, and can do nothing or cost something on others. |
| preference | 26 | A matter of taste. |

## How the FPS test decides

- Frame times come from PresentMon, per swap chain, so an overlay isn't mixed with the game.
- 1% low is the average frame time of the slowest 1% of frames, turned into FPS. 0.1% low needs at least 3,000 frames.
- A stutter is a frame that takes more than 2.5 times the typical frame and at least 8 ms longer.
- Before and after are compared with Welch's t-test at 95%. If the difference is smaller than the margin, the app says
  "no clear difference". With one run of each it never claims a result.

## Measured or estimated

| Number in the app | Where it comes from |
|---|---|
| FPS, frame times, GPU or CPU limit, time to screen | Measured by PresentMon |
| Click to screen | Only when PresentMon reports it for at least five clicks. Mouse and screen delay aren't included. |
| Ping, jitter, loss, speed, DNS time | Measured |
| Graphics temperature and fan | Reported by the driver. Shows nothing if the driver doesn't answer. |
