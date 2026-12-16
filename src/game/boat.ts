/**
 * 4.52.1: Łódki (Oak Boat) – pływające pojazdy sterowane wiosłami.
 * Lustrzane wobec wagoników z 4.51: entity trzymane w pamięci gry, montaż
 * po PPM, rozbiłko LPM; zamiast torów – pływalność (sprężyna do lustra
 * wody), wiosła W/S wzdłuż kursu łodzi i skręt A/D.
 */
import * as THREE from 'three';
import { IS_SOLID, isWater } from './blocks';
import type { WorldLike } from './redstone';

export interface BoatEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Kurs łodzi: przód = kierunek (-sin(yaw), -cos(yaw)), jak u gracza. */
  yaw: number;
  ridden: boolean;
  mesh: THREE.Object3D;
}

export function createBoatMesh(): THREE.Group {
  const g = new THREE.Group();
  const oak = new THREE.MeshLambertMaterial({ color: 0x9a6b3f });
  const dark = new THREE.MeshLambertMaterial({ color: 0x74502c });
  // Kadłub w kształcie litery U: dziób (-z), rufa (+z), ławka z tyłu.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 1.7), oak);
  floor.position.set(0, 0.16, 0);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 1.7), oak);
  sideL.position.set(-0.4, 0.33, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.4;
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.12), oak);
  bow.position.set(0, 0.33, -0.82);
  const stern = bow.clone();
  stern.position.z = 0.82;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.34), dark);
  seat.position.set(0, 0.36, 0.25);
  g.add(floor, sideL, sideR, bow, stern, seat);
  return g;
}

export function spawnBoat(x: number, y: number, z: number): BoatEntity {
  const mesh = createBoatMesh();
  mesh.position.set(x, y, z);
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, ridden: false, mesh };
}

export function disposeBoatMesh(mesh: THREE.Object3D) {
  mesh.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
    else if (mat) mat.dispose();
  });
}

/**
 * Krok fizyki łódki: pływalność, wiosła i opór wody.
 * `driveForward` (W/S) popycha wzdłuż kursu, `turn` (A/D) obraca (lewo = +1).
 */
export function stepBoat(
  boat: BoatEntity,
  world: WorldLike,
  dt: number,
  driveForward: number,
  turn: number,
): void {
  const bx = Math.floor(boat.x);
  const bz = Math.floor(boat.z);
  const feet = world.peekBlock(bx, Math.floor(boat.y + 0.1), bz);
  const under = world.peekBlock(bx, Math.floor(boat.y - 0.2), bz);
  const inWater = isWater(feet) || isWater(under);

  // Wiosła: łódka płynie tam, gdzie jest zwrócona.
  if (boat.ridden && Math.abs(driveForward) > 0.05) {
    boat.vx += -Math.sin(boat.yaw) * 9 * dt * driveForward;
    boat.vz += -Math.cos(boat.yaw) * 9 * dt * driveForward;
  }
  if (boat.ridden && Math.abs(turn) > 0.05) {
    boat.yaw += turn * 1.9 * dt;
  }

  // Opór: woda hamuje łagodnie, ląd szybko; pułap prędkości jak w Java.
  const drag = Math.max(0, 1 - (inWater ? 1.2 : 4.5) * dt);
  boat.vx *= drag;
  boat.vz *= drag;
  const sp = Math.hypot(boat.vx, boat.vz);
  const maxSpeed = inWater ? 8 : 3.5;
  if (sp > maxSpeed) {
    boat.vx *= maxSpeed / sp;
    boat.vz *= maxSpeed / sp;
  }

  // Pion: łódka zbliża się do lustra wody wykładniczo (bez przeskoków),
  // z delikatnym bobbingiem; na lądzie obowiązuje grawitacja.
  if (inWater) {
    let wy = Math.floor(boat.y - 0.2);
    let guard = 0;
    while (guard++ < 16 && isWater(world.peekBlock(bx, wy + 1, bz))) wy++;
    const target = wy + 1 - 0.14 + Math.sin(performance.now() * 0.002 + boat.x) * 0.04;
    boat.y += (target - boat.y) * Math.min(1, 7 * dt);
    boat.vy = 0;
  } else {
    boat.vy -= 24 * dt;
    if (boat.vy < -32) boat.vy = -32;
  }
  boat.y += boat.vy * dt;
  if (!inWater && IS_SOLID[world.peekBlock(bx, Math.floor(boat.y), bz)]) {
    boat.y = Math.floor(boat.y) + 1.001;
    boat.vy = 0;
  }

  // Poziom: ruch po dwóch osiach z poślizgiem wzdłuż ścian.
  const nextX = boat.x + boat.vx * dt;
  if (IS_SOLID[world.peekBlock(Math.floor(nextX), Math.floor(boat.y + 0.3), bz)]) boat.vx = 0;
  else boat.x = nextX;
  const nextZ = boat.z + boat.vz * dt;
  if (IS_SOLID[world.peekBlock(Math.floor(boat.x), Math.floor(boat.y + 0.3), Math.floor(nextZ))]) boat.vz = 0;
  else boat.z = nextZ;

  boat.mesh.position.set(boat.x, boat.y, boat.z);
  boat.mesh.rotation.y = boat.yaw;
}
