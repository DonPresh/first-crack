"use client";

import { useMemo } from "react";
import type * as THREE from "three";
import { setCursor } from "@/lib/cursor";
import { makeBeanGeometry, makeBeanMaterial } from "./bean";

/**
 * The single close-up bean. It flies out of the bag at the end of the intro,
 * then lives in the museum: beside the hero text and at the roast stop.
 * The scene moves it; this component only draws it and takes taps once `live`.
 */
export default function HeroBean({
  beanRef,
  onPoke,
  live,
}: {
  beanRef: React.RefObject<THREE.Mesh | null>;
  onPoke: () => void;
  live: boolean;
}) {
  const geometry = useMemo(() => makeBeanGeometry(96), []);
  const material = useMemo(() => makeBeanMaterial(true), []);
  return (
    <mesh
      ref={beanRef}
      geometry={geometry}
      material={material}
      visible={false}
      castShadow
      onClick={
        live
          ? (e) => {
              e.stopPropagation();
              onPoke();
            }
          : undefined
      }
      onPointerOver={live ? () => setCursor("bean", "pointer") : undefined}
      onPointerOut={live ? () => setCursor("bean", null) : undefined}
    />
  );
}
