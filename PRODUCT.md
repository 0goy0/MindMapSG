# Product

## Register

product

## Users

Singapore university students (NTU/NUS/SMU/SIT and JC alumni) mapping and exploring their real social circles — hall neighbours, CCA teammates, tuition friends, family. They arrive curious, not task-driven: the product is something you wander around in, show a friend, and add people to over supper. Desktop-first for now.

## Product Purpose

MindMapSG renders Singapore as one living web of people. People are the only nodes; every line is a real relationship ("Hall 4 neighbours", "Cousins", "Hackathon teammates"). You start from one person, expand outward through who they actually know, group people by shared attributes (school, hall, hobby), and trace how any two people are connected. Success = the "oh wow, everyone is connected" moment, felt within the first minute.

## Brand Personality

Warm, playful, human. Three words: **friendly, alive, kampung**. It should feel like a scrapbook of friendships, not a network analysis tool. Copy is casual and Singapore-flavoured where natural. Emotional goal: delight and recognition ("that's so us"), never surveillance-creepy.

## Anti-references

- The generic AI-generated dashboard: dark navy + indigo accent, glassmorphism `backdrop-blur` panels, `rounded-2xl` everything, pill chips, Inter at default weights. This is exactly what the current UI looks like and what we are moving away from.
- Corporate org-chart / graph-analytics tools (Neo4j Bloom, enterprise BI look): cold, technical, dense.
- LinkedIn: professional-networking sterility.

## Design Principles

1. **People first, chrome last.** The map of friends is the hero; UI panels earn their place or get out of the way.
2. **Warmth over slickness.** When choosing between "impressive" and "endearing", choose endearing — color, copy, and motion should feel hand-made, not machine-generated.
3. **One thing moves at a time.** The map is calm and still; motion only happens as a direct, legible response to what the user just did.
4. **Relationships are the story.** How-you-know-someone (the edge, its color, its label) always reads more strongly than raw attributes.
5. **Show, don't explain.** A curious student should learn every interaction by doing it once, not by reading instructions.

## Accessibility & Inclusion

WCAG AA: body text ≥4.5:1 contrast, large text ≥3:1. Relationship types must never be distinguished by color alone (labels always accompany edge colors). Respect `prefers-reduced-motion` by collapsing camera glides and grow-in animations to fades. Keyboard access for all chrome (search, pickers, forms); the canvas itself is pointer-driven in v1.
