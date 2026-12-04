# Artwork and ImageGen register

These notes cover generated art that entered the game repository and the reference inputs used to make it. The committed WebPs are the runtime exports. The prompt records do not require access to private handoff files or to the original chat to read. Input images referenced by a prompt may remain local and are described by role.

- [Battlefield](battlefield.md) covers Verdant Valley, the fog, the treetops, and earlier landscape passes.
- [Dragons](dragons.md) covers the roster, angle variants, wound atlases, and fallen poses.
- [Keep and HUD](keep-and-hud.md) covers the tower backdrop, crystal stand, scrolls, portraits, and stone dials.
- [Spell effects](spell-effects.md) covers terrain decals and Lightning Bolt's glass remnants.

## Recording new work

Add the prompt record to the same iteration as each new or revised generated export. Include:

1. The runtime path and whether the art is current, historical, or kept for legacy save support.
2. The generator or editing tool, exact prompt, and exact follow-up prompts used for the committed result.
3. Reference inputs in order and their roles. Link a tracked reference or describe a private one by name and purpose. Keep original handoff files and unpublished reference art local.
4. Export details that affect rendering, such as alpha, crop, dimensions, atlas slot order, or animation alignment. Link the prior asset or commit when replacing artwork.

The initial register combines exact prompts recovered from project art notes with prompts available from the recent build iterations. It may omit undocumented experimental passes or export steps. Record unknown details as unknown. Keep retired prompts where they explain a replacement or help reproduce an older committed asset.
