# Wyverwager project notes

Start here for a new session. These records preserve the decisions and references that explain the game as it evolves. Use the [root README](../README.md) to run the browser build.

| Record | Read it when |
| --- | --- |
| [Duel and presentation decisions](duel-design.md) | Changing gameplay, the battlefield, or the HUD |
| [Implementation and playtest notes](implementation.md) | Changing code, saves, camera behavior, or platform support |
| [Bug log and regression checks](bug-log.md) | Fixing a reported bug or checking what guards against recurrence |
| [Artwork and ImageGen register](art/README.md) | Generating, editing, or replacing committed game art |
| [Worldbuilding log](worldbuilding.md) | Developing the setting, campaign, towers, or duel traditions |

## Maintaining the record

- Update the relevant Markdown file in the same local commit as a meaningful decision or implementation change. Keep the current behavior easy to find and retain past decisions where they explain why the design changed.
- Label proposals, rejected directions, and open questions so a fresh session can distinguish them from settled direction and shipped behavior. Verify exact behavior against the code.
- For generated artwork, record the exact prompt and any follow-up prompt used to produce the committed asset. Include the reference inputs and roles, runtime path, export or atlas details, and which asset the revision replaces. Record missing historical information explicitly.
- Put durable design context here. Use [Wyverwager GitHub Issues](https://github.com/dlalande/wyverwager/issues) for actionable changes, bugs, improvements, and their status. Link the issue from these notes when it adds context. Keep worldbuilding ideas in the worldbuilding log until they have a concrete implementation task.
- Commit each finished iteration locally. Push when David identifies a milestone and asks to publish it.
- Keep original handoff files, private reference images, chat transcripts, and credentials out of the repository. Record selected project decisions and production prompts here using descriptive reference names where an input is local-only.

## Where the project stands

The playable build is an offline-capable, browser-first TypeScript duel against a computer opponent. **Wyverwager: Dragon Duels** is the current on-screen title. The single playable battlefield is Verdant Valley. Campaign progression, a world map, wizard customization, and online multiplayer are future scope. The original C# game informed the board, dragon shapes, mana, and visual behavior.
