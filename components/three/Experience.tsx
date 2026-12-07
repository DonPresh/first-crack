"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import gsap from "gsap";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";
import { CREAM, MINT } from "@/lib/colors";
import { emit } from "@/lib/events";
import { journey, ROAST_STOP, STOPS } from "@/lib/journey";
import type { Phase } from "@/lib/phase";
import { playCrack } from "@/lib/sound";
import Bag3D from "./Bag3D";
import BeanSpill from "./BeanSpill";
import Exhibits from "./Exhibits";
import HeroBean from "./HeroBean";

type SceneProps = {
  phase: Phase;
  setPhase: (phase: Phase) => void;
  /** Called when the flying bean fills the screen, so the page can wipe to the ritual. */
  onCover: () => void;
  onOpenRequest: () => void;
};

const FOV = 38;
/** Camera distance once inside the museum. */
const MUSEUM_Z = 6.5;
/** Height of the view at the museum's focal plane. */
const VIEW_HEIGHT = 2 * Math.tan((FOV * Math.PI) / 360) * MUSEUM_Z;

const targetColor = new THREE.Color();

function Scene({ phase, setPhase, onCover, onOpenRequest }: SceneProps) {
  const bag = useRef<THREE.Group>(null);
  const strip = useRef<THREE.Mesh>(null);
  const mouth = useRef<THREE.Object3D>(null);
  const pouch = useRef<THREE.Mesh>(null);
  const bean = useRef<THREE.Mesh>(null);
  const started = useRef({ open: false, fall: false });
  const { camera, pointer, size } = useThree();
  const beanCount = size.width < 768 ? 110 : 220;
  const background = useRef(new THREE.Color(CREAM));
  /** When the roast stop's bean started its first-crack jolt. */
  const crackAt = useRef<number | null>(null);
  /** When the hero bean was last poked (seconds, performance clock). */
  const pokedAt = useRef(-10);
  const portrait = size.width / size.height < 0.8;
  const lookY = portrait ? -1 : 0.2;

  // Pull the camera back on tall screens so the bag and the spill fit.
  useEffect(() => {
    if (phase !== "entered" && phase !== "falling") camera.position.set(0, portrait ? 1.4 : 1.1, portrait ? 13 : 7);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portrait, camera]);

  // The bag opens: the strip tears off, the top parts, and the bag tips over to pour.
  useEffect(() => {
    if (phase !== "opening" || started.current.open) return;
    started.current.open = true;
    const b = bag.current!;
    const s = strip.current!;
    const p = pouch.current;
    p?.updateMorphTargets();
    const mouthOpen = { v: 0 };
    gsap
      .timeline()
      .to(s.position, { x: -1.4, y: 3.4, duration: 1, ease: "power3.out" }, 0)
      .to(
        mouthOpen,
        {
          v: 1,
          duration: 0.5,
          ease: "back.out(2)",
          onUpdate: () => {
            if (p?.morphTargetInfluences) p.morphTargetInfluences[0] = mouthOpen.v;
          },
        },
        0.3,
      )
      .to(s.rotation, { z: 1.1, x: -0.8, duration: 1, ease: "power3.out" }, 0)
      .to(s.material as THREE.Material, { opacity: 0, duration: 0.4 }, 0.55)
      .to(b.rotation, { x: 0.15, y: -0.25, z: -1.95, duration: 1.15, ease: "power2.inOut" }, 0.75)
      .to(b.position, { x: -1.3, y: 0.35, duration: 1.15, ease: "power2.inOut" }, 0.75)
      .call(() => setPhase("spilling"), [], 1.45)
      .call(() => setPhase("falling"), [], 4.3);
  }, [phase, setPhase]);

  // One bean leaps from the bag's mouth and flies into the camera.
  useEffect(() => {
    if (phase !== "falling" || started.current.fall) return;
    started.current.fall = true;
    const b = bean.current!;
    const from = new THREE.Vector3();
    mouth.current!.getWorldPosition(from);
    b.position.copy(from);
    b.scale.setScalar(0.12);
    b.rotation.set(0.4, 0, -1);
    b.visible = true;
    gsap
      .timeline()
      .to(b.position, { x: from.x + 0.9, y: from.y + 1.4, z: 0.6, duration: 0.7, ease: "power2.out" }, 0)
      .to(b.rotation, { x: 3.5, z: 1.2, duration: 2.2, ease: "none" }, 0)
      .to(b.position, { x: 0, y: 0.15, z: 4.6, duration: 1.2, ease: "power3.in" }, 0.7)
      .to(b.scale, { x: 1.3, y: 1.3, z: 1.3, duration: 1.2, ease: "power3.in" }, 0.7)
      .to(camera.position, { y: 0.4, duration: 1.2, ease: "power2.in" }, 0.7)
      .call(() => onCover(), [], 1.55);
  }, [phase, camera, onCover]);

  useEffect(() => {
    if (phase === "ritual" && bean.current) bean.current.visible = false;
  }, [phase]);

  // Into the museum: the bean drops in beside the hero text with a spin.
  useEffect(() => {
    if (phase !== "entered") return;
    const b = bean.current!;
    b.visible = true;
    const wide = size.width >= 900 && size.width / size.height >= 1.05;
    b.position.set(wide ? 1.9 : 0, wide ? 0 : 0.85, 0);
    b.scale.setScalar(wide ? 1.35 : 0.85);
    b.rotation.set(0.2, -0.6, 0.35);
    camera.position.set(0, 0, MUSEUM_Z);
    camera.lookAt(0, 0, 0);
    b.position.y += 3;
    gsap.from(b.rotation, { x: -2, duration: 1.6, ease: "expo.out" });
  }, [phase, camera, size.width]);

  useFrame(({ clock, scene }, dt) => {
    // Background: cream for the intro, mint for the ritual, then the museum's current colour.
    targetColor.set(phase === "ritual" ? MINT : phase !== "entered" ? CREAM : journey.bg);
    background.current.lerp(targetColor, 1 - Math.exp(-6 * dt));
    scene.background = background.current;

    if (phase !== "falling" && phase !== "entered") camera.lookAt(0, lookY, 0);
    if (phase !== "entered" || !bean.current) return;

    // The hero bean in the museum.
    const b = bean.current;
    const wide = size.width >= 900 && size.width / size.height >= 1.05;
    const homeX = wide ? 1.9 : 0;
    const homeY = wide ? 0 : 0.85;
    const homeScale = wide ? 1.35 : 0.85;

    let x = homeX;
    let y = homeY + Math.sin(clock.elapsedTime * 1.2) * 0.05 + journey.heroY * VIEW_HEIGHT;
    let scale = homeScale;
    let spin = 0.25;
    let shake = 0;

    if (journey.brew) {
      scale = 0.0001;
    } else if (journey.active) {
      x = homeX;
      y = homeY + 0.05;
      const pos = journey.progress * (STOPS.length - 1);
      const heat = journey.local[ROAST_STOP] ?? 0;
      if (pos < 3.35) {
        scale = 0.0001;
      } else if (pos < 4.6) {
        // On the roast stop: slides in with the panel, spins faster as it heats, jolts at first crack.
        scale = homeScale * 0.62;
        x = homeX + (ROAST_STOP - pos) * VIEW_HEIGHT * (size.width / size.height);
        spin = 0.25 + heat * 2.4;
        const cracked = heat >= 0.926;
        if (cracked && crackAt.current === null) crackAt.current = clock.elapsedTime;
        if (!cracked) crackAt.current = null;
        if (crackAt.current !== null) shake = 0.12 * Math.exp(-5 * (clock.elapsedTime - crackAt.current));
      } else {
        scale = 0.0001;
      }
    } else if (journey.progress > 0.98) {
      scale = 0.0001;
    }

    // A poke: a fast spin, a little hop and a shiver that all die away.
    const sincePoke = performance.now() / 1000 - pokedAt.current;
    if (sincePoke < 1.2) {
      const fade = Math.exp(-4 * sincePoke);
      spin += 14 * fade;
      shake = Math.max(shake, 0.08 * fade);
      y += 0.35 * Math.sin(Math.min(1, sincePoke / 0.45) * Math.PI);
    }

    b.rotation.y += dt * spin;
    b.rotation.x = THREE.MathUtils.damp(b.rotation.x, 0.2 + pointer.y * 0.4, 2, dt);
    b.rotation.z = THREE.MathUtils.damp(b.rotation.z, 0.35 - pointer.x * 0.4, 2, dt);
    b.position.x = THREE.MathUtils.damp(b.position.x, x, 8, dt) + (Math.random() - 0.5) * shake;
    b.position.y = THREE.MathUtils.damp(b.position.y, y, 8, dt) + (Math.random() - 0.5) * shake;
    b.scale.setScalar(THREE.MathUtils.damp(b.scale.x, scale, 7, dt));
  });

  const intro = phase !== "entered" && phase !== "ritual";

  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[3, 6, 4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-4e-4}
      />
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2.5} position={[0, 5, -3]} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-5, 1, 2]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer form="ring" color="#ffd9a8" intensity={1.5} position={[4, 2, 4]} scale={2} />
      </Environment>

      {intro && (
        <>
          <Bag3D phase={phase} bagRef={bag} stripRef={strip} mouthRef={mouth} pouchRef={pouch} onOpenRequest={onOpenRequest} />
          <Physics gravity={[0, -9.81, 0]} paused={phase === "loading" || phase === "gate"}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[20, 0.5, 20]} position={[0, -2.25, 0]} />
            </RigidBody>
            <BeanSpill count={beanCount} active={phase === "spilling" || phase === "falling"} mouth={mouth} />
          </Physics>
          {/* Shadow catcher */}
          <mesh rotation-x={-Math.PI / 2} position={[0, -1.75, 0]} receiveShadow>
            <planeGeometry args={[40, 40]} />
            <shadowMaterial opacity={0.2} />
          </mesh>
        </>
      )}

      <HeroBean
        beanRef={bean}
        onPoke={() => {
          pokedAt.current = performance.now() / 1000;
          playCrack();
          emit("fc-poke");
        }}
        live={phase === "entered"}
      />
      {phase === "entered" && <Exhibits />}
    </>
  );
}

/** The fixed, full-screen WebGL layer behind every phase. Pointer events come from the whole page. */
export default function Experience(props: SceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 1.1, 7], fov: FOV }}
      gl={{ antialias: true }}
      style={{ position: "fixed", inset: 0 }}
      eventSource={typeof document !== "undefined" ? document.body : undefined}
      eventPrefix="client"
    >
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </Canvas>
  );
}
