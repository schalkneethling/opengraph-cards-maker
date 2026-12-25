// Shared First CSS: one roll of paper runs through every box, and what each box
// adds stays inside its own walls.
export const alt =
  "Papercraft scene titled Shared First. One strip of paper, labeled shared, display: grid, unrolls through three framed boxes. The boxes arrange the same three cards in one, two, and three columns.";

const gap = 0.12;

const boxes = [
  { x: -2.12, width: 1.12, color: "red", columns: 1, query: "width < 40em" },
  { x: 0.5, width: 1.78, color: "gold", columns: 2, query: "40em <= width < 60em" },
  { x: 3.86, width: 3.05, color: "teal", columns: 3, query: "width >= 60em" },
];

const boxHeight = 2.2;
const rowY = -1.2;
const rollX = -5.22;
const frameWall = 0.17;

function addPicture(kit, index, { x, y, z, width, height }) {
  const { palette } = kit;
  const right = width / 2;
  const top = height / 2;

  kit.add(
    kit.cut(kit.rectangle(width, height), { thickness: 0.02 }),
    [palette.gold, palette.teal, palette.red][index],
    { x, y, z },
  );

  if (index === 0) {
    kit.add(kit.cut(kit.circle(height * 0.27)), palette.white, { x, y, z: z + 0.05 });
  } else if (index === 1) {
    const front = [
      [-right, -top],
      [width * 0.28, -top],
      [-width * 0.12, height * 0.25],
    ];
    const back = [
      [-width * 0.1, -top],
      [right, -top],
      [width * 0.24, height * 0.05],
    ];
    kit.add(kit.cut(kit.polygon(front)), palette.white, { x, y, z: z + 0.04 });
    kit.add(kit.cut(kit.polygon(back)), palette.ink, { x, y, z: z + 0.08 });
  } else {
    const reach = height * 0.3;
    const diamond = [
      [-reach, 0],
      [0, -reach],
      [reach, 0],
      [0, reach],
    ];
    kit.add(kit.cut(kit.polygon(diamond)), palette.white, { x, y, z: z + 0.05 });
  }
}

function addCard(kit, index, { x, y, width, height }) {
  const z = 0.24;
  const pictureHeight = height * 0.56;
  const textY = y - height / 2 + height * 0.3;
  const lift = (across, up) => 0.035 * across ** 2 * up ** 2;

  kit.add(kit.sheet(width, height, { lift }), kit.palette.white, {
    x,
    y,
    z,
    rotation: (kit.random() - 0.5) * 0.03,
  });
  addPicture(kit, index, {
    x,
    y: y + height / 2 - pictureHeight / 2 - 0.04,
    z: z + 0.03,
    width: width - 0.14,
    height: pictureHeight - 0.06,
  });
  kit.add(kit.cut(kit.rectangle(width * 0.7, 0.055, 0.01), { thickness: 0.012 }), kit.palette.ink, {
    x: x - width * 0.08,
    y: textY,
    z: z + 0.02,
  });
  kit.add(
    kit.cut(kit.rectangle(width * 0.46, 0.045, 0.01), { thickness: 0.012 }),
    kit.palette.cream,
    { x: x - width * 0.2, y: textY - 0.11, z: z + 0.02 },
  );
}

function addBox(kit, { x, width, color, columns, query }) {
  const rows = Math.ceil(3 / columns);
  const cardWidth = (width - gap * (columns + 1)) / columns;
  const cardHeight = columns === 3 ? 1.2 : (boxHeight - gap * (rows + 1)) / rows;
  const firstX = x - width / 2 + gap + cardWidth / 2;
  const firstY = rowY + ((rows - 1) * (cardHeight + gap)) / 2;

  kit.add(
    kit.cut(kit.rectangle(width + 0.1, boxHeight + 0.1), { thickness: 0.015 }),
    kit.palette[color],
    { x, y: rowY, z: 0.01 },
  );
  kit.add(kit.frame(width, boxHeight), kit.palette.white, { x, y: rowY });

  for (let index = 0; index < 3; index += 1) {
    addCard(kit, index, {
      x: firstX + (index % columns) * (cardWidth + gap),
      y: firstY - Math.floor(index / columns) * (cardHeight + gap),
      width: cardWidth,
      height: cardHeight,
    });
  }

  kit.label([{ text: query, bold: true }, { text: Array(columns).fill("1fr").join(" ") }], {
    x,
    y: 0.62,
  });
}

function addRoll(kit) {
  const points = [];
  const outerRadius = 0.46;
  const innerRadius = 0.12;

  for (let step = 0; step <= 260; step += 1) {
    const progress = step / 260;
    const angle = -Math.PI / 2 - (1 - progress) * Math.PI * 9;
    const radius = innerRadius + (outerRadius - innerRadius) * progress;
    points.push([rollX + Math.cos(angle) * radius, outerRadius + 0.03 + Math.sin(angle) * radius]);
  }

  const walls = boxes.flatMap(({ x, width }) => [
    x - width / 2 - frameWall,
    x + width / 2 + frameWall,
  ]);
  const stops = [rollX, ...walls, 8];
  const heightAt = (section, progress) => {
    const isInsideBox = section % 2 === 1;
    const arch = isInsideBox ? 0 : section === 0 ? 0.05 : 0.18;
    const base = section === 0 ? 0.03 + 0.1 * progress : 0.13;
    return base + Math.sin(Math.PI * progress) ** 2 * arch;
  };

  for (let section = 0; section < stops.length - 1; section += 1) {
    const start = stops[section];
    const length = stops[section + 1] - start;

    for (let step = 1; step <= 40; step += 1) {
      const progress = step / 40;
      points.push([start + length * progress, heightAt(section, progress)]);
    }
  }

  kit.add(kit.ribbon(points, 0.92), kit.palette.cream, { y: rowY });

  const width = 1.75;
  const x = -3.65;
  const firstSection = walls[0] - rollX;

  kit.print([{ text: "shared", bold: true }, { text: "display: grid" }], {
    x,
    y: rowY,
    width,
    height: 0.8,
    size: 0.19,
    left: 0.06,
    top: 0.36,
    leading: 0.28,
    lift: (across) => heightAt(0, (x + (across * width) / 2 - rollX) / firstSection) + 0.0155,
  });
}

export default function sharedFirst({ kit }) {
  kit.backdrop(kit.palette.blue);
  kit.headline([
    { text: "Shared", layer: kit.palette.red },
    { text: "First", layer: kit.palette.gold },
  ]);
  boxes.forEach((box) => addBox(kit, box));
  addRoll(kit);
}
