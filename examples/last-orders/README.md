# Last Orders · Why is Kit back in the pub?

In [chapter three](chapters/chapter-03.md), Nell sees Kit’s body on the quay. Five chapters later, [the pub door opens](chapters/chapter-08.md).

> The bell rang. Kit walked into the pub and laid a length of rope on the bar.

A ghost would make a fine suspect. But the [outline](story.md) says Nell remembers a conversation. Let’s find the contradiction and fix it.

## Reproduce the error

Use Git and Node.js 18 or later. From an empty directory, get the sample and the version of [Story Skills](https://github.com/danjdewhurst/story-skills) used here.

```sh
git clone https://github.com/danjdewhurst/danjdewhurst.git profile
git clone https://github.com/danjdewhurst/story-skills.git
git -C story-skills checkout --detach fb06e849cf18ebd4c734c58da29f6461f48723a7
node story-skills/bin/story.js continuity profile/examples/last-orders
```

The command exits with status 1. Look for a line that starts with the text below. The full line also lists both file locations.

```text
error: chapters/chapter-08.md lists kit, who died in chapter-03; move posthumous appearances to mentions
```

The checker compares the fields between the `---` lines. [Kit’s record](characters/kit.md) says `died-in: chapter-03`. Chapter eight lists him under `characters`, which means he takes part in the scene. The checker cannot infer either fact from the prose.

## Give Nell the memory

Replace the contents of `profile/examples/last-orders/chapters/chapter-08.md` with this version.

```markdown
---
title: The Ship Inn
number: 8
characters:
  - nell
mentions:
  - kit
---

The bell rang. For a moment Nell could hear Kit again, the day he laid a length of rope on the bar.

“Feel that end, Nell. A blade leaves it smooth.”

She ran her thumb over the cut end in her pocket.
```

The new passage puts Kit in Nell’s memory. Moving `kit` to `mentions` records that choice for the checker. A change to the fields alone would leave readers with a dead man at the bar.

Run the same check again.

```sh
node story-skills/bin/story.js continuity profile/examples/last-orders
```

The command exits with status 0. Both runs warn that the story starts at chapter three and skips to chapter eight. This sample includes only those two chapters.
