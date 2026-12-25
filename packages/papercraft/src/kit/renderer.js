// Renders a paper scene by averaging many passes. Each pass moves the lamp, the
// skylight, and one bounced light a little, and the average has the soft shadows,
// darkened creases, and color spill of a photograph.
import * as THREE from "three";
import { createRandom } from "./kit.js";

const visibleWidth = 12;
const fieldOfView = 20;
const cameraDrop = 4.6;

// Evenly spread values between 0 and 1. They cover the range with fewer passes
// than random numbers would need.
function halton(index, base) {
  let fraction = 1;
  let result = 0;
  let remaining = index;

  while (remaining > 0) {
    fraction /= base;
    result += fraction * (remaining % base);
    remaining = Math.floor(remaining / base);
  }

  return result;
}

function createCamera({ width, height }) {
  const visibleHeight = visibleWidth * (height / width);
  const distance = visibleHeight / 2 / Math.tan(THREE.MathUtils.degToRad(fieldOfView / 2));
  const camera = new THREE.PerspectiveCamera(fieldOfView, width / height, 1, 100);
  const drop = Math.min(cameraDrop, distance * 0.26);

  camera.position.set(0, -drop, Math.sqrt(distance ** 2 - drop ** 2));
  camera.lookAt(0, 0, 0);
  return camera;
}

function createLamp(scene) {
  const lamp = new THREE.SpotLight("#ffe3bf", 235, 0, 0.62, 0.9, 1.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(4096, 4096);
  lamp.shadow.camera.near = 4;
  lamp.shadow.camera.far = 40;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.01;
  lamp.target.position.set(-0.6, 0.2, 0);
  scene.add(lamp, lamp.target);
  return lamp;
}

function createSky(scene) {
  const sky = new THREE.DirectionalLight("#dde6ff", 1.9);
  sky.castShadow = true;
  sky.shadow.mapSize.set(2048, 2048);
  Object.assign(sky.shadow.camera, {
    left: -7.5,
    right: 7.5,
    top: 6,
    bottom: -6,
    near: 1,
    far: 40,
  });
  sky.shadow.bias = -0.0006;
  sky.shadow.normalBias = 0.014;
  scene.add(sky);
  return sky;
}

function createBounce(scene) {
  const bounce = new THREE.PointLight("#fff", 0, 0, 2);
  bounce.castShadow = true;
  bounce.shadow.mapSize.set(512, 512);
  bounce.shadow.camera.near = 0.02;
  bounce.shadow.camera.far = 14;
  bounce.shadow.bias = -0.002;
  bounce.shadow.normalBias = 0.02;
  scene.add(bounce);
  return bounce;
}

// Follows one ray from the lamp and puts a light in the color of what it hits.
function placeBounce({ bounce, lamp, meshes, raycaster, sample }) {
  const target = new THREE.Vector3(
    (halton(sample, 5) - 0.5) * 12,
    (halton(sample, 7) - 0.5) * 6.4,
    0,
  );
  const direction = target.sub(lamp.position).normalize();
  raycaster.set(lamp.position, direction);
  const [hit] = raycaster.intersectObjects(meshes, false);

  bounce.intensity = 0;

  if (!hit) {
    return;
  }

  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);

  if (normal.dot(direction) > 0) {
    normal.negate();
  }

  bounce.position.copy(hit.point).addScaledVector(normal, 1.1);
  // Some materials, such as MeshNormalMaterial, have no color of their own.
  bounce.color.set(hit.object.material.color ?? "#fff");
  bounce.intensity = 3.6 * Math.max(0, -normal.dot(direction));
}

// Converts linear light to a displayable value. The shoulder keeps the grain in
// bright paper instead of letting it clip to white.
function toDisplay(value) {
  const compressed = value < 0.6 ? value : 0.6 + 0.4 * (1 - Math.exp(-(value - 0.6) / 0.4));

  return (
    255 * (compressed <= 0.0031308 ? 12.92 * compressed : 1.055 * compressed ** (1 / 2.4) - 0.055)
  );
}

function toDataUrl(total, samples, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const image = context.createImageData(width, height);
  const random = createRandom(5);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = (y * width + x) * 4;
      const destination = ((height - 1 - y) * width + x) * 4;
      // A trace of noise hides banding in the smooth shadows.
      const noise = (random() - 0.5) * 2.5;

      for (let channel = 0; channel < 3; channel += 1) {
        image.data[destination + channel] = toDisplay(total[source + channel] / samples) + noise;
      }

      image.data[destination + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

export function renderScene(scene, { size, deviceScaleFactor, samples }) {
  const width = Math.round(size.width * deviceScaleFactor);
  const height = Math.round(size.height * deviceScaleFactor);
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  const camera = createCamera(size);
  const meshes = scene.children.filter((child) => child.isMesh);
  const lamp = createLamp(scene);
  const sky = createSky(scene);
  const bounce = createBounce(scene);
  scene.add(new THREE.AmbientLight("#c4d2ff", 0.12));
  scene.updateMatrixWorld(true);

  const raycaster = new THREE.Raycaster();
  const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType });
  const pass = new Float32Array(width * height * 4);
  const total = new Float32Array(pass.length);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let sample = 1; sample <= samples; sample += 1) {
    lamp.position.set(
      -7.6 + (halton(sample, 2) - 0.5) * 2.4,
      6.4 + (halton(sample, 3) - 0.5) * 2.4,
      8.6,
    );

    const radius = Math.sqrt((sample - 0.5) / samples) * 0.95;
    const angle = sample * goldenAngle;
    sky.position.set(
      radius * Math.cos(angle) * 18,
      radius * Math.sin(angle) * 18,
      Math.sqrt(1 - radius ** 2) * 18,
    );
    placeBounce({ bounce, lamp, meshes, raycaster, sample });

    // Shifting the camera by less than a pixel smooths the edges.
    camera.setViewOffset(
      width,
      height,
      halton(sample, 2) - 0.5,
      halton(sample, 3) - 0.5,
      width,
      height,
    );
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pass);

    for (let index = 0; index < total.length; index += 1) {
      total[index] += pass[index];
    }
  }

  return toDataUrl(total, samples, width, height);
}
