# Creative instructions

Written and owned by GPT and the founder. The app only reads them.

Each folder is one set. To try a new direction, copy `starter`, rename the folder and edit the files. No code changes or rebuild are needed; the next message uses the new words.

| File | Used for |
|---|---|
| `partner.md` | Every message. Required |
| `story.md` | Developing ideas, characters and world |
| `continuity.md` | Checking against canon |
| `visual.md` | Framing, colour, light and pose |
| `sequence.md` | Laying a scene out as pictures |
| `revision.md` | Rewriting something that exists |

Only `partner.md` and the one file that fits the message are sent. Text inside `<!-- -->` is never sent. Keep each pair under 40 KB: every word is paid for on every message.

Conversations use the set named in `PARTNER_INSTRUCTIONS` in `.env.local`, or `starter`. The Compare page can use any set. The app adds the reply format itself, so leave that out.

## Test cases

The Compare page imports a `.json` file like this:

```json
[
  {
    "title": "Short name for the case",
    "task": "story",
    "message": "What the creator says",
    "cards": [
      { "kind": "character", "title": "Name", "body": "Facts", "status": "canon", "secret": false }
    ],
    "notes": "What a good answer does. Never sent to the model."
  }
]
```

`task`: story, continuity, visual, sequence or revision. `kind`: premise, character, world, arc, scene, style or note. `status`: canon or idea. `secret`: true when the main character doesn't know it.
