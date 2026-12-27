"use strict";
// Each nation's flag as SVG, 30 wide and 20 tall. The menus and the 3D vehicles both use them.
globalThis.FLAGS = (() => {
const star = (x, y, r, c) => `<path fill="${c}" d="M${Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, k = i % 2 ? r * 0.4 : r; return `${(x + Math.sin(a) * k).toFixed(2)} ${(y - Math.cos(a) * k).toFixed(2)}`; }).join("L")}Z"/>`;
const bar = (x, y, w, h, c) => `<path fill="${c}" d="M${x} ${y}h${w}v${h}h${-w}z"/>`, line = (d, w, c) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
return {
  us: bar(0, 0, 30, 20, "#fff") + [0, 1, 2, 3, 4, 5, 6].map(i => bar(0, i * 3.077, 30, 1.54, "#b22234")).join("") + bar(0, 0, 13, 10.8, "#3c3b6e") + [0, 1, 2, 3, 4].map(i => [0, 1, 2].map(j => star(1.8 + i * 2.35, 2 + j * 3.3, 1.1, "#fff")).join("")).join(""),
  russia: bar(0, 0, 30, 20, "#fff") + bar(0, 6.67, 30, 6.67, "#0039a6") + bar(0, 13.33, 30, 6.67, "#d52b1e"),
  germany: bar(0, 0, 30, 20, "#111") + bar(0, 6.67, 30, 6.67, "#dd0000") + bar(0, 13.33, 30, 6.67, "#ffce00"),
  uk: bar(0, 0, 30, 20, "#012169") + line("M0 0L30 20M30 0L0 20", 4, "#fff") + line("M0 0L30 20M30 0L0 20", 1.6, "#c8102e") + line("M15 0V20M0 10H30", 6.6, "#fff") + line("M15 0V20M0 10H30", 4, "#c8102e"),
  france: bar(0, 0, 10, 20, "#0055a4") + bar(10, 0, 10, 20, "#fff") + bar(20, 0, 10, 20, "#ef4135"),
  japan: bar(0, 0, 30, 20, "#fff") + '<circle cx="15" cy="10" r="6" fill="#bc002d"/>',
  korea: bar(0, 0, 30, 20, "#fff") + '<g transform="rotate(33.7 15 10)"><circle cx="15" cy="10" r="5" fill="#0047a0"/><path fill="#cd2e3a" d="M10 10a5 5 0 0 1 10 0a2.5 2.5 0 0 1 -5 0a2.5 2.5 0 0 0 -5 0z"/></g>' +
    [[5.5, 3.9, -56.3], [24.5, 16.1, -56.3], [24.5, 3.9, 56.3], [5.5, 16.1, 56.3]].map(([x, y, a]) => `<g transform="translate(${x} ${y}) rotate(${a})">${[-1.5, 0, 1.5].map(d => bar(-2.3, d - 0.45, 4.6, 0.9, "#111")).join("")}</g>`).join(""),
  china: bar(0, 0, 30, 20, "#de2910") + star(5.2, 5.2, 3.1, "#ffde00") + [[10.4, 2], [12.4, 4], [12.4, 7], [10.4, 9]].map(([x, y]) => star(x, y, 1.1, "#ffde00")).join(""),
  canada: bar(0, 0, 30, 20, "#fff") + bar(0, 0, 7.5, 20, "#d52b1e") + bar(22.5, 0, 7.5, 20, "#d52b1e") + '<path fill="#d52b1e" transform="translate(15 10) scale(0.0035)" d="m-90 2030 45-863a95 95 0 0 0-111-98l-859 151 116-320a65 65 0 0 0-20-73l-941-762 212-99a65 65 0 0 0 34-79l-186-572 542 115a65 65 0 0 0 73-38l105-247 423 454a65 65 0 0 0 111-57l-204-1052 327 189a65 65 0 0 0 91-27l332-652 332 652a65 65 0 0 0 91 27l327-189-204 1052a65 65 0 0 0 111 57l423-454 105 247a65 65 0 0 0 73 38l542-115-186 572a65 65 0 0 0 34 79l212 99-941 762a65 65 0 0 0-20 73l116 320-859-151a95 95 0 0 0-111 98l45 863z"/>',
};
})();
