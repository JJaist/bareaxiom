// UTC day numbers avoid daylight-saving shifts; today is the local date.
const MILLISECONDS_PER_DAY = 86400000;
const HORIZON_YEARS = 80;
const POINTS_PER_MM = 72 / 25.4;

// Geometry is rounded to 0.001 mm; the page-size transform retains full precision.
const roundMillimeters = (value) => Number(value.toFixed(3));

function getDayNumber(year, month, day) {
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return date.getTime() / MILLISECONDS_PER_DAY;
}

function getAnniversaryDay(birth, age) {
    const year = birth.year + age;
    const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return getDayNumber(
        year,
        birth.month,
        birth.month === 2 && birth.day === 29 && !isLeapYear ? 28 : birth.day
    );
}

function calculateCalendar(timestamp, today) {
    const date = new Date(timestamp);
    const birth = {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate(),
        dayNumber: timestamp / MILLISECONDS_PER_DAY,
    };
    const elapsed = today - birth.dayNumber;
    if (elapsed < 0) {
        throw new Error('Date of birth cannot be in the future.');
    }
    const days = getAnniversaryDay(birth, HORIZON_YEARS) - birth.dayNumber;
    const weeks = Array.from({ length: HORIZON_YEARS + 1 }, (_, age) =>
        Math.ceil((getAnniversaryDay(birth, age) - birth.dayNumber) / 7)
    );
    const total = weeks[HORIZON_YEARS];
    const lived = Math.floor(elapsed / 7);
    // The last partial week is complete once the selected horizon has passed.
    const complete = elapsed >= days ? total : lived;
    return { total, lived, complete, weeks, percent: Math.min(100, (elapsed / days) * 100) };
}

// PDF geometry in millimetres; future seals can be added here.
function createLayout(model, paper) {
    const [width, height] = paper === 'A5' ? [148, 210] : [210, 297];
    // Text entries: [x, y, font size, content]. All dimensions are millimetres.
    const texts = [];
    // Separate paths for unfilled and filled squares keep the PDF compact.
    const squares = [[], []];
    const text = (x, y, size, value) => texts.push([x, roundMillimeters(y), size, value]);
    text(10, 17, 4.6, 'LIFE IN WEEKS');
    text(10, 23, 2.7, 'Make time visible.');
    text(
        10,
        29,
        2.1,
        `${HORIZON_YEARS}-year horizon / ${model.total} weeks / one square = one week`
    );

    // Reserve room for headings and statistics, with a gap between decades.
    const rowSpacing = (height - 74) / (HORIZON_YEARS + 7 * 0.8);
    const columnSpacing = (width - 27) / 53;
    const size = roundMillimeters(Math.min(columnSpacing, rowSpacing) * 0.73);
    const gridLeft = 17 + (columnSpacing - size) / 2;
    const columnPositions = Array.from({ length: 53 }, (_, column) =>
        roundMillimeters(gridLeft + column * columnSpacing)
    );
    for (let age = 0; age < HORIZON_YEARS; age++) {
        const y = roundMillimeters(36 + (age + Math.floor(age / 10) * 0.8) * rowSpacing);
        if (paper !== 'A5' || age % 5 === 0) {
            text(10, y + size, 2, String(age));
        }
        for (let week = model.weeks[age]; week < model.weeks[age + 1]; week++) {
            squares[Number(week < model.complete)].push([
                columnPositions[week - model.weeks[age]],
                y,
            ]);
        }
    }
    const statistics = [
        `Weeks lived: ${model.lived}`,
        `Weeks remaining within selected horizon: ${model.total - model.complete}`,
        `Time elapsed: ${model.percent.toFixed(1)}%`,
    ];
    statistics.forEach((value, index) => text(10, height - 27 + index * 4, 2.25, value));
    text(10, height - 7, 2.4, 'bareaxiom');
    text(width - 50, height - 7, 1.9, 'A perspective, not a prediction.');
    return { width, height, texts, squares, size };
}

// A single transform maps millimetres and top-down coordinates into PDF.
// Text reverses the vertical reflection. All PDF strings are ASCII, so lengths
// are byte offsets. Courier is standard and needs no embedded font.
function createPdf({ width, height, texts, squares, size }) {
    let stream = `${POINTS_PER_MM} 0 0 -${POINTS_PER_MM} 0 ${height * POINTS_PER_MM} cm 0.0667 g 0.0667 G 0.08 w\n`;
    squares.forEach((points, filled) => {
        if (points.length) {
            stream +=
                points.map(([x, y]) => `${x} ${y} ${size} ${size} re`).join('\n') +
                (filled ? '\nB\n' : '\nS\n');
        }
    });
    stream += `0.15 w 10 ${height - 32} m ${width - 10} ${height - 32} l S\n`;
    for (const [x, y, size, value] of texts) {
        const escapedText = value.replace(/([\\()])/g, '\\$1');
        stream += `BT /F1 ${size} Tf 1 0 0 -1 ${x} ${y} Tm (${escapedText}) Tj ET\n`;
    }
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width * POINTS_PER_MM} ${height * POINTS_PER_MM}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>',
        `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    ];
    let output = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach((object, i) => {
        offsets.push(output.length);
        output += `${i + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xrefOffset = output.length;
    output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    output += offsets
        .slice(1)
        .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
        .join('');
    output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return new Blob([output], { type: 'application/pdf' });
}

const getElement = (id) => document.getElementById(id);
const settingsForm = getElement('settings');
const birthInput = getElement('birth');
const paperSelect = getElement('paper');
const statusMessage = getElement('status');
getElement('download').disabled = false;

settingsForm.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
        const timestamp = birthInput.valueAsNumber;
        if (!birthInput.validity.valid || !Number.isFinite(timestamp)) {
            throw new Error('Enter a valid date of birth.');
        }
        const now = new Date();
        const today = getDayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
        const model = calculateCalendar(timestamp, today);
        const url = URL.createObjectURL(createPdf(createLayout(model, paperSelect.value)));
        const link = document.createElement('a');
        link.href = url;
        link.download = `bareaxiom-life-in-weeks-${paperSelect.value.toLowerCase()}.pdf`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        statusMessage.textContent = 'PDF generated. Print at 100% / Actual size.';
    } catch (error) {
        statusMessage.textContent = error.message;
    }
});
