import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The roasted coffee bean, made in code: a sphere squashed into a bean, with
 * the centre crease pressed into its flat side and colour painted per vertex
 * (darker in the crease, a pale silverskin line inside it).
 */
export function makeBeanGeometry(detail = 64) {
  let geo: THREE.BufferGeometry = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.75));
  // Weld the seam so normals come out smooth after the vertices move.
  geo.deleteAttribute("uv");
  geo.deleteAttribute("normal");
  geo = mergeVertices(geo);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const uvs = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  const roast = new THREE.Color("#3f2012");
  const ridge = new THREE.Color("#6a3a1e");
  const crease = new THREE.Color("#2a140a");
  const silverskin = new THREE.Color("#b98a57");

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    uvs.set([Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5, v.y * 0.5 + 0.5], i * 2);

    const front = Math.max(0, v.z); // the flat side faces +z
    let x = v.x * 0.68;
    const y = v.y;
    let z = v.z * 0.52;
    if (z > 0) z *= 0.74; // flatter on the crease side

    // The crease: an S-curved groove down the flat side, fading at the tips.
    const fromCrease = x - 0.075 * Math.sin(y * 3.6);
    const tipFade = 1 - Math.pow(Math.abs(y), 5);
    const groove = Math.exp(-(fromCrease * fromCrease) / (0.065 * 0.065)) * front * tipFade;
    z -= groove * 0.42;
    x *= 1 + 0.05 * Math.sin(y * 2.2 + 0.6);
    pos.setXYZ(i, x, y, z);

    const lip = Math.exp(-((Math.abs(fromCrease) - 0.16) ** 2) / 0.006) * front;
    const c = roast.clone().lerp(ridge, Math.min(1, lip * 0.9 + 0.15 * Math.sin(x * 9 + y * 7) ** 2));
    const inner = Math.exp(-((Math.abs(fromCrease) - 0.07) ** 2) / 0.0012) * front * tipFade;
    c.lerp(crease, Math.min(1, inner * 0.8));
    c.lerp(silverskin, Math.min(1, Math.pow(groove, 2.2) * 0.9));
    colors.set([c.r, c.g, c.b], i * 3);
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

let bumpTexture: THREE.CanvasTexture | null = null;

/** Fine noise for the bean's slightly rough surface, shared by every bean material. */
function beanBump() {
  if (bumpTexture) return bumpTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const g = 110 + Math.random() * 120;
    img.data.set([g, g, g, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  bumpTexture = new THREE.CanvasTexture(canvas);
  bumpTexture.wrapS = bumpTexture.wrapT = THREE.RepeatWrapping;
  bumpTexture.repeat.set(3, 3);
  return bumpTexture;
}

/** `hero` is the close-up bean: glossier, with deeper texture. The spilled beans use the lighter version. */
export function makeBeanMaterial(hero = false) {
  return new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: hero ? 0.5 : 0.55,
    clearcoat: hero ? 0.35 : 0.2,
    clearcoatRoughness: 0.45,
    bumpMap: beanBump(),
    bumpScale: hero ? 0.9 : 0.5,
    sheen: 0.3,
    sheenColor: new THREE.Color("#a0683a"),
  });
}
