/** A coach seen from the side and slightly above, drawn for each colour. */
export function coach(color: string, facing: "east" | "west") {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 72;
  const g = c.getContext("2d")!;
  if (facing === "west") {
    g.translate(128, 0);
    g.scale(-1, 1);
  }
  const shape = (x: number, y: number, w: number, h: number, r: number | number[], fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  // White sticker edge with a soft shadow, so it stands out on light and dark maps.
  g.shadowColor = "rgba(5, 3, 20, 0.45)";
  g.shadowBlur = 9;
  g.shadowOffsetY = 5;
  shape(8, 12, 112, 46, [12, 24, 15, 10], "#fff");
  g.shadowColor = "transparent";
  shape(13, 17, 102, 36, [8, 20, 11, 6], color);
  shape(13, 17, 92, 9, [8, 8, 0, 0], "rgba(255,255,255,0.45)"); // roof
  shape(13, 44, 102, 9, [0, 0, 11, 6], "rgba(0,0,0,0.3)"); // under frame
  for (const x of [20, 36, 52, 68]) shape(x, 29, 12, 11, 3, "#14102b");
  shape(88, 28, 21, 13, [3, 11, 4, 3], "#dff1ff"); // driver's window
  shape(20, 41, 89, 3, 1.5, "#ffe0a3"); // gold line
  for (const x of [24, 36, 86, 98]) shape(x, 52, 10, 9, 5, "#14102b"); // wheels
  return g.getImageData(0, 0, 128, 72);
}
