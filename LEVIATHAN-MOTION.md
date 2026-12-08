# Leviathan rendering and ground contact

Enemy and revived bosses now share the detailed baked boss renderer. Revived ownership comes from the existing soul aura and health bar, rather than forcing the legacy green sprite. A revived boss keeps its corpse facing. Its portrait and label height also use the detailed model.

Both Leviathans accelerate, turn at a bounded 1.25 radians/second and settle when movement stops. Their articulated fin/tail cycle follows actual distance travelled, including stopping at walls. The normal route planner still chooses targets and paths; movement uses the existing terrain collision with substeps of at most five pixels. Stuns, freeze, rise and death stop residual movement.

The moving whale uses an elongated body capsule to displace nearby units. A risen Leviathan pushes hostile horde units, while its own army is excluded from this added contact shove. Existing mass, friction, stagger immunity and wall-clipping safeguards apply; body contact itself adds no damage.

Belly furrows and alternating fin scrapes remain on explored ground for up to 36 seconds. A fixed 384-mark limit (128 on low quality) bounds memory and rendering; cached contact stamps avoid a growing particle simulation. Marks and the movement phase survive saves. Paused rendering cannot add marks.

Validation: tests/leviathan-motion.cjs covers real corpse revival, identical source artwork, acceleration, turning, travel animation, pauses, persistence, collision, trail limits/expiry, friendly-body contact and the low-memory fallback. Existing boss-push, combat-loop and campaign-transfer tests cover shared physics and saves.
