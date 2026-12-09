
const YEARS = 80;
const WEEKS = 52;
const TOTAL = YEARS * WEEKS;
const WEEK_MS = 604_800_000;

/* 01. Calendar */

function calculateCalendar(timestamp) {
    const now = new Date();
    const today = Date.UTC(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
    );

    const elapsed = today - timestamp;

    if (!Number.isFinite(elapsed) || elapsed < 0) {
        throw new Error('Invalid date of birth.');
    }

    const lived = Math.floor(elapsed / WEEK_MS);
    const complete = Math.min(lived, TOTAL);

    return {
        lived,
        complete,
        remaining: TOTAL - complete,
        percent: complete / TOTAL * 100,
    };
}

/* 02. PDF */

async function createPdf(model, paper) {
    // Load dependencies

    const [, fontResponse] = await Promise.all([
        import('../vendor/jspdf.umd.min.js'),
        fetch(new URL(
            '../fonts/ibm-plex-mono/ibm-plex-mono-regular-2.5.0.ttf',
            import.meta.url
        )),
    ]);

    if (!fontResponse.ok) {
        throw new Error('Unable to load PDF font.');
    }

    const fontBlob = await fontResponse.blob();

    const font = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(reader.error);

        reader.readAsDataURL(fontBlob);
    });

    // Document

    const pdf = new globalThis.jspdf.jsPDF({
        format: paper.toLowerCase(),
        compress: true,
        putOnlyUsedFonts: true,
        floatPrecision: 3,
    });

    pdf.addFileToVFS('IBMPlexMono.ttf', font);
    pdf.addFont('IBMPlexMono.ttf', 'IBMPlexMono', 'normal');

    pdf.setFont('IBMPlexMono', 'normal')
        .setLineWidth(0.08);

    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();

    const text = (x, y, size, value, options) =>
        pdf.setFontSize(size)
            .text(value, x, y, options);

    // Header

    text(10, 17, 13, 'LIFE IN WEEKS');
    text(10, 23, 7.5, 'Make time visible.');
    text(10, 29, 6,
        `${YEARS}-year horizon / ${TOTAL} weeks / one circle = one week`
    );

    // Geometry

    const gap = 0.8;

    const dx = (width - 27) / WEEKS;
    const dy = (height - 74) /
        (YEARS + Math.floor((YEARS - 1) / 10) * gap);

    const radius = Math.min(dx, dy) * 0.365;
    const step = paper === 'A5' ? 5 : 1;

    const columns = Array.from(
        { length: WEEKS },
        (_, week) => 17 + (week + 0.5) * dx
    );

    const rows = Array.from(
        { length: YEARS },
        (_, year) => 36 + radius +
            (year + Math.floor(year / 10) * gap) * dy
    );

    // Age labels

    pdf.setFontSize(5.5);

    for (let year = 0; year < YEARS; year += step) {
        pdf.text(String(year), 10, rows[year] + radius);
    }

    // Weeks

    function drawWeeks(start, end, style) {
        for (let i = start; i < end; i++) {
            pdf.circle(
                columns[i % WEEKS],
                rows[Math.floor(i / WEEKS)],
                radius,
                i === end - 1 ? style : null
            );
        }
    }

    drawWeeks(0, model.complete, 'FD');
    drawWeeks(model.complete, TOTAL, 'S');

    // Statistics

    pdf.setLineWidth(0.15)
        .line(10, height - 32, width - 10, height - 32)
        .setFontSize(6.4)
        .text([
            `Weeks lived: ${model.lived}`,
            `Weeks remaining: ${model.remaining}`,
            `Time elapsed: ${model.percent.toFixed(1)}%`,
        ], 10, height - 27, {
            lineHeightFactor: 1.77,
        });

    // Footer

    text(10, height - 7, 7, 'bareaxiom');

    text(
        width - 10,
        height - 7,
        5.5,
        'A perspective, not a prediction.',
        { align: 'right' }
    );

    // Metadata

    pdf.setProperties({
        title: 'Life in Weeks',
        subject: 'Personal lifetime calendar',
        author: 'BareAxiom',
        creator: 'BareAxiom',
    });

    pdf.setLanguage('en-US');

    return pdf;
}

/* 03. Interface */

const $ = id => document.getElementById(id);

const form = $('settings');
const birth = $('birth');
const paper = $('paper');
const status = $('status');
const download = $('download');

download.disabled = false;

form.addEventListener('submit', async event => {
    event.preventDefault();

    if (download.disabled) return;

    download.disabled = true;

    try {
        const format = paper.value;

        if (format !== 'A4' && format !== 'A5') {
            throw new Error('Unsupported paper format.');
        }

        const model = calculateCalendar(birth.valueAsNumber);

        status.textContent = 'Generating PDF...';

        const pdf = await createPdf(model, format);

        pdf.save(
            `bareaxiom-life-in-weeks-${format.toLowerCase()}.pdf`
        );

        status.textContent =
            'PDF generated. Print at 100% / Actual size.';
    } catch (error) {
        status.textContent = error instanceof Error
            ? error.message
            : 'PDF generation failed.';
    } finally {
        download.disabled = false;
    }
});
