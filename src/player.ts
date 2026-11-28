import {
  CameraServiceKey, CharacterMovementKey, InputServiceKey, PhysicsServiceKey, PlayerServiceKey,
  defineFeature, defineSubsystem, type ActorId, type SubsystemContext, type Vec3,
} from "@forge/sdk";

const mouseSensitivity = 0.0022;
const stickSpeed = 2.2;
const verticalFov = 64;

export const PlayerFeature = defineFeature({
  id: "fpssandbox.player",
  subsystems: [defineSubsystem({
    id: "fpssandbox.player",
    tickGroups: ["prePhysics"],
    create(world) {
      let pawn: ActorId | null = null;
      let yaw = 0;
      let pitch = 0;

      function camera(feet: Readonly<Vec3>, eyeHeight: number) {
        const x = Math.sin(pitch / 2), y = Math.sin(yaw / 2);
        const a = Math.cos(pitch / 2), b = Math.cos(yaw / 2);
        const position: Vec3 = [feet[0], feet[1] + eyeHeight, feet[2]];
        world.services.require(CameraServiceKey).set({ position, quaternion: [x * b, a * y, -x * y, a * b], fov: verticalFov });
        return position;
      }

      return {
        beginPlay() {
          const players = world.services.require(PlayerServiceKey);
          const actor = players.existing() ?? players.spawn({
            components: { movement: { type: "forge.characterMovement@1", walkSpeed: 4.7, maxStepHeight: 0.42, player: true } },
          });
          players.possess(actor.id);
          pawn = actor.id;
          yaw = 2 * Math.atan2(actor.transform.r[1], actor.transform.r[3]);
          const input = world.services.require(InputServiceKey);
          input.bind("ControlLeft", "crouch");
          input.bind("KeyC", "crouch");
          input.setPointerLock(true);
          input.setTouchEnabled(true);
          camera(actor.transform.p, 1.62);
        },
        tick(_group, dt) {
          if (pawn === null) return;
          const actor = world.actor(pawn);
          if (!actor) return;
          const input = world.services.require(InputServiceKey);
          const [dx, dy] = input.pointerDelta();
          yaw -= dx * mouseSensitivity + input.axis("look-x") * stickSpeed * dt;
          pitch = Math.max(-1.5, Math.min(1.5, pitch - dy * mouseSensitivity - input.axis("look-y") * stickSpeed * dt));
          const forward = Number(input.get("move-forward").held) - Number(input.get("move-back").held);
          const right = Number(input.get("move-right").held) - Number(input.get("move-left").held);
          const move = world.services.require(CharacterMovementKey).move(pawn, {
            x: right * Math.cos(yaw) - forward * Math.sin(yaw),
            z: -right * Math.sin(yaw) - forward * Math.cos(yaw),
            sprint: input.get("sprint").held,
            jump: input.get("jump").pressed,
            crouch: input.get("crouch").held,
          }, dt);
          const origin = camera(actor.transform.p, move?.crouched ? 1 : 1.62);
          if (input.get("fire").pressed) probeTarget(world, pawn, origin, yaw, pitch);
        },
        endPlay() {
          const input = world.services.require(InputServiceKey);
          input.setPointerLock(false);
          input.setTouchEnabled(false);
          world.services.require(CameraServiceKey).set(null);
        },
      };
    },
  })],
});

function probeTarget(world: SubsystemContext, actor: ActorId, origin: Vec3, yaw: number, pitch: number): void {
  const physics = world.services.require(PhysicsServiceKey);
  const direction: Vec3 = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const hit = physics.castRay({ origin, direction, distance: 50 }, { ignore: [actor] });
  if (!hit || !world.actor(hit.actor)?.components.target) return;
  console.info(`FPS Sandbox: hit ${world.actor(hit.actor)!.name}.`);
}
