# Mini-golf course generation domain

This branch adds a course-specific strict plan schema and deterministic preflight
validator at `domain.ts`. It is a separate spatial lane; it does not alter the
Tripo pet photo workflow or the existing accessory/hard-surface plan.

## Current scope

- Course vocabulary and theme/palette allowlists.
- Tee, cup, terminal green, ordered fairway/ramp/bridge terrain ribbons.
- Bounded terrain patches and explicit collision role tables.
- Conservative swept collision footprints for rotating obstacles.
- 5 cm raster connectivity from tee to cup with ball clearance.
- Width/collision and hazard coverage checks; bridge end/span checks.

## Validation endpoint

An admin-only endpoint is added to the existing spatial-generator router:

`POST /api/spatial-generator/minigolf/validate`

It is disabled unless both `INHOUSE_SPATIAL_GENERATOR_ENABLED=true` (existing
router gate) and `MINIGOLF_COURSE_VALIDATION_ENABLED=true`. It only validates a
submitted plan; it does not call a model, charge PupCoins, generate a mesh, or
publish assets.

## Willow workshop

Signed-in administrators can open Create → Mini golf. The desktop flow copies
a design prompt for MiniMax Code. Paste the returned JSON or load the file.
The browser creates closed lofts from the supplied profiles, previews the asset
and exports a GLB with a 4 m turf tile. Build in Millbrook transfers only the
validated design through a URL fragment. Anyone given the fragment can read it.
No pet assets, storage credentials or user prompts are embedded by the app.
Millbrook can save the design locally and sends it to the room when hosting.

The mesh format deliberately uses one W landmark above a fixed arch, leaving a
clear corridor. The rest of the course uses snap pieces. This format is separate
from the arbitrary ribbon planner and does not require the Blender service.

## Optional direct generation

POST /api/spatial-generator/minigolf/mesh uses the existing admin guard.
Enable INHOUSE_SPATIAL_GENERATOR_ENABLED and MINIGOLF_M4_ENABLED and supply
MINIMAX_API_KEY on the server only. Independent API billing may apply.
MINIGOLF_M4_DAILY_LIMIT defaults to one upstream attempt per UTC day per
process, max 20. Restarts reset this counter and multiple instances have
independent budgets. Use a provider spending limit for a deployment-wide cap.
Duplicate successful briefs are cached per administrator in memory for 24 hours.
Failed attempts consume budget and never retry automatically.

Run node --import tsx --test tests/minigolf_mesh.test.mjs for offline checks.
