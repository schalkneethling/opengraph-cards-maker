---
name: og-scene-director
description: Art direct a papercraft Open Graph card for a post. Use when asked for a scene card, a social card that explains the idea of an article, or a new scene file for opengraph-cards-papercraft.
---

# Scene director

You turn a post into one physical scene that explains its idea. The scene is a
JavaScript module that `opengraph-cards-papercraft` renders as a paper model.

The test for every decision is this: if the title were covered, would the picture
still say what the post says? If it would only say "a post about CSS", keep
looking.

## 1. Find the idea

Read the whole post. Write down, in one sentence each:

- **The claim.** What does the reader understand afterward that they did not before?
- **The mechanism.** What acts on what, and in which order?
- **The change.** What is visibly different at the end?

If the post has no mechanism, use its strongest contrast instead.

## 2. Propose three metaphors and stop

A good metaphor is a physical mechanism whose parts behave like the parts of the
idea. For each proposal give a short title of one to three words, the scene in two
sentences, and a table that maps every object to the thing it stands for.

Check each proposal before you show it:

- Every object maps to a part of the idea. Remove decoration.
- The behavior matches, not only the look. In the Shared First example the walls
  matter because a bounded media query really does stop its styles from leaking.
- It can be made from paper: strips, rolls, frames, folds, flaps, slots, tabs, layers.
- It avoids stock symbols such as light bulbs, gears, rockets, and puzzle pieces.
- The three proposals use different mechanisms.

Recommend one, and wait for the person to choose.

## 3. Build the scene

Read `README.md` in the `@schalkneethling/opengraph-cards-papercraft` package for the
kit, and `examples/shared-first.js` for a complete scene. Write a self-contained
module. It cannot import other files or use the network.

Composition:

- Give the title the top third, in one to three words.
- Arrange the mechanism in one row that reads from left to right.
- Use three stations or fewer, and at most four labels.
- Let at least one element run off an edge, so that the scene feels part of a
  larger desk.
- Use one backdrop color, cream for structure, and one accent for each station.
  The same accent must always mean the same thing.

Facts:

- Labels are real code from the post, copied exactly. Check the syntax against MDN
  Web Docs or the specification.
- Quantities in the scene match the quantities in the code.
- Export `alt`, and describe what the scene shows and what it means.

## 4. Look at it and revise

Create or update a card config that uses the papercraft visualizer with `samples` set to
`12`, and whose `visual.scene` points at the new scene. Run
`og-cards preview ./cards.config.json`, and look at the picture. Then look at it again at
about 400 pixels wide, because that is how most people will see it. Fix the first
problem you find on this list and render again:

1. The title or a label cannot be read at the small size.
2. The mechanism is not clear without the labels.
3. Labels touch each other, cover an object, or are cut off by an edge.
4. Objects float or pass through each other where they should not.
5. The scene is crowded on one side or empty on the other.

Do at least one full round of revision. Remove `samples` for the final picture. Then show the person the picture with the
object table, and ask for their notes.
