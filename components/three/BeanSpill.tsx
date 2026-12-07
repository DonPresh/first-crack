"use client";

import { useFrame } from "@react-three/fiber";
import { InstancedRigidBodies, type InstancedRigidBodyProps, type RapierRigidBody } from "@react-three/rapier";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { makeBeanGeometry, makeBeanMaterial } from "./bean";

const mouthPos = new THREE.Vector3();
const mouthQuat = new THREE.Quaternion();
const mouthUp = new THREE.Vector3();

/** One bean leaves the bag every this many seconds. */
const INTERVAL = 0.011;

/**
 * The beans that pour out of the opened bag: instanced rigid bodies parked far
 * below the scene with gravity off, then released one by one from the bag's
 * mouth with a push along its tilt.
 */
export default function BeanSpill({ count, active, mouth }: { count: number; active: boolean; mouth: React.RefObject<THREE.Object3D | null> }) {
  const geometry = useMemo(() => makeBeanGeometry(18), []);
  const material = useMemo(() => makeBeanMaterial(false), []);
  const bodies = useRef<RapierRigidBody[]>(null);
  const released = useRef(0);
  const startedAt = useRef<number | null>(null);

  const instances = useMemo<InstancedRigidBodyProps[]>(
    () =>
      Array.from({ length: count }, (_, i) => {
        const s = 0.1 + Math.random() * 0.025;
        return {
          key: "bean-" + i,
          // Parked in a grid out of sight until released.
          position: [(i % 25) * 0.6 - 7, -60 - Math.floor(i / 25) * 0.6, 0],
          rotation: [Math.random() * 6, Math.random() * 6, Math.random() * 6],
          scale: [s, s, s],
        };
      }),
    [count],
  );

  useFrame(({ clock }) => {
    if (!active || !bodies.current || !mouth.current) return;
    if (startedAt.current === null) startedAt.current = clock.elapsedTime;
    const due = Math.min(count, Math.floor((clock.elapsedTime - startedAt.current) / INTERVAL));
    if (released.current >= due) return;

    mouth.current.getWorldPosition(mouthPos);
    mouth.current.getWorldQuaternion(mouthQuat);
    mouthUp.set(0, 1, 0).applyQuaternion(mouthQuat);

    while (released.current < due) {
      const body = bodies.current[released.current++];
      if (!body) continue;
      const jitter = () => (Math.random() - 0.5) * 0.35;
      body.setTranslation({ x: mouthPos.x + jitter(), y: mouthPos.y + jitter() * 0.5, z: mouthPos.z + jitter() }, true);
      const speed = 2.2 + Math.random() * 1.6;
      body.setLinvel({ x: mouthUp.x * speed + jitter() * 2, y: mouthUp.y * speed + 0.6, z: mouthUp.z * speed + jitter() * 3 + 0.6 }, true);
      body.setAngvel({ x: jitter() * 30, y: jitter() * 30, z: jitter() * 30 }, true);
      body.setGravityScale(1, true);
    }
  });

  return (
    <InstancedRigidBodies
      ref={bodies}
      instances={instances}
      colliders="hull"
      gravityScale={0}
      friction={0.9}
      restitution={0.25}
      linearDamping={0.15}
      angularDamping={0.4}
    >
      <instancedMesh args={[geometry, material, count]} castShadow receiveShadow frustumCulled={false} />
    </InstancedRigidBodies>
  );
}
