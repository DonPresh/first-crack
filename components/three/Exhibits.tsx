"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { peelProgress } from "@/components/Scenes";
import { clearCursors, setCursor, type Cursor } from "@/lib/cursor";
import { emit } from "@/lib/events";
import { journey, STOPS } from "@/lib/journey";
import { smoothstep } from "@/lib/math";
import { makeBeanGeometry, makeBeanMaterial } from "./bean";

/**
 * The 3D exhibits that sit on plinths beside the journey text, one per stop:
 * the cherry, the picking branch, the peelable layers, the drying bed and the
 * cup. Stop 05 (the roast) uses the hero bean instead, which the scene moves
 * into place itself.
 */

type Materials = ReturnType<typeof makeMaterials>;

function makeMaterials() {
  const physical = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p);
  const standard = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  return {
    cherry: physical({
      color: "#9e1028",
      roughness: 0.26,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      sheen: 0.4,
      sheenColor: new THREE.Color("#ff7a8a"),
      side: THREE.DoubleSide,
    }),
    unripe: physical({ color: "#7d9a45", roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    yellow: physical({ color: "#d9a32b", roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.2 }),
    pulp: physical({ color: "#f1cf98", roughness: 0.45, transmission: 0.15, thickness: 0.3, side: THREE.DoubleSide }),
    seed: physical({ color: "#b5bf8a", roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color("#e7edc9") }),
    leaf: physical({ color: "#2f5a3c", roughness: 0.5, clearcoat: 0.6, side: THREE.DoubleSide }),
    wood: standard({ color: "#5b3a24", roughness: 0.85 }),
    basket: standard({ color: "#9a6a38", roughness: 0.95, side: THREE.DoubleSide }),
    plinth: standard({ color: "#efe9df", roughness: 0.92 }),
    ceramic: physical({ color: "#6E1F2F", roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide }),
    coffee: physical({ color: "#2b120a", roughness: 0.12, clearcoat: 1 }),
    crema: standard({ color: "#b37a45", roughness: 0.6 }),
    bed: standard({ color: "#c8a46a", roughness: 0.95 }),
  };
}

/** Exhibits stand with their base at y = -1 (the top of the plinth). */
const BASE = -1;

let hoverKeys = 0;

/** Pointer handlers that ask for a cursor while the object is hovered. */
function useHoverCursor(cursor: Cursor = "pointer") {
  const key = useMemo(() => "h" + hoverKeys++, []);
  return {
    onPointerOver: () => setCursor(key, cursor),
    onPointerOut: () => setCursor(key, null),
  };
}

/** Drag sideways to spin the exhibit; it keeps spinning with the flick and slows down. */
function Spinnable({ children, y = 0 }: { children: ReactNode; y?: number }) {
  const key = useMemo(() => "spin" + hoverKeys++, []);
  const group = useRef<THREE.Group>(null);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const velocity = useRef(0);
  const hovered = useRef(false);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (!drag.current) {
      g.rotation.y += velocity.current * dt;
      velocity.current = THREE.MathUtils.damp(velocity.current, 0, 2.2, dt);
    }
    g.scale.setScalar(THREE.MathUtils.damp(g.scale.x, hovered.current || drag.current ? 1.04 : 1, 8, dt));
  });

  return (
    <group
      ref={group}
      position={[0, y, 0]}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, id: e.pointerId };
        velocity.current = 0;
        (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
        setCursor(key + "d", "grabbing");
      }}
      onPointerMove={(e) => {
        if (!drag.current || !group.current) return;
        const dx = e.clientX - drag.current.x;
        drag.current.x = e.clientX;
        group.current.rotation.y += dx * 0.012;
        velocity.current = dx * 0.012 * 60;
      }}
      onPointerUp={(e) => {
        drag.current = null;
        (e.target as Element | null)?.releasePointerCapture?.(e.pointerId);
        setCursor(key + "d", null);
      }}
      onPointerOver={() => {
        hovered.current = true;
        setCursor(key, "grab");
      }}
      onPointerOut={() => {
        hovered.current = false;
        setCursor(key, null);
      }}
    >
      {children}
    </group>
  );
}

function Plinth({ m, height }: { m: Materials; height: number }) {
  return (
    <mesh position={[0, BASE - height / 2, 0]} receiveShadow castShadow material={m.plinth}>
      <boxGeometry args={[1.9, height, 1.4]} />
    </mesh>
  );
}

type MeshProps = Omit<React.ComponentProps<"mesh">, "material" | "geometry">;

function Leaf({ m, ...props }: { m: Materials } & MeshProps) {
  return (
    <mesh {...props} material={m.leaf} castShadow scale={[0.42, 0.03, 0.16]}>
      <sphereGeometry args={[1, 24, 12]} />
    </mesh>
  );
}

function Seed({ m, geo, ...props }: { m: Materials; geo: THREE.BufferGeometry } & MeshProps) {
  return <mesh {...props} geometry={geo} material={m.seed} castShadow />;
}

/** Stop 01: a coffee cherry that splits in two as the stop scrolls in (tap to close or open it again). */
function Cherry({ t, m, seedGeo }: { t: number; m: Materials; seedGeo: THREE.BufferGeometry }) {
  const hover = useHoverCursor();
  const [flipped, setFlipped] = useState(false);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const seeds = useRef<THREE.Group>(null);
  const open = useRef(0);

  useFrame(({ clock }, dt) => {
    const split = smoothstep(t, 0.35, 0.85);
    open.current = THREE.MathUtils.damp(open.current, flipped ? 1 - split : split, 5, dt);
    const o = open.current;
    if (left.current) {
      left.current.position.x = -0.62 * o;
      left.current.rotation.y = -0.75 * o;
    }
    if (right.current) {
      right.current.position.x = 0.62 * o;
      right.current.rotation.y = 0.75 * o;
    }
    if (seeds.current) {
      seeds.current.position.y = 0.08 * o;
      seeds.current.rotation.y = 0.3 * Math.sin(clock.elapsedTime * 0.6) * o;
    }
  });

  return (
    <group
      position={[0, BASE + 0.55 + 0.02, 0]}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta < 6) setFlipped((f) => !f);
      }}
      {...hover}
    >
      <group ref={left}>
        <mesh material={m.cherry} castShadow>
          <sphereGeometry args={[0.55, 64, 48, -Math.PI / 2, Math.PI]} />
        </mesh>
        <mesh material={m.pulp} rotation={[0, Math.PI / 2, 0]} position={[0.001, 0, 0]}>
          <circleGeometry args={[0.5335, 48]} />
        </mesh>
      </group>
      <group ref={right}>
        <mesh material={m.cherry} castShadow>
          <sphereGeometry args={[0.55, 64, 48, Math.PI / 2, Math.PI]} />
        </mesh>
        <mesh material={m.pulp} rotation={[0, -Math.PI / 2, 0]} position={[-0.001, 0, 0]}>
          <circleGeometry args={[0.5335, 48]} />
        </mesh>
        <mesh position={[0.08, -0.53, 0.05]} material={m.wood}>
          <sphereGeometry args={[0.05, 12, 8]} />
        </mesh>
      </group>
      <group ref={seeds}>
        <Seed m={m} geo={seedGeo} position={[-0.115, 0, 0]} rotation={[0, Math.PI / 2, 0.08]} scale={0.27} />
        <Seed m={m} geo={seedGeo} position={[0.115, 0, 0]} rotation={[0, -Math.PI / 2, -0.08]} scale={0.27} />
      </group>
      <mesh position={[0, 0.67, 0]} rotation={[0, 0, 0.25]} material={m.wood}>
        <cylinderGeometry args={[0.025, 0.035, 0.3, 10]} />
      </mesh>
      <Leaf m={m} position={[-0.35, 0.79, -0.05]} rotation={[0.3, 0.4, 0.5]} />
      <Leaf m={m} position={[0.38, 0.77, -0.1]} rotation={[-0.2, -0.5, -0.45]} />
    </group>
  );
}

/** The cherries on the branch, left to right. Only the red ones are ripe. */
const BRANCH: { x: number; c: "cherry" | "unripe" | "yellow" }[] = [
  { x: -1, c: "cherry" },
  { x: -0.72, c: "unripe" },
  { x: -0.45, c: "cherry" },
  { x: -0.2, c: "yellow" },
  { x: 0.05, c: "cherry" },
  { x: 0.3, c: "unripe" },
  { x: 0.55, c: "cherry" },
  { x: 0.8, c: "yellow" },
  { x: 1.02, c: "cherry" },
];

/** Stop 02: pick the ripe cherries off a branch into the basket. Unripe ones shake their head. */
function Picking({ m }: { m: Materials }) {
  const [picked, setPicked] = useState<number[]>(() => journey.picked);
  const nope = useRef<{ i: number; at: number } | null>(null);
  const cherries = useRef<THREE.Group[]>([]);
  const hovered = useRef(-1);

  const branch = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.15, 0.58, -0.2),
        new THREE.Vector3(-0.4, 0.46, 0),
        new THREE.Vector3(0.4, 0.54, 0),
        new THREE.Vector3(1.15, 0.44, -0.2),
      ]),
    [],
  );
  const basket = useMemo(() => {
    const points = [0, 0.05, 0.1, 0.15, 0.2, 0.25].map((y, i) => new THREE.Vector2(0.38 + i * 0.05, y * 1.4));
    points.unshift(new THREE.Vector2(0, 0));
    return new THREE.LatheGeometry(points, 40);
  }, []);

  /** Where cherry `i` hangs from the branch. */
  const onBranch = (i: number) => {
    const p = branch.getPoint((BRANCH[i].x * 0.95 + 1.15) / 2.3);
    return new THREE.Vector3(p.x, p.y - 0.2 - (i % 2) * 0.06, p.z + 0.05);
  };
  /** Where the `n`th picked cherry sits in the basket. */
  const inBasket = (n: number) => new THREE.Vector3(-0.2 + (n % 3) * 0.2, -0.78 + Math.floor(n / 3) * 0.12, (n % 2) * 0.05);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    cherries.current.forEach((g, i) => {
      if (!g) return;
      g.scale.setScalar(THREE.MathUtils.damp(g.scale.x, hovered.current === i && !picked.includes(i) ? 1.22 : 1, 10, dt));
      const slot = picked.indexOf(i);
      const to = slot >= 0 ? inBasket(slot) : onBranch(i);
      g.position.x = THREE.MathUtils.damp(g.position.x, to.x, 4, dt);
      g.position.y = THREE.MathUtils.damp(g.position.y, to.y, 4, dt);
      g.position.z = THREE.MathUtils.damp(g.position.z, to.z, 4, dt);
      const shake = nope.current;
      if (shake && shake.at < 0) shake.at = t;
      g.rotation.z = shake && shake.i === i && t - shake.at < 0.6 ? Math.sin((t - shake.at) * 40) * 0.25 : Math.sin(t * 1.2 + i) * 0.04;
    });
  });

  return (
    <group>
      <mesh material={m.wood} castShadow>
        <tubeGeometry args={[branch, 64, 0.035, 8, false]} />
      </mesh>
      {[-0.95, -0.45, 0.1, 0.6, 1].map((x, i) => (
        <Leaf key={x} m={m} position={[x, 0.62, -0.1]} rotation={[0.4, i % 2 ? 0.6 : -0.6, i % 2 ? 0.5 : -0.5]} />
      ))}
      {BRANCH.map((cherry, i) => (
        <group
          key={i}
          ref={(g) => {
            if (g && !g.userData.placed) {
              g.userData.placed = true;
              g.position.copy(picked.includes(i) ? inBasket(picked.indexOf(i)) : onBranch(i));
            }
            if (g) cherries.current[i] = g;
          }}
          onClick={(e) => {
            if (picked.includes(i)) return;
            e.stopPropagation();
            if (cherry.c === "cherry") {
              const next = [...picked, i];
              journey.picked = next;
              setPicked(next);
              emit("fc-picked", next.length);
            } else {
              nope.current = { i, at: -1 };
              emit("fc-nope", i);
            }
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            hovered.current = i;
            setCursor("pick" + i, picked.includes(i) ? null : "pointer");
          }}
          onPointerOut={() => {
            if (hovered.current === i) hovered.current = -1;
            setCursor("pick" + i, null);
          }}
        >
          {!picked.includes(i) && (
            <mesh position={[0, 0.13, 0]} material={m.wood}>
              <cylinderGeometry args={[0.008, 0.01, 0.16, 6]} />
            </mesh>
          )}
          <mesh material={m[cherry.c]} castShadow>
            <sphereGeometry args={[0.115, 32, 24]} />
          </mesh>
        </group>
      ))}
      <mesh geometry={basket} material={m.basket} position={[0, -0.99, 0]} castShadow receiveShadow />
    </group>
  );
}

/** Stop 03: the cherry's layers, outside in. Each peels away as the stop scrolls, or on tap. */
function Process({ t, m, seedGeo }: { t: number; m: Materials; seedGeo: THREE.BufferGeometry }) {
  const hover = useHoverCursor();
  const layers = useMemo(
    () => [
      { r: 0.62, mat: m.cherry.clone() }, // skin
      { r: 0.55, mat: m.pulp.clone() }, // pulp
      { r: 0.47, mat: new THREE.MeshPhysicalMaterial({ color: "#f6dfae", roughness: 0.2, transmission: 0.5, thickness: 0.4 }) }, // mucilage
      { r: 0.4, mat: new THREE.MeshStandardMaterial({ color: "#efe6d0", roughness: 0.95 }) }, // parchment
      { r: 0.36, mat: new THREE.MeshStandardMaterial({ color: "#dcd5c0", roughness: 0.7 }) }, // silverskin
    ],
    [m],
  );
  const group = useRef<THREE.Group>(null);
  const [peeled, setPeeled] = useState(() => journey.peeled);
  const tapped = useRef(layers.map(() => 0));

  useFrame(({ clock }, dt) => {
    if (group.current) group.current.rotation.y = clock.elapsedTime * 0.25;
    tapped.current = tapped.current.map((v, i) => THREE.MathUtils.damp(v, i < peeled ? 1 : 0, 6, dt));
  });

  return (
    <group
      position={[0, -0.36, 0]}
      ref={group}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 6) return;
        const next = peeled >= layers.length ? 0 : peeled + 1;
        journey.peeled = next;
        setPeeled(next);
        emit("fc-peel", next);
      }}
      {...hover}
    >
      {layers.map((layer, i) => {
        const gone = Math.max(peelProgress(t, i), tapped.current[i]);
        layer.mat.transparent = true;
        layer.mat.opacity = 1 - gone;
        layer.mat.depthWrite = gone < 0.5;
        return (
          <mesh key={i} material={layer.mat} scale={1 + gone * 0.5} visible={gone < 0.99} castShadow={gone < 0.3}>
            <sphereGeometry args={[layer.r, 48, 32]} />
          </mesh>
        );
      })}
      <Seed m={m} geo={seedGeo} position={[-0.11, 0, 0]} rotation={[0, Math.PI / 2, 0.1]} scale={0.27} />
      <Seed m={m} geo={seedGeo} position={[0.11, 0, 0]} rotation={[0, -Math.PI / 2, -0.1]} scale={0.27} />
    </group>
  );
}

/** 48 cherries on the drying bed, in a slightly irregular 8 × 6 grid. */
const BED = Array.from({ length: 48 }, (_, i) => ({
  x: -0.72 + (i % 8) * 0.205 + ((i * 37) % 9) * 0.006,
  z: -0.3 + Math.floor(i / 8) * 0.12 + ((i * 53) % 7) * 0.005,
}));

/** Stop 04: cherries drying on a raised bed. They darken and shrink with scroll; rake them with the pointer. */
function Drying({ t, m }: { t: number; m: Materials }) {
  const hover = useHoverCursor("grab");
  const mesh = useRef<THREE.InstancedMesh>(null);
  const turns = useRef(BED.map(() => new THREE.Euler(Math.random(), Math.random(), Math.random())));
  const hop = useRef(BED.map(() => 0));
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const fresh = useMemo(() => new THREE.Color("#9e1028"), []);
  const dried = useMemo(() => new THREE.Color("#3a1219"), []);
  const color = useMemo(() => new THREE.Color(), []);
  const material = useMemo(() => new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.7 }), []);
  const bedY = BASE + 0.42;

  useFrame((_, dt) => {
    const inst = mesh.current;
    if (!inst) return;
    const dry = smoothstep(t, 0.05, 0.9);
    const size = 1 - t * 0.3;
    BED.forEach((cherry, i) => {
      hop.current[i] = THREE.MathUtils.damp(hop.current[i], 0, 7, dt);
      dummy.position.set(cherry.x, bedY + 0.06 + hop.current[i] * 0.07, cherry.z);
      dummy.rotation.copy(turns.current[i]);
      dummy.scale.set(size, size * (1 - dry * 0.15), size);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, color.copy(fresh).lerp(dried, dry));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    material.roughness = 0.35 + dry * 0.4;
    material.clearcoat = 0.7 * (1 - dry);
  });

  /** Turn the cherries under the pointer, like raking them. */
  const rake = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    const local = e.object.worldToLocal(e.point.clone());
    BED.forEach((cherry, i) => {
      if (Math.hypot(cherry.x - local.x, cherry.z - local.z) < 0.16) {
        turns.current[i].x += 0.5;
        turns.current[i].z += 0.3;
        hop.current[i] = 1;
      }
    });
  };

  return (
    <group>
      <mesh
        position={[0, bedY, 0]}
        material={m.bed}
        receiveShadow
        onPointerMove={rake}
        onClick={(e) => {
          // A tap rakes twice as hard as a hover.
          rake(e);
          rake(e);
        }}
        {...hover}
      >
        <boxGeometry args={[1.8, 0.04, 0.8]} />
      </mesh>
      {[-0.4, 0.4].map((z) => (
        <mesh key={z} position={[0, bedY + 0.04, z]} material={m.wood}>
          <boxGeometry args={[1.86, 0.06, 0.05]} />
        </mesh>
      ))}
      {[-0.86, 0.86].map((x) => (
        <mesh key={x} position={[x, bedY + 0.04, 0]} material={m.wood}>
          <boxGeometry args={[0.05, 0.06, 0.86]} />
        </mesh>
      ))}
      {[
        [-0.82, -0.36],
        [0.82, -0.36],
        [-0.82, 0.36],
        [0.82, 0.36],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, (bedY + BASE) / 2, z]} material={m.wood} castShadow>
          <boxGeometry args={[0.05, bedY - BASE, 0.05]} />
        </mesh>
      ))}
      <instancedMesh ref={mesh} args={[undefined, material, BED.length]} castShadow>
        <sphereGeometry args={[0.07, 20, 14]} />
      </instancedMesh>
    </group>
  );
}

/** The mint bean-in-a-ring logo printed on the cup. */
function makeCupLogo() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = "#BCDDC4";
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(128, 128, 90, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(-0.5);
  ctx.fillStyle = "#BCDDC4";
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#6E1F2F";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.bezierCurveTo(-18, -14, 18, 14, 0, 46);
  ctx.stroke();
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.3 });
}

/** Stop 06: a bean drops into the cup, which fills as the stop scrolls. Tap to drop another and make ripples. */
function Cup({ t, m, beanGeo, beanMat }: { t: number; m: Materials; beanGeo: THREE.BufferGeometry; beanMat: THREE.Material }) {
  const hover = useHoverCursor();
  const clock = useThree((s) => s.clock);
  const body = useMemo(
    () =>
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.36, 0),
          new THREE.Vector2(0.42, 0.06),
          new THREE.Vector2(0.42, 0.78),
          new THREE.Vector2(0.385, 0.79),
          new THREE.Vector2(0.375, 0.76),
          new THREE.Vector2(0.375, 0.1),
          new THREE.Vector2(0, 0.08),
        ],
        64,
      ),
    [],
  );
  const logo = useMemo(makeCupLogo, []);
  const scrollBean = useRef<THREE.Mesh>(null);
  const tapBean = useRef<THREE.Mesh>(null);
  const droppedAt = useRef(-10);
  const ripples = useRef<(THREE.Mesh | null)[]>([]);

  const BOTTOM = BASE + 0.11; // inside floor of the cup
  const fall = smoothstep(t, 0.05, 0.42); // the bean drops in
  const fill = Math.min(1, Math.max(0, (t - 0.42) / (1 - 0.42))); // then the coffee rises
  const level = BOTTOM + 0.62 * (0.14 + 0.78 * smoothstep(fill, 0.05, 0.6));

  useFrame(({ clock }) => {
    if (scrollBean.current) {
      const start = 1.21;
      scrollBean.current.position.set((1 - fall) * 0.25, fill > 0 ? level - fill * 0.6 : start + (level - start) * fall, 0);
      scrollBean.current.rotation.set(fall * 6, fall * 3, 0);
      scrollBean.current.visible = fill < 0.3;
    }

    const since = clock.elapsedTime - droppedAt.current;
    const k = Math.min(1, since / 0.55);
    if (tapBean.current) {
      const start = 1.01;
      tapBean.current.visible = since < 0.75;
      tapBean.current.position.set(0.05, since < 0.55 ? start + (level - start) * k * k : level - (since - 0.55) * 0.4, 0);
      tapBean.current.rotation.set(since * 9, since * 4, 0);
    }

    // Ripples: they spread once while the cup fills, and again after each tapped drop lands.
    const splash = since > 0.55 ? (since - 0.55) / 1.1 : -1;
    ripples.current.forEach((ring, i) => {
      if (!ring) return;
      const fromFill = Math.min(1, Math.max(0, (fill - i * 0.08) / 0.5));
      const fromTap = splash >= 0 ? Math.min(1, Math.max(0, (splash - i * 0.12) / 0.6)) : 1;
      const tapping = splash >= 0 && splash < 1;
      const s = tapping ? fromTap : fromFill;
      ring.visible = tapping ? s < 1 : fill > 0 && s < 1;
      ring.scale.setScalar(0.05 + s * 0.33);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - s);
      ring.position.y = level + 0.004;
    });
  });

  return (
    <group
      position={[0, 0.34, 0]}
      scale={1.35}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta <= 6) droppedAt.current = clock.elapsedTime;
      }}
      {...hover}
    >
      <mesh geometry={body} material={m.ceramic} position={[0, BASE + 0.01, 0]} castShadow receiveShadow />
      {/* Handle */}
      <mesh material={m.ceramic} position={[0.4, -0.57, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <torusGeometry args={[0.19, 0.048, 20, 40, Math.PI]} />
      </mesh>
      <mesh position={[0, -0.59, 0.426]} material={logo}>
        <planeGeometry args={[0.32, 0.32]} />
      </mesh>
      <mesh position={[0, level, 0]} rotation={[-Math.PI / 2, 0, 0]} material={m.coffee}>
        <circleGeometry args={[0.37, 48]} />
      </mesh>
      <mesh position={[0, level + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={m.crema}>
        <ringGeometry args={[0.3, 0.372, 48]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(r) => void (ripples.current[i] = r)} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.92, 1, 48]} />
          <meshBasicMaterial color="#e6be8c" transparent />
        </mesh>
      ))}
      <mesh ref={scrollBean} geometry={beanGeo} material={beanMat} scale={0.12} castShadow />
      <mesh ref={tapBean} geometry={beanGeo} material={beanMat} scale={0.12} visible={false} castShadow />
    </group>
  );
}

const isWide = (size: { width: number; height: number }) => size.width >= 900 && size.width / size.height >= 1.05;

/** All exhibits, laid out one viewport-width apart and slid sideways with the journey's scroll. */
export default function Exhibits() {
  const m = useMemo(makeMaterials, []);
  const beanGeo = useMemo(() => makeBeanGeometry(64), []);
  const beanMat = useMemo(() => makeBeanMaterial(true), []);
  const seedGeo = useMemo(() => makeBeanGeometry(48), []);
  const size = useThree((s) => s.size);
  const stands = useRef<(THREE.Group | null)[]>([]);
  const spot = useRef<THREE.SpotLight>(null);
  const spotTarget = useMemo(() => new THREE.Object3D(), []);
  // The exhibits read journey state during render, so re-render at ~30 fps while the journey is on screen.
  const [, rerender] = useState(0);
  const sinceRender = useRef(0);

  useFrame((_, dt) => {
    const wide = isWide(size);
    // Width of the view at the exhibits' depth (camera at z 6.5, fov 38).
    const viewWidth = 2 * Math.tan((38 * Math.PI) / 360) * 6.5 * (size.width / size.height);
    const x = wide ? 1.9 : 0;
    const y = wide ? 0 : 0.85;
    const pos = journey.progress * (STOPS.length - 1);
    const active = journey.active;

    stands.current.forEach((g, i) => {
      if (!g) return;
      g.visible = active && Math.abs(i - pos) < 1.25;
      g.position.set(x + (i - pos) * viewWidth, y, 0);
      g.rotation.x = 0.32;
      g.scale.setScalar(wide ? 1 : 0.72);
    });
    if (spot.current) {
      spot.current.visible = active;
      spotTarget.position.set(x, y - 0.4, 0);
      spot.current.position.set(x + 0.4, y + 4.2, 3);
    }

    sinceRender.current += dt;
    if (sinceRender.current > 1 / 30 && active) {
      sinceRender.current = 0;
      rerender((n) => (n + 1) % 1e6);
    }
  });

  // Leaving the journey drops any hover cursor an exhibit had set.
  const wasActive = useRef(false);
  useFrame(() => {
    if (wasActive.current && !journey.active) clearCursors();
    wasActive.current = journey.active;
  });
  useEffect(() => () => clearCursors(), []);

  const local = journey.local;
  const plinth = isWide(size) ? 3.2 : 0.7;

  return (
    <>
      <primitive object={spotTarget} />
      <spotLight
        ref={spot}
        target={spotTarget}
        intensity={60}
        angle={0.42}
        penumbra={0.75}
        decay={1.6}
        distance={14}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-4e-4}
      />
      {STOPS.map((_, i) => (
        <group key={i} ref={(g) => void (stands.current[i] = g)} visible={false}>
          <Plinth m={m} height={plinth} />
          {i === 0 && (
            <Spinnable>
              <Cherry t={local[0] ?? 0} m={m} seedGeo={seedGeo} />
            </Spinnable>
          )}
          {i === 1 && <Picking m={m} />}
          {i === 2 && (
            <Spinnable>
              <Process t={local[2] ?? 0} m={m} seedGeo={seedGeo} />
            </Spinnable>
          )}
          {i === 3 && <Drying t={local[3] ?? 0} m={m} />}
          {i === 5 && (
            <Spinnable>
              <Cup t={local[5] ?? 0} m={m} beanGeo={beanGeo} beanMat={beanMat} />
            </Spinnable>
          )}
        </group>
      ))}
    </>
  );
}
