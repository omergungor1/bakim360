import fs from "node:fs";
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const oval = (x, r, c = "#102d43") =>
  '<ellipse cx="' +
  x +
  '" rx="' +
  r * 0.66 +
  '" ry="' +
  r +
  '" fill="' +
  c +
  '"/>';
const bolt = (i, r, x = 0) =>
  '<circle cx="' +
  (x + Math.cos((i * Math.PI) / 4) * r * 0.66) +
  '" cy="' +
  Math.sin((i * Math.PI) / 4) * r +
  '" r="4" fill="#163c50"/>';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 540">
<g stroke="#67d6ce" stroke-width="1.3" fill="none" stroke-linejoin="round">
<g opacity=".45" stroke-dasharray="6 6"><path d="M42 418L674 94M120 460L120 176M561 363V59M20 352L601 54M198 495L694 240"/></g>
<g transform="translate(310 285) rotate(-27) skewX(-14)">
<path fill="#163c50" d="M-46 93H210l-35 50H-81zM-81 143v13h255l1-13M174 156l36-50V93"/>
${oval(202, 116)}<path fill="#12354b" d="M0-116H202a76 116 0 0 1 0 232H0Z"/>
${seq(13, (i) => {
  let y = (i - 6) * 15,
    x = 201 + Math.sqrt(116 ** 2 - y ** 2) * 0.66;
  return '<path d="M' + (x - 21) + " " + y + 'h14" stroke-width="4"/>';
})}
${oval(171, 118)}${oval(163, 118)}
<path fill="#163c50" d="M0-116H153a76 116 0 0 1 0 232H0Z"/>
${seq(19, (i) => {
  let y = (i - 9) * 12,
    x = Math.sqrt(118 ** 2 - y ** 2) * 0.66;
  return '<path fill="#0b243a" d="M' + x + " " + y + 'h147l4 5h-151Z"/>';
})}
${oval(4, 120)}${oval(-6, 120)}${oval(-6, 111)}${seq(8, (i) => bolt(i, 101, -6))}
${oval(-14, 82)}${oval(-20, 77)}${oval(-34, 61)}${oval(-41, 59)}${oval(-43, 44)}
<path d="M-43 -26h-145v52h145a17 26 0 0 0 0-52" fill="#214a5d"/><path d="M-185-17h100l9-6h-100zM-185 15h152"/>${oval(-188, 26)}${oval(-188, 9)}
<path fill="#12354b" d="M55-84v-54l-38-26v54zM55-138h90v54H55zM55-138l-38-26h90l38 26zM17-164v-8h90l38 26v8M17-172l38 26h90M55-146v8"/>
<rect x="68" y="-126" width="62" height="27" rx="2"/><path d="M73-120h50m-50 6h36m-36 6h44"/>
<g stroke="#a0eee2">${oval(-96, 113, "none")}${oval(-103, 113, "none")}${oval(-103, 91, "none")}${seq(8, (i) => bolt(i, 102, -103))}</g>
</g>
<g stroke-width="1"><path d="M235 275L142 144H57M484 305l80 91h102M392 129l37-70h110"/>${[
  [235, 275],
  [484, 305],
  [392, 129],
]
  .map(
    ([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#76ede2"/>',
  )
  .join("")}</g></g>
<g font-family="monospace" font-size="13" letter-spacing="2" fill="#94e3da"><text x="58" y="134">01 / 03</text><text x="598" y="386">02 / 03</text><text x="448" y="49">03 / 03</text></g></svg>`;
fs.writeFileSync("public/motor.svg", svg);
