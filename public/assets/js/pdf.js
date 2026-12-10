const FONT_URL = new URL('../fonts/ibm-plex-mono/ibm-plex-mono-regular-2.5.0.ttf', import.meta.url);

let dependencies;

/* 01. Dependencies */

async function loadFont() {
    const response = await fetch(FONT_URL);

    if (!response.ok) {
        throw new Error('Unable to load PDF font.');
    }

    const blob = await response.blob();

    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(reader.error);

        reader.readAsDataURL(blob);
    });
}

function loadDependencies() {
    return (dependencies ??= Promise.all([import('../vendor/jspdf.umd.min.js'), loadFont()])
        .then(([, font]) => {
            if (!globalThis.jspdf?.jsPDF) {
                throw new Error('Unable to load PDF generator.');
            }

            return { jsPDF: globalThis.jspdf.jsPDF, font };
        })
        .catch((error) => {
            dependencies = undefined;
            throw error;
        }));
}

/* 02. Document */

export async function createDocument(format = 'a4') {
    const { jsPDF, font } = await loadDependencies();

    const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: format.toLowerCase(),
        compress: true,
        putOnlyUsedFonts: true,
        floatPrecision: 3,
    });

    pdf.addFileToVFS('IBMPlexMono.ttf', font);
    pdf.addFont('IBMPlexMono.ttf', 'IBMPlexMono', 'normal');
    pdf.setFont('IBMPlexMono', 'normal');

    pdf.setProperties({
        author: 'BareAxiom',
        creator: 'BareAxiom',
    });

    pdf.setLanguage('en-US');

    return pdf;
}
