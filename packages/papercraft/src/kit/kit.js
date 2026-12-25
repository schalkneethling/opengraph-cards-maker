// The paper kit: every helper a scene needs to look like it was cut, folded,
// and lit on the same desk as the other cards in the series.
//
// Scenes use a flat desk seen from above. One unit is 100 pixels on a 1200 pixel
// wide card, the origin is the center of the card, y points up, and z points at
// the camera.
import * as THREE from "three";
import opentype from "opentype.js";

export const palette = {
  blue: "#2a4fa3",
  cream: "#f6ecd8",
  white: "#fffaf0",
  ink: "#262a38",
  red: "#e8512f",
  gold: "#f5b125",
  teal: "#2fa79b",
};

const textureSize = 1024;
const pixelsPerUnit = 220;

// A seeded generator, so that the same scene always produces the same picture.
export function createRandom(seed) {
  let state = seed;

  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function createCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext("2d", { willReadFrequently: true }) };
}

function drawFibers(random) {
  const { canvas, context } = createCanvas(textureSize, textureSize);
  context.fillStyle = "#808080";
  context.fillRect(0, 0, textureSize, textureSize);

  for (let index = 0; index < 40000; index += 1) {
    const shade = 80 + random() * 100;
    const angle = random() * Math.PI * 2;
    const length = 3 + random() * 14;
    const x = random() * textureSize;
    const y = random() * textureSize;
    const endX = x + Math.cos(angle) * length;
    const endY = y + Math.sin(angle) * length;

    context.strokeStyle = `rgb(${shade} ${shade} ${shade} / 28%)`;
    context.lineWidth = 0.7 + random() * 1.8;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo((x + endX) / 2 + random() * 3, (y + endY) / 2, endX, endY);
    context.stroke();
  }

  return context.getImageData(0, 0, textureSize, textureSize).data;
}

// Turns the fiber heights into surface directions, which is what catches light.
function createNormalCanvas(heights) {
  const { canvas, context } = createCanvas(textureSize, textureSize);
  const image = context.createImageData(textureSize, textureSize);
  const wrap = (value) => (value + textureSize) % textureSize;
  const heightAt = (x, y) => heights[(wrap(y) * textureSize + wrap(x)) * 4] / 255;
  const strength = 2.2;

  for (let y = 0; y < textureSize; y += 1) {
    for (let x = 0; x < textureSize; x += 1) {
      const slopeX = (heightAt(x - 1, y) - heightAt(x + 1, y)) * strength;
      const slopeY = (heightAt(x, y + 1) - heightAt(x, y - 1)) * strength;
      const scale = 1 / Math.hypot(slopeX, slopeY, 1);
      const offset = (y * textureSize + x) * 4;

      image.data[offset] = (slopeX * scale * 0.5 + 0.5) * 255;
      image.data[offset + 1] = (slopeY * scale * 0.5 + 0.5) * 255;
      image.data[offset + 2] = (scale * 0.5 + 0.5) * 255;
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

// Faint, uneven color, because real paper is never one flat value.
function createMottleCanvas(heights, random) {
  const { canvas, context } = createCanvas(textureSize, textureSize);
  const image = context.createImageData(textureSize, textureSize);

  for (let offset = 0; offset < image.data.length; offset += 4) {
    const value = 238 + (heights[offset] - 128) * 0.22 + (random() - 0.5) * 9;
    image.data[offset] = value;
    image.data[offset + 1] = value;
    image.data[offset + 2] = value;
    image.data[offset + 3] = 255;
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

function createRepeatingTexture(canvas, colorSpace) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.5, 0.5);

  if (colorSpace) {
    texture.colorSpace = colorSpace;
  }

  return texture;
}

async function loadFonts() {
  const faces = [
    new FontFace("Scene Mono", "url(/fonts/mono-500.woff2)", { weight: "500" }),
    new FontFace("Scene Mono", "url(/fonts/mono-800.woff2)", { weight: "800" }),
  ];

  await Promise.all(faces.map(async (face) => document.fonts.add(await face.load())));

  const response = await fetch("/fonts/display.woff");
  return opentype.parse(await response.arrayBuffer());
}

export async function createKit({ seed = 11 } = {}) {
  const random = createRandom(seed);
  const scene = new THREE.Scene();
  const displayFont = await loadFonts();
  const heights = drawFibers(random);
  const normalMap = createRepeatingTexture(createNormalCanvas(heights));
  const mottleCanvas = createMottleCanvas(heights, random);
  const mottleMap = createRepeatingTexture(mottleCanvas, THREE.SRGBColorSpace);
  const papers = new Map();

  // Returns the paper material for a CSS color. Materials pass through unchanged.
  function paper(color) {
    if (color.isMaterial) {
      return color;
    }

    if (!papers.has(color)) {
      papers.set(
        color,
        new THREE.MeshStandardMaterial({
          color,
          map: mottleMap,
          normalMap,
          roughness: 0.92,
          side: THREE.DoubleSide,
        }),
      );
    }

    return papers.get(color);
  }

  // Texture coordinates follow the desk, so the grain has one scale everywhere.
  function applyPaperGrain(geometry) {
    const { position, normal } = geometry.attributes;
    const uv = new Float32Array(position.count * 2);
    const offsetU = random() * 2;
    const offsetV = random() * 2;

    for (let index = 0; index < position.count; index += 1) {
      const facingX = Math.abs(normal.getX(index));
      const facingY = Math.abs(normal.getY(index));
      const facingZ = Math.abs(normal.getZ(index));
      let u = position.getX(index);
      let v = position.getZ(index);

      if (facingZ >= facingX && facingZ >= facingY) {
        v = position.getY(index);
      } else if (facingX > facingY) {
        u = position.getY(index);
      }

      uv[index * 2] = u + offsetU;
      uv[index * 2 + 1] = v + offsetV;
    }

    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }

  function place(geometry, material, { x = 0, y = 0, z = 0, rotation = 0 }) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rotation;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  // Puts any geometry on the desk as a piece of paper.
  function add(geometry, color, position = {}) {
    applyPaperGrain(geometry);
    return place(geometry, paper(color), position);
  }

  function backdrop(color) {
    return add(new THREE.PlaneGeometry(40, 30), color);
  }

  // Flat paper cut to any outline. `grow` widens the outline, for backing layers.
  function cut(shapes, { thickness = 0.03, grow = 0 } = {}) {
    return new THREE.ExtrudeGeometry(shapes, {
      depth: thickness,
      bevelEnabled: true,
      bevelSize: 0.005 + grow,
      bevelOffset: grow ? 0 : -0.003,
      bevelThickness: 0.005,
      bevelSegments: grow ? 1 : 2,
      curveSegments: 20,
    });
  }

  function rectangle(width, height, radius = 0.02) {
    const right = width / 2;
    const top = height / 2;
    const shape = new THREE.Shape();

    shape.moveTo(-right + radius, -top);
    shape.lineTo(right - radius, -top);
    shape.quadraticCurveTo(right, -top, right, -top + radius);
    shape.lineTo(right, top - radius);
    shape.quadraticCurveTo(right, top, right - radius, top);
    shape.lineTo(-right + radius, top);
    shape.quadraticCurveTo(-right, top, -right, top - radius);
    shape.lineTo(-right, -top + radius);
    shape.quadraticCurveTo(-right, -top, -right + radius, -top);
    return shape;
  }

  function polygon(points) {
    return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  }

  function circle(radius) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radius, 0, Math.PI * 2);
    return shape;
  }

  function bend(geometry, width, height, lift) {
    const { position } = geometry.attributes;

    for (let index = 0; index < position.count; index += 1) {
      const across = (position.getX(index) / width) * 2;
      const up = (position.getY(index) / height) * 2;
      position.setZ(index, position.getZ(index) + lift(across, up));
    }

    geometry.computeVertexNormals();
    return geometry;
  }

  // A rectangular sheet that can curl. `lift(across, up)` returns a height, and
  // both arguments run from -1 to 1.
  function sheet(width, height, { lift = () => 0, thickness = 0.03 } = {}) {
    return bend(new THREE.BoxGeometry(width, height, thickness, 40, 24, 1), width, height, lift);
  }

  // A strip that follows [x, z] points, for rolls, arches, and folds.
  function ribbon(points, width, { thickness = 0.025 } = {}) {
    const vertices = [];
    const indices = [];
    const y = width / 2;

    points.forEach(([x, z], index) => {
      const [previousX, previousZ] = points[Math.max(0, index - 1)];
      const [nextX, nextZ] = points[Math.min(points.length - 1, index + 1)];
      const length = Math.hypot(nextX - previousX, nextZ - previousZ) || 1;
      const offsetX = (-(nextZ - previousZ) / length) * (thickness / 2);
      const offsetZ = ((nextX - previousX) / length) * (thickness / 2);
      const upperBottom = [x + offsetX, -y, z + offsetZ];
      const upperTop = [x + offsetX, y, z + offsetZ];
      const lowerBottom = [x - offsetX, -y, z - offsetZ];
      const lowerTop = [x - offsetX, y, z - offsetZ];

      // Faces do not share vertices, which keeps the paper edges crisp.
      vertices.push(...upperBottom, ...upperTop, ...lowerBottom, ...lowerTop);
      vertices.push(...upperBottom, ...lowerBottom, ...upperTop, ...lowerTop);
    });

    for (let index = 0; index < points.length - 1; index += 1) {
      const start = index * 8;
      const end = start + 8;

      for (const [first, second] of [
        [0, 1],
        [3, 2],
        [5, 4],
        [6, 7],
      ]) {
        indices.push(start + first, end + first, end + second);
        indices.push(start + first, end + second, start + second);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  // A folded box frame around an opening. The profile lists [distance from the
  // opening, height] from the outside in, and the corners get mitered creases.
  function frame(
    width,
    height,
    {
      profile = [
        [0.17, 0],
        [0.15, 0.3],
        [0.13, 0.33],
        [0.015, 0.4],
        [0, 0.39],
        [0, 0],
      ],
    } = {},
  ) {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    const vertices = [];
    const pointAt = ([directionX, directionY], [distance, z]) => [
      directionX * (width / 2 + distance),
      directionY * (height / 2 + distance),
      z,
    ];

    corners.forEach((corner, side) => {
      const nextCorner = corners[(side + 1) % 4];

      for (let step = 0; step < profile.length - 1; step += 1) {
        const a = pointAt(corner, profile[step]);
        const b = pointAt(nextCorner, profile[step]);
        const c = pointAt(nextCorner, profile[step + 1]);
        const d = pointAt(corner, profile[step + 1]);
        vertices.push(...a, ...c, ...b, ...a, ...d, ...c);
      }
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  // Outlines for display lettering, taken from the font so spelling is exact.
  function letters(text, size, tracking = size * 0.0074) {
    const outline = new THREE.ShapePath();
    const scale = size / displayFont.unitsPerEm;
    const glyphs = displayFont.stringToGlyphs(text);
    let x = 0;

    glyphs.forEach((glyph, index) => {
      if (glyph.index === 0) {
        throw new Error(
          `The display font cannot draw "${[...text][index]}". It covers Latin text only.`,
        );
      }

      for (const command of glyph.getPath(x, 0, size).commands) {
        if (command.type === "M") {
          outline.moveTo(command.x, -command.y);
        } else if (command.type === "L") {
          outline.lineTo(command.x, -command.y);
        } else if (command.type === "Q") {
          outline.quadraticCurveTo(command.x1, -command.y1, command.x, -command.y);
        } else if (command.type === "C") {
          outline.bezierCurveTo(
            command.x1,
            -command.y1,
            command.x2,
            -command.y2,
            command.x,
            -command.y,
          );
        }
      }

      const kerning = glyphs[index + 1]
        ? displayFont.getKerningValue(glyph, glyphs[index + 1]) * scale
        : 0;
      x += glyph.advanceWidth * scale + kerning + tracking;
    });

    return { shapes: outline.toShapes(true), width: x - tracking };
  }

  // The card title: paper letters on a colored backing layer. The size drops until
  // the line fits. Each word is { text, color, layer }.
  function headline(words, { y = 1.42, size = 1.62, maxWidth = 10.4 } = {}) {
    const gapRatio = 0.25;
    const measure = (candidate) => {
      const sets = words.map((word) => letters(word.text, candidate));
      const gaps = (words.length - 1) * candidate * gapRatio;
      return { sets, width: sets.reduce((total, set) => total + set.width, gaps) };
    };
    let fitted = size;
    let { sets, width } = measure(fitted);

    if (width > maxWidth) {
      fitted = size * (maxWidth / width);
      ({ sets, width } = measure(fitted));
    }

    let x = -width / 2;

    sets.forEach((set, index) => {
      const { color = palette.cream, layer = palette.red } = words[index];
      add(cut(set.shapes, { thickness: 0.05, grow: 0.028 * fitted }), layer, { x, y, z: 0.03 });
      add(cut(set.shapes, { thickness: 0.06 }), color, { x, y, z: 0.13 });
      x += set.width + fitted * gapRatio;
    });
  }

  // Prints exact text on a surface that bends the same way as the sheet below it.
  // Each line is { text, bold }.
  function print(
    lines,
    {
      width,
      height,
      lift = () => 0,
      background = palette.cream,
      ink = palette.ink,
      size = 0.21,
      leading = 0.29,
      left = 0.15,
      top = 0.32,
      ...position
    },
  ) {
    const { canvas, context } = createCanvas(width * pixelsPerUnit, height * pixelsPerUnit);
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "multiply";
    context.fillStyle = context.createPattern(mottleCanvas, "repeat");
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = ink;
    // Any letter spacing turns ligatures off, so "<=" stays two characters.
    context.letterSpacing = "0.01px";

    lines.forEach(({ text, bold }, index) => {
      context.font = `${bold ? 800 : 500} ${size * pixelsPerUnit}px "Scene Mono"`;

      if (
        (left * 2 * pixelsPerUnit + context.measureText(text).width) / pixelsPerUnit >
        width + left
      ) {
        throw new Error(`"${text}" does not fit on paper ${width.toFixed(2)} units wide.`);
      }

      context.fillText(text, left * pixelsPerUnit, (top + index * leading) * pixelsPerUnit);
    });

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 16;

    const mesh = place(
      bend(new THREE.PlaneGeometry(width, height, 40, 24), width, height, lift),
      new THREE.MeshStandardMaterial({ map, roughness: 0.92, side: THREE.DoubleSide }),
      position,
    );
    mesh.castShadow = false;
    return mesh;
  }

  // A caption slip with a lifted corner, sized to its text.
  function label(lines, { x = 0, y = 0, z = 0.06, rotation = (random() - 0.5) * 0.035 } = {}) {
    const longest = Math.max(...lines.map(({ text }) => text.length));
    const width = longest * 0.1262 + 0.32;
    const height = 0.16 + lines.length * 0.29;
    const lift = (across, up) => 0.05 * Math.max(0, across) ** 3 + 0.03 * Math.max(0, -up) ** 3;

    add(sheet(width, height, { lift, thickness: 0.02 }), palette.cream, { x, y, z, rotation });
    print(lines, {
      width: width - 0.004,
      height: height - 0.004,
      lift,
      x,
      y,
      z: z + 0.0125,
      rotation,
    });
    return { width, height };
  }

  return {
    THREE,
    add,
    backdrop,
    circle,
    cut,
    frame,
    headline,
    label,
    letters,
    palette,
    paper,
    polygon,
    print,
    random,
    rectangle,
    ribbon,
    scene,
    sheet,
  };
}
