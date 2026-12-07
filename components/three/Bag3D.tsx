"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { BURGUNDY, MINT } from "@/lib/colors";

const INK = "#15161A";

/**
 * The sealed bag as a subdivided box bent into a pouch: rounded sides, a
 * slightly fuller bottom and a top that pinches flat into the seal. A morph
 * target holds the opened shape (the top parts into a mouth); the intro
 * animates its influence from 0 to 1.
 */
function makePouchGeometry(width = 2, height = 3, depth = 0.9) {
  const geo = new THREE.BoxGeometry(width, height, depth, 40, 60, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const open = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = x / (width / 2); // -1..1 across
    const v = y / (height / 2); // -1..1 up
    // Pillow: full in the middle, thin at the side gussets, a touch rounder at the base.
    const belly = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 6))) * (1 + Math.max(0, -v) ** 2 * 0.06);
    const seal = THREE.MathUtils.smoothstep(v, 0.68, 0.96);
    const waist = 1 - 0.025 * Math.cos(v * Math.PI);
    const closed = belly * THREE.MathUtils.lerp(1, 0.05, seal);
    const opened = belly * THREE.MathUtils.lerp(1, 0.7, seal) * (0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - u * u)));
    pos.setXYZ(i, x * waist, y, z * Math.max(closed, 0.04));
    open.set([x * waist * (1 + seal * 0.03), y - seal * 0.04, z * Math.max(opened, 0.04)], i * 3);
  }
  geo.computeVertexNormals();

  // Normals for the open shape, from a copy with the morphed positions.
  const openGeo = geo.clone();
  openGeo.setAttribute("position", new THREE.BufferAttribute(open, 3));
  openGeo.computeVertexNormals();
  geo.morphAttributes.position = [new THREE.BufferAttribute(open, 3)];
  geo.morphAttributes.normal = [openGeo.attributes.normal];
  return geo;
}

/** A faint coffee cup ring for the label. */
function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const radius = r + (Math.random() - 0.5) * 10;
    const start = Math.random() * Math.PI * 2;
    ctx.strokeStyle = `rgba(110, 60, 25, ${0.04 + Math.random() * 0.08})`;
    ctx.lineWidth = 2 + Math.random() * 7;
    ctx.beginPath();
    ctx.arc(x + (Math.random() - 0.5) * 4, y + (Math.random() - 0.5) * 4, radius, start, start + 0.4 + Math.random() * 1.6);
    ctx.stroke();
  }
  const fill = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  fill.addColorStop(0, "rgba(120, 70, 30, 0.02)");
  fill.addColorStop(1, "rgba(120, 70, 30, 0.08)");
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The front of the bag: wordmark, bean logo and a spec-sheet label, drawn once the fonts load. */
async function makeLabelTexture() {
  try {
    await Promise.all([
      document.fonts.load('700 120px "Familjen Grotesk"'),
      document.fonts.load('500 30px "JetBrains Mono"'),
      document.fonts.load('600 60px "Familjen Grotesk"'),
    ]);
  } catch {
    /* draw with fallbacks */
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1536;
  const ctx = canvas.getContext("2d")!;
  const mono = '500 26px "JetBrains Mono", monospace';

  ctx.fillStyle = MINT;
  ctx.fillRect(0, 0, 1024, 1536);
  // Heat-seal lines under the top
  ctx.strokeStyle = "rgba(0,0,0,0.08)";
  ctx.lineWidth = 6;
  for (const y of [150, 172, 194]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Bean-in-a-ring logo
  ctx.strokeStyle = BURGUNDY;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(140, 330, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(140, 330);
  ctx.rotate(-0.5);
  ctx.fillStyle = BURGUNDY;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = MINT;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.bezierCurveTo(-10, -10, 10, 10, 0, 30);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = INK;
  ctx.font = mono;
  ctx.textBaseline = "top";
  ["ROASTED IN", "SMALL BATCHES", "EST. 2026"].forEach((line, i) => ctx.fillText(line, 240, 290 + i * 34));
  ctx.textAlign = "right";
  ["MUSEUM", "OF THE", "BEAN"].forEach((line, i) => ctx.fillText(line, 944, 290 + i * 34));
  ctx.textAlign = "left";

  ctx.fillStyle = BURGUNDY;
  ctx.font = '700 200px "Familjen Grotesk", sans-serif';
  ctx.fillText("FIRST", 70, 450);
  ctx.fillText("CRACK", 70, 630);

  // The spec sheet
  ctx.fillStyle = "#F4EEE3";
  ctx.fillRect(70, 860, 884, 560);
  drawRing(ctx, 834, 920, 120);
  ctx.fillStyle = INK;
  ctx.font = '600 64px "Familjen Grotesk", sans-serif';
  ctx.fillText("Guji, Ethiopia", 110, 894);
  ctx.font = mono;
  ctx.textAlign = "right";
  ctx.fillText("No. 001", 914, 914);
  ctx.textAlign = "left";
  [
    ["PROCESS", "NATURAL"],
    ["ALTITUDE", "1,950–2,200 M"],
    ["ROAST", "●●○○○"],
    ["NOTES", "BLUEBERRY · JASMINE · CACAO"],
  ].forEach(([key, value], i) => {
    const y = 1020 + i * 84;
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = "rgba(21,22,26,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(110, y + 56);
    ctx.lineTo(914, y + 56);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText(key, 110, y + 14);
    ctx.textAlign = "right";
    ctx.fillText(value, 914, y + 14);
    ctx.textAlign = "left";
  });
  ctx.font = mono;
  ctx.fillText("WHOLE BEAN", 70, 1450);
  ctx.textAlign = "right";
  ctx.fillText("250 G", 954, 1450);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

type Bag3DProps = {
  phase: string;
  bagRef: React.RefObject<THREE.Group | null>;
  stripRef: React.RefObject<THREE.Mesh | null>;
  mouthRef: React.RefObject<THREE.Object3D | null>;
  pouchRef: React.RefObject<THREE.Mesh | null>;
  onOpenRequest: () => void;
};

/** The sealed mint bag at the gate. It floats, tilts toward the pointer and opens on tap. */
export default function Bag3D({ phase, bagRef, stripRef, mouthRef, pouchRef, onOpenRequest }: Bag3DProps) {
  const geometry = useMemo(() => makePouchGeometry(2, 3, 0.9), []);
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: MINT, roughness: 0.85 }), []);
  const inside = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2a160c", roughness: 1 }), []);
  const front = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.82 }), []);
  const strip = useMemo(() => new THREE.MeshStandardMaterial({ color: "#A9CDB2", roughness: 0.8, transparent: true }), []);
  const [hovered, setHovered] = useState(false);
  const { pointer } = useThree();

  useEffect(() => {
    makeLabelTexture().then((texture) => {
      front.map = texture;
      front.needsUpdate = true;
    });
  }, [front]);

  useEffect(() => {
    document.body.style.cursor = hovered && phase === "gate" ? "pointer" : "";
  }, [hovered, phase]);

  useFrame(({ clock }, dt) => {
    const bag = bagRef.current;
    if (!bag || (phase !== "loading" && phase !== "gate")) return;
    const t = clock.elapsedTime;
    bag.position.y = 0.25 + Math.sin(t * 1.1) * 0.08;
    bag.rotation.y = THREE.MathUtils.damp(bag.rotation.y, Math.sin(t * 0.45) * 0.18 + pointer.x * 0.35, 3, dt);
    bag.rotation.x = THREE.MathUtils.damp(bag.rotation.x, -pointer.y * 0.12, 3, dt);
    bag.scale.setScalar(THREE.MathUtils.damp(bag.scale.x, hovered && phase === "gate" ? 1.03 : 1, 6, dt));
  });

  return (
    <group
      ref={bagRef}
      position={[0, 0.25, 0]}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      onClick={() => phase === "gate" && onOpenRequest()}
    >
      {/* Box faces: +x, -x, +y (the open top shows the dark inside), -y, +z (label), -z */}
      <mesh
        ref={pouchRef}
        geometry={geometry}
        material={[body, body, inside, body, front, body]}
        castShadow
        receiveShadow
        onUpdate={(m) => m.updateMorphTargets()}
      />
      {/* Tear strip */}
      <mesh ref={stripRef} position={[0, 1.66, 0]} material={strip} castShadow>
        <boxGeometry args={[2, 0.32, 0.05]} />
      </mesh>
      {/* Where beans leave the bag */}
      <object3D ref={mouthRef} position={[0, 1.45, 0]} />
    </group>
  );
}
