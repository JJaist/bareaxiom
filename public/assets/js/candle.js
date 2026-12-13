import create, { meta } from '../vendor/ascii-magic/pieces/candle-flame.js';
import { withLook } from '../vendor/ascii-magic/lib/glyphs.js';

const canvas = document.querySelector('#candle');
const ctx = canvas.getContext('2d');

const draw = withLook(create(), meta.palette, { look: 'squares' });
const ink = getComputedStyle(canvas).color;

const FONT_SIZE = 3;
const CELL_HEIGHT = 3;
const FONT = `${FONT_SIZE}px monospace`;

ctx.font = FONT;

const CELL_WIDTH = ctx.measureText('M').width;

canvas.width = Math.ceil(meta.cols * CELL_WIDTH);
canvas.height = meta.rows * CELL_HEIGHT;

ctx.font = FONT;
ctx.textBaseline = 'top';

function render(time) {
    const { text, color, palette } = draw(time);

    const rows = text.split('\n');
    const colors = color.split('\n');

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    rows.forEach((row, y) => {
        [...row].forEach((char, x) => {
            ctx.fillStyle = palette[colors[y][x]] ?? ink;

            ctx.fillText(
                char,
                x * CELL_WIDTH,
                y * CELL_HEIGHT
            );
        });
    });
}

render(0);

if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const start = performance.now();

    setInterval(() => {
        if (!document.hidden) {
            render((performance.now() - start) / 5000);
        }
    }, 1000 / meta.fps);
}
