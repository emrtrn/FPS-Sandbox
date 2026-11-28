import {
  CameraServiceKey, CharacterMovementKey, InputServiceKey, PhysicsServiceKey, PlayerServiceKey,
  createId, defineFeature, defineSubsystem, type ActorId, type CharacterMotion, type SubsystemContext, type Transform, type Vec3,
} from "@forge/sdk";

const mouseSensitivity = 0.0022;
const stickSpeed = 2.2;
const verticalFov = 64;
const aimFov = 2 * Math.atan(Math.tan(verticalFov * Math.PI / 360) / 1.34) * 180 / Math.PI;
const standingEyeHeight = 1.62;
const crouchedEyeHeight = 1;
const crouchTransitionSeconds = 0.1;
const eyeHeightSpeed = (standingEyeHeight - crouchedEyeHeight) / crouchTransitionSeconds;
const defaultWeaponModel = "ast_1cf8a29d14eb55a595a1ec2e77b05f83";
const weaponRestYaw = 5 * Math.PI / 180;
const weaponRest: Transform = {
  p: [0.155, -0.263, -0.64],
  r: [0, Math.sin(weaponRestYaw / 2), 0, Math.cos(weaponRestYaw / 2)],
  s: [1, 1, 1],
};
const aimPoseSeconds = 0.23;
const weaponAimPosition: Vec3 = [0, -0.247, -0.56];
const weaponAimPitch = 11 * Math.PI / 180;
const walkStepDistance = 1.55;
const crouchStepDistance = 1.05;
const bobBlendSeconds = 0.12;
const runPoseSeconds = 0.18;
const weaponRunPosition: Vec3 = [0.31, -1.03, -0.8];
const weaponRunPitch = -26 * Math.PI / 180;
const weaponRunYaw = 62 * Math.PI / 180;

function approach(current: number, target: number, step: number): number {
  const delta = target - current;
  return Math.abs(delta) <= step ? target : current + Math.sign(delta) * step;
}

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function ease(progress: number): number {
  return progress * progress * (3 - 2 * progress);
}

export const PlayerFeature = defineFeature({
  id: "fpssandbox.player",
  subsystems: [defineSubsystem({
    id: "fpssandbox.player",
    tickGroups: ["prePhysics"],
    create(world) {
      const cameraService = world.services.require(CameraServiceKey);
      let pawn: ActorId | null = null;
      let yaw = 0;
      let pitch = 0;
      let eyeHeight = standingEyeHeight;
      let weapon: ActorId | null = null;
      let stepPhase = 0;
      let bobWeight = 0;
      let runPoseProgress = 0;
      let aimPoseProgress = 0;

      function camera(feet: Readonly<Vec3>, eyeHeight: number) {
        const x = Math.sin(pitch / 2), y = Math.sin(yaw / 2);
        const a = Math.cos(pitch / 2), b = Math.cos(yaw / 2);
        const position: Vec3 = [feet[0], feet[1] + eyeHeight, feet[2]];
        cameraService.set({
          position,
          quaternion: [x * b, a * y, -x * y, a * b],
          fov: mix(verticalFov, aimFov, ease(aimPoseProgress)),
        });
        return position;
      }

      function updateWeapon(distance: number, dt: number, sprint: boolean, aim: boolean, motion: CharacterMotion | null) {
        if (weapon === null || dt <= 0) return;
        const moving = distance > 0.02 * dt;
        const crouched = motion?.crouched === true;
        const running = sprint && moving && !crouched;
        const walking = motion?.grounded === true && moving && !running;
        if (walking) stepPhase = (stepPhase + distance / (crouched ? crouchStepDistance : walkStepDistance)) % 2;
        const targetWeight = walking ? (crouched ? 0.5 : 1) : 0;
        bobWeight = approach(bobWeight, targetWeight, dt / bobBlendSeconds);
        runPoseProgress = approach(runPoseProgress, running ? 1 : 0, dt / runPoseSeconds);
        aimPoseProgress = approach(aimPoseProgress, aim && !running ? 1 : 0, dt / aimPoseSeconds);
        if (bobWeight === 0 && runPoseProgress === 0 && aimPoseProgress === 0) {
          cameraService.setViewModel(weapon, "weapon");
          return;
        }

        const lowered = ease(runPoseProgress);
        // Lower the rifle through the frame first, then finish the cross-body turn below it.
        const turn = ease(Math.max(0, (runPoseProgress - 0.76) / 0.24));
        const aimed = ease(aimPoseProgress);
        const angle = stepPhase * Math.PI;
        const swayWeight = bobWeight * (1 - lowered) * mix(1, 0.12, aimed);
        const sway = Math.sin(angle) * swayWeight;
        const bob = Math.cos(2 * angle) * swayWeight;
        const halfPitch = mix(weaponAimPitch * aimed, weaponRunPitch, turn) / 2;
        const halfYaw = mix(weaponRestYaw * (1 - aimed), weaponRunYaw, turn) / 2;
        const halfRoll = 0.0125 * sway;
        const sx = Math.sin(halfPitch), cx = Math.cos(halfPitch);
        const sy = Math.sin(halfYaw), cy = Math.cos(halfYaw);
        const sz = Math.sin(halfRoll), cz = Math.cos(halfRoll);
        const [x, y, z] = weaponRest.p;
        cameraService.setViewModel(weapon, "weapon", {
          visible: runPoseProgress < 1,
          local: {
            p: [
              mix(mix(x, weaponAimPosition[0], aimed), weaponRunPosition[0], turn) + 0.013 * sway,
              mix(mix(y, weaponAimPosition[1], aimed), weaponRunPosition[1], lowered) + 0.012 * bob,
              mix(mix(z, weaponAimPosition[2], aimed), weaponRunPosition[2], turn),
            ],
            r: [
              sx * cy * cz + cx * sy * sz,
              cx * sy * cz - sx * cy * sz,
              cx * cy * sz - sx * sy * cz,
              cx * cy * cz + sx * sy * sz,
            ],
            s: weaponRest.s,
          },
        });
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
          const [viewModel] = world.spawnActors([{
            id: createId("actor"), name: "AssaultRifle2_1 View Model", class: null, parent: null, spatiallyLoaded: false,
            transform: { p: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1] },
            components: {
              weapon: {
                type: "forge.viewModel@1", model: defaultWeaponModel, fov: 58,
                local: weaponRest,
              },
            },
          }]);
          weapon = viewModel?.id ?? null;
          stepPhase = 0;
          bobWeight = 0;
          runPoseProgress = 0;
          aimPoseProgress = 0;
          if (weapon !== null) cameraService.setViewModel(weapon, "weapon");
          eyeHeight = standingEyeHeight;
          camera(actor.transform.p, eyeHeight);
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
          const sprint = input.get("sprint").held;
          const [beforeX, , beforeZ] = actor.transform.p;
          const move = world.services.require(CharacterMovementKey).move(pawn, {
            x: right * Math.cos(yaw) - forward * Math.sin(yaw),
            z: -right * Math.sin(yaw) - forward * Math.cos(yaw),
            sprint,
            jump: input.get("jump").pressed,
            crouch: input.get("crouch").held,
          }, dt);
          const targetEyeHeight = move?.crouched ? crouchedEyeHeight : standingEyeHeight;
          eyeHeight = approach(eyeHeight, targetEyeHeight, eyeHeightSpeed * dt);
          const feet = actor.transform.p;
          const distance = Math.hypot(feet[0] - beforeX, feet[2] - beforeZ);
          updateWeapon(distance, dt, sprint, input.get("aim").held, move);
          const origin = camera(feet, eyeHeight);
          if (input.get("fire").pressed) probeTarget(world, pawn, origin, yaw, pitch);
        },
        endPlay() {
          const input = world.services.require(InputServiceKey);
          input.setPointerLock(false);
          input.setTouchEnabled(false);
          weapon = null;
          cameraService.setViewModel(null);
          cameraService.set(null);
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
