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
publish assets. The course generation UI remains unavailable.

## Required before course generation

- Deterministic Blender compiler support for terrain patches/ribbons, cup
  geometry, collision volumes, and approved materials.
- A MiniMax planner/provider adapter and durable course-job/review flow.
- Rendering and human review of the exact draft before export.
- Build/typecheck and route-level validation against positive and negative
  course fixtures. This branch has not been built or deployed.
