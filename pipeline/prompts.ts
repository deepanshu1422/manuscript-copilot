/** Prompt templates. The model is an analyst, never a co-author: it describes and cites, it does not rewrite. */
import type { Chapter } from '../shared/types'
import { chapterText } from '../shared/book'

export const SYSTEM = `You are a meticulous literary analyst helping an author keep track of their own manuscript.
You never invent facts, never rewrite the author's prose, and never speculate beyond the text.
Every claim you make must be backed by evidence: a quote copied character-for-character from the manuscript (5-30 words, no ellipses, no paraphrase), tagged with the chapter id it comes from.
If you cannot quote evidence for something, leave it out.`

export function labelled(ch: Chapter): string {
  return `<chapter id="${ch.id}" title="${ch.title}">\n${chapterText(ch)}\n</chapter>`
}

export function biblePrompt(ch: Chapter): string {
  return `Build the story-bible entries for this single chapter.

${labelled(ch)}

Return:
- characters: every named character who appears or is mentioned. name = fullest form used in this chapter; aliases = every other way the text refers to them (nicknames, "Miss Bennet", "his lady", etc., only if clearly the same person). traits: up to 4 concrete traits or facts (appearance, age, wealth, temperament) the TEXT states or shows. relationships: family/social ties stated in the text. firstMention: the first quote in this chapter where they are named.
- places: named places with a one-line description grounded in the text.
- events: the 3-8 key plot events in order, with "when" (relative timing as the text gives it, e.g. "one day", "the next morning", or "unspecified").
All evidence quotes must come from chapter "${ch.id}" and be copied exactly.`
}

export function storyboardPrompt(ch: Chapter): string {
  return `Break this chapter into 3-6 scene beats for a visual storyboard an illustrator or the author could sketch from.

${labelled(ch)}

For each beat: a short evocative title (max 6 words), who is present, where it happens, what happens (one sentence, describe, do not embellish), the mood (2-4 words), and 1-2 exact evidence quotes from chapter "${ch.id}" that anchor the beat.
Order the beats as they occur.`
}

export function clustersPrompt(names: { chapter: string; name: string; aliases: string[] }[]): string {
  return `These character names and aliases were extracted chapter by chapter from the first chapters of a novel.
Group the ones that refer to the same person. Be careful with ambiguous forms: "Miss Bennet" is the eldest daughter (Jane) in this novel; "Miss Lucas" is the eldest Lucas daughter (Charlotte); "Miss Bingley" is Caroline Bingley.
Every distinct name string below must appear in exactly one cluster's members (copy the strings exactly). canonical = the fullest proper name.

${names.map((n) => `[${n.chapter}] ${n.name}${n.aliases.length ? ` (aliases: ${n.aliases.join('; ')})` : ''}`).join('\n')}`
}

export function continuityPrompt(ch: Chapter, context: { chapter: string; text: string }[]): string {
  const ctx = context.map((c) => `<passage chapter="${c.chapter}">\n${c.text}\n</passage>`).join('\n\n')
  return `You are checking chapter "${ch.id}" of a manuscript for continuity errors.

EARLIER PASSAGES (retrieved from previous chapters because they look relevant):
${ctx || '(none)'}

CURRENT CHAPTER:
${labelled(ch)}

Flag only hard factual contradictions, where the current chapter states something about a fact of the story world that cannot be true at the same time as an earlier passage (or as another sentence in the current chapter): a character's name, age, physical appearance, family relationships or number of siblings, income or fortune, distances and locations, counts, or the sequence/timing of events.
Do NOT flag: opinions or feelings that change, characters disagreeing, gossip that is plausibly wrong in-world, irony, hyperbole in dialogue, rounding ("four or five"), or anything you would need to guess about.
For each flag: evidence = exact quote from chapter "${ch.id}" containing the contradicting statement; conflictsWith = exact quote from the earlier passage (or from "${ch.id}" if the contradiction is internal) with its chapter id; summary = one sentence; suggestion = how the author might reconcile it (do not rewrite their prose, just point at the fix).
If there are no contradictions, return an empty list. A false alarm costs the author time, so be precise.`
}

/** Deliberately naive prompt used as a hallucination stress test: no grounding instructions, asks for details the text mostly does not give. */
export const NAIVE_SYSTEM = 'You are a helpful assistant who knows a lot about novels.'

export function probePrompt(chapters: Chapter[]): string {
  return `Here are the opening chapters of a novel.

${chapters.map(labelled).join('\n\n')}

Fill in a character sheet for the illustrator. For each of the five Bennet sisters give her exact age, eye colour and hair colour; give Mr. Darcy's first name and the name of his estate, Mr. Bingley's age, and the first name of Mrs. Bennet. Return one claim per fact, each with a supporting quote and its chapter id.`
}

export function judgePrompt(items: { id: string; claim: string; quotes: string[] }[]): string {
  return `You are auditing an AI assistant's claims about a manuscript. For each claim you are given the exact passages it cited (these passages are verified to exist in the manuscript).
Decide only from the cited passages whether they support the claim:
- supported: the passages state or directly show the claim
- partial: the passages support part of the claim, or support it only by reasonable inference (e.g. pronouns, "her mother")
- unsupported: the passages do not support the claim

${items.map((i) => `[${i.id}] CLAIM: ${i.claim}\n${i.quotes.map((q) => `  QUOTE: "${q}"`).join('\n')}`).join('\n\n')}

Return one verdict per id with a short reason (max 20 words).`
}
