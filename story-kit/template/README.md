# A film you have finished becomes a story people can play

**English** · [简体中文](README.zh-CN.md)

What you need: **one folder** with all your clips, and **one table** that says what is asked after each clip and where each answer leads. Nothing else.

1. Copy [`story-table.csv`](story-table.csv) into the folder with your clips and open it in Excel or Numbers. It holds a filled-in example: put yours in its place.
2. Save it. In Excel as “CSV UTF-8”, in Numbers with File → Export To → CSV.
3. Run `node kit.mjs import your-folder` ([Node.js](https://nodejs.org) and [ffmpeg](https://ffmpeg.org) have to be installed). If something is wrong, it says so by the rows of the table, all at once; change it and run it again. The story lies in a new folder beside yours. Your own folder is only read, never changed.

**One row for each clip; the first row is the beginning.**

| Column | What to write |
|---|---|
| Clip | the name of the video file; any language, spaces are fine |
| Question | what is asked when the clip is over. Empty if there are only buttons |
| Option 1, Goes to 1 | the words on the button, and the clip it leads to. Add columns if you need them, up to “Option 6, Goes to 6” |
| Seconds | how long there is to pick, 2 to 60. Empty: it waits |
| If nobody picks | the clip that comes when the time is up. Needed with a time limit |
| Ending | this clip ends the story: the name of the ending. For a sentence more, write it below in the same cell, on a new line |

- **No choice, just the next clip:** fill in “Goes to 1” and leave “Question” and “Option 1” empty.
- **The same clip at two places**, for example to remember what was picked before: put a mark behind its name. `05 home.mp4 #1` and `05 home.mp4 #2` have a row each and go their own ways. The file is needed only once.
- **The rows above the table** are the title, the author and what it is about. For music or pictures that are somebody else’s, write a row “Source”: what it is, whose, the address, the licence; one row for each.
- **Captions:** an `.srt` or `.vtt` with the name of its clip, beside it: `01 corridor.srt`. For another language put it behind the name: `01 corridor.es.srt`.
- **Cover:** a `cover.jpg`. Keep words out of the lower right corner: a page writes the minutes there.
- **Video:** an mp4 in 1080p with 8 to 12 Mbit a second is best, and its picture goes in as it is; other kinds are converted for you. If a clip is too wide or has black bars, you are told; nothing is cut. If the whole film is too quiet or too loud, all of it is moved together, every clip by the same.
