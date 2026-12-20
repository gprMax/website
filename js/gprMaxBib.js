$(document).ready(function() {
    /**
     * A custom, tolerant BibTeX parser designed for the Scopus file format.
     */
    const _parseBibtex = function(bibtexString) {
        const entries = [];
        const lines = bibtexString.replace(/\r\n/g, '\n').split('\n');
        let inEntry = false, currentEntry = null, currentField = null, braceCount = 0, valueBuffer = '';

        for (const line of lines) {
            const trimmedLine = line.trim();
            if (!inEntry) {
                if (trimmedLine.startsWith('@')) {
                    inEntry = true;
                    const firstBrace = trimmedLine.indexOf('{');
                    const firstComma = trimmedLine.indexOf(',');
                    currentEntry = {
                        entryType: trimmedLine.substring(1, firstBrace).trim().toLowerCase(),
                        cite: trimmedLine.substring(firstBrace + 1, firstComma).trim()
                    };
                }
                continue;
            }

            if (trimmedLine === '}' || trimmedLine === '},') {
                if (currentEntry) entries.push(currentEntry);
                inEntry = false;
                currentEntry = null;
                continue;
            }

            if (currentField) {
                valueBuffer += ' ' + trimmedLine;
                for (const char of trimmedLine) {
                    if (char === '{') braceCount++;
                    if (char === '}') braceCount--;
                }
                if (braceCount <= 0) {
                    let finalValue = valueBuffer;
                    if (finalValue.endsWith('},')) finalValue = finalValue.slice(0, -2);
                    else if (finalValue.endsWith('}')) finalValue = finalValue.slice(0, -1);
                    currentEntry[currentField] = finalValue.trim();
                    currentField = null;
                }
            } else if (trimmedLine.includes('=')) {
                const eqIndex = trimmedLine.indexOf('=');
                const key = trimmedLine.substring(0, eqIndex).trim().toLowerCase();
                let value = trimmedLine.substring(eqIndex + 1).trim();
                if (value.startsWith(',')) value = value.substring(1).trim();
                if (value.startsWith('{')) {
                    valueBuffer = value.substring(1);
                    braceCount = (value.match(/{/g) || []).length - (value.match(/}/g) || []).length;
                    if (braceCount > 0) {
                        currentField = key;
                    } else {
                        let finalValue = valueBuffer;
                        if (finalValue.endsWith('},')) finalValue = finalValue.slice(0, -2);
                        else if (finalValue.endsWith('}')) finalValue = finalValue.slice(0, -1);
                        currentEntry[key] = finalValue.trim();
                    }
                }
            }
        }
        if (currentEntry) entries.push(currentEntry);
        return entries;
    };

    const bibtexify = function(bibSrc, tableId) {
        // Fetched by its plain URL so the browser can cache it. A ?t=<now>
        // suffix used to make every visit a fresh 205 KB download; GitHub
        // Pages revalidates after ten minutes, which is fresh enough for a
        // list that changes a few times a year.
        $.get(bibSrc, function(bibtexData) {
            try {
                const entries = _parseBibtex(bibtexData);
                if (!entries || entries.length === 0) throw new Error("Parser returned no entries.");
                
                const stats = {};
                const allTypes = new Set();
                entries.forEach(entry => {
                    const year = entry.year || 'N/A';
                    const type = entry.type ? entry.type.charAt(0).toUpperCase() + entry.type.slice(1).toLowerCase() : 'Misc';
                    allTypes.add(type);
                    if (!stats[year]) stats[year] = {};
                    if (!stats[year][type]) stats[year][type] = 0;
                    stats[year][type]++;
                });
                
                // The gprMax references whose citing papers make up this list,
                // numbered as in the reference list on publications.shtml.
                // The year each one was published is marked on the per-year
                // chart, with a few words on what the paper was; the note
                // under the chart in publications.shtml repeats these, so
                // keep the two in step.
                const citedRefs = [
                    { year: 2005, ref: 8, what: 'Original paper' },
                    { year: 2016, ref: 1, what: 'Open source' },
                    { year: 2018, ref: 2, what: 'GPU' }
                ];

                // A continuous run of years rather than only those present in
                // the data: 2005 has no citing papers (reference [8] itself
                // appeared that year) but still needs a slot for its marker,
                // and a gap year should read as a gap. Anything without a
                // four-digit year keeps its own column at the end.
                const statYears = Object.keys(stats);
                const numericYears = statYears.filter(y => /^\d{4}$/.test(y)).map(Number)
                    .concat(citedRefs.map(r => r.year));
                const sortedYears = [];
                for (let y = Math.min(...numericYears); y <= Math.max(...numericYears); y++) sortedYears.push(String(y));
                statYears.filter(y => !/^\d{4}$/.test(y)).sort().forEach(y => sortedYears.push(y));
                const sortedTypes = Array.from(allTypes).sort();
                
                // Categorical palette derived from the site's brand family
                // (violet on Article and blue on Conference paper, the two
                // dominant series), extended with complementary hues so all
                // eight adjacent stacked pairs stay distinguishable. Both
                // mode palettes are validated: lightness band, chroma floor,
                // adjacent-pair colour-vision-deficiency separation, and
                // contrast against the page surface (#ffffff / #111827).
                // Colours are keyed by type so identity is stable: a type
                // absent from a year's data never repaints the others.
                const isDark = () => (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
                    && document.documentElement.dataset.theme !== 'light')
                    || document.documentElement.dataset.theme === 'dark';
                const typeColorsFor = (dark) => dark ? {
                    'Article': '#9085e9',
                    'Book': '#d95926',
                    'Book chapter': '#199e70',
                    'Conference paper': '#3987e5',
                    'Data paper': '#d55181',
                    'Letter': '#008300',
                    'Note': '#c98500',
                    'Review': '#d64545',
                    'Misc': '#8b93a5' // "Other" — neutral, outside the series palette
                } : {
                    'Article': '#4a3aa7',
                    'Book': '#eb6834',
                    'Book chapter': '#1baf7a',
                    'Conference paper': '#2a78d6',
                    'Data paper': '#e87ba4',
                    'Letter': '#008300',
                    'Note': '#eda100',
                    'Review': '#e34948',
                    'Misc': '#6B7A8F'
                };
                let typeColors = typeColorsFor(isDark());

                // Read the page so chart chrome follows the theme.
                const bodyStyle = getComputedStyle(document.body);
                const surface = bodyStyle.backgroundColor;

                const datasets = sortedTypes.map(type => {
                    const color = typeColors[type] || typeColors['Misc'];
                    return {
                        label: type,
                        data: sortedYears.map(year => (stats[year] || {})[type] || 0),
                        backgroundColor: color,
                        // Surface-coloured border = a visible gap between
                        // stacked segments (1px, not 2, so one-publication
                        // slivers survive).
                        borderColor: surface,
                        borderWidth: 1
                    };
                });

                // Every chart on the page, so the theme switch can repaint
                // them in place (see the listener at the end of this block).
                const charts = [];
                
                // Chart.js draws to canvas with its own font defaults, not the
                // page's CSS — read the site stack off <body> so the chart
                // always matches the site typography. The face must be loaded
                // before the chart renders, or canvas silently falls back, so
                // creation waits on document.fonts (the catch covers browsers
                // without the Font Loading API — worst case: fallback font).
                Chart.defaults.font.family = bodyStyle.fontFamily;
                // Labels, title and grid follow the theme tokens rather than
                // Chart.js's fixed greys (which are dim on the dark surface).
                const applyChartDefaults = () => {
                    const style = getComputedStyle(document.body);
                    Chart.defaults.color = style.getPropertyValue('--text-secondary').trim() || Chart.defaults.color;
                    Chart.defaults.borderColor = style.getPropertyValue('--border').trim() || Chart.defaults.borderColor;
                };
                applyChartDefaults();
                Promise.all([
                    document.fonts.load('400 12px "IBM Plex Sans"'),
                    document.fonts.load('700 12px "IBM Plex Sans"')
                ]).catch(function () { }).then(function () {
                    // Marks the year each cited reference was published: a dashed
                    // rule up the middle of that year's slot, labelled in the
                    // band the title's bottom padding leaves free with the
                    // reference number and, beneath it, what the paper was.
                    // Dashed and in text ink so it reads as an annotation, not
                    // as another gridline. Drawn before the bars, so it shows
                    // above them and never crosses the data.
                    const markerFont = weight => `${weight} ${Chart.defaults.font.size}px ${Chart.defaults.font.family}`;
                    const markerLine = Math.round(Chart.defaults.font.size * 1.25);

                    // The descriptions only go on when none would touch its
                    // neighbour or run off the canvas: [1] and [2] sit two
                    // slots apart, which on a phone is narrower than the
                    // words. Otherwise the numbers stand alone and the note
                    // under the chart carries the rest. Worked out from the
                    // canvas width, not the laid-out axis, because the title
                    // padding that makes room for the second line has to be
                    // known before layout; 60 is the y-axis and its title.
                    const descriptionsFit = chart => {
                        const slot = (chart.width - 60) / chart.data.labels.length;
                        chart.ctx.save();
                        chart.ctx.font = markerFont(400);
                        const spans = citedRefs.map(r => {
                            const centre = 60 + (chart.data.labels.indexOf(String(r.year)) + 0.5) * slot;
                            const half = chart.ctx.measureText(r.what).width / 2;
                            return [centre - half, centre + half];
                        }).sort((a, b) => a[0] - b[0]);
                        chart.ctx.restore();
                        return spans[0][0] >= 0 && spans[spans.length - 1][1] <= chart.width
                            && spans.every((span, i) => i === 0 || span[0] - spans[i - 1][1] >= 10);
                    };

                    const citedRefMarkers = {
                        id: 'citedRefMarkers',
                        beforeDatasetsDraw(chart) {
                            const { ctx, chartArea, scales: { x } } = chart;
                            // Inks are read on every draw, not once at
                            // creation: the theme switch repaints this chart
                            // in place and the markers have to follow it.
                            const style = getComputedStyle(document.body);
                            ctx.save();
                            ctx.lineWidth = 1;
                            ctx.setLineDash([4, 3]);
                            const secondary = style.getPropertyValue('--text-secondary').trim() || '#5b5670';
                            const primary = style.getPropertyValue('--text').trim() || '#1c1b2e';
                            const described = descriptionsFit(chart);
                            const base = chartArea.top - 8;
                            ctx.strokeStyle = secondary;
                            ctx.textAlign = 'center';
                            ctx.textBaseline = 'bottom';
                            citedRefs.forEach(r => {
                                const i = chart.data.labels.indexOf(String(r.year));
                                if (i < 0) { return; }
                                const px = Math.round(x.getPixelForValue(i)) + 0.5;
                                ctx.beginPath();
                                ctx.moveTo(px, chartArea.top);
                                ctx.lineTo(px, chartArea.bottom);
                                ctx.stroke();
                                ctx.font = markerFont(600);
                                ctx.fillStyle = primary;
                                ctx.fillText(`[${r.ref}]`, px, described ? base - markerLine : base);
                                if (described) {
                                    ctx.font = markerFont(400);
                                    ctx.fillStyle = secondary;
                                    ctx.fillText(r.what, px, base);
                                }
                            });
                            ctx.restore();
                        }
                    };

                    charts.push(new Chart(document.getElementById('pubChart'), {
                        type: 'bar',
                        data: { labels: sortedYears, datasets: datasets },
                        plugins: [citedRefMarkers],
                        options: {
                            responsive: true,
                            // The chart fills .chart-main, whose height is
                            // set in main.css. At its natural 2:1 the canvas
                            // was 183px tall on a phone and the title,
                            // markers and legend left the bars no room.
                            maintainAspectRatio: false,
                            plugins: {
                                // The extra bottom padding is the band the
                                // marker labels sit in: one line of text, or
                                // two where the descriptions are shown.
                                title: {
                                    display: true,
                                    text: 'Publications per year by type',
                                    padding: ctx => ({ top: 10, bottom: 29 + (descriptionsFit(ctx.chart) ? markerLine : 0) })
                                },
                                legend: { position: 'bottom' },
                                tooltip: {
                                    callbacks: {
                                        footer: items => {
                                            const r = citedRefs.find(c => String(c.year) === items[0].label);
                                            return r ? `[${r.ref}] ${r.what}, published ${r.year}` : '';
                                        }
                                    }
                                }
                            },
                            scales: {
                                x: { stacked: true },
                                y: { stacked: true, beginAtZero: true, title: { display: true, text: 'Number of publications' } }
                            }
                        }
                    }));

                    // ---- Subject and journal breakdowns ----
                    // Subjects are approximate: keyword rules over title +
                    // journal, first match wins, ordered specific -> generic.
                    const subjectRules = [
                        ['Planetary', /mars|martian|lunar|moon|planetary|asteroid|comet|rover|regolith/i],
                        ['Cryosphere', /glaci|\bice\b|\bsnow\b|firn|permafrost|antarct|arctic|cryosph/i],
                        ['Bio-EM & medical', /breast|brain|stroke|tumou?r|medical|biomedical|tissue|in vivo|\bbone\b|cardio/i],
                        ['Landmines & UXO', /landmine|\bmine\b|demining|unexploded|uxo|\bied\b/i],
                        ['Archaeology & forensics', /archaeo|heritage|tomb|\bgrave\b|cemetery|forensic|masonry/i],
                        ['Vegetation & agriculture', /\broot\b|roots|tree|trunk|forest|crop|agricult|vegetat|orchard/i],
                        ['Infrastructure & NDT', /concrete|rebar|bridge|pavement|asphalt|tunnel|railway|ballast|road|corrosion|structural|building|pipe|utilit|culvert|dam\b/i],
                        ['Antennas & hardware', /antenna|dipole|bowtie|horn|transduc|radar system|hardware/i],
                        ['Soils & hydrology', /\bsoil|moisture|hydrol|groundwater|vadose|aquifer|infiltrat|water content/i],
                        ['Methods & machine learning', /neural|deep learning|machine learning|inversion|full.?waveform|migration|clutter|imaging|processing|attribute|simulation/i],
                    ];
                    const classify = (e) => {
                        const hay = ((e.title || '') + ' ' + (e.journal || e.booktitle || ''));
                        for (const [label, rx] of subjectRules) { if (rx.test(hay)) { return label; } }
                        return 'Other GPR applications';
                    };
                    const subjCounts = {};
                    const jrnCounts = {};
                    entries.forEach(e => {
                        subjCounts[classify(e)] = (subjCounts[classify(e)] || 0) + 1;
                        let j = (e.journal || e.booktitle || '').replace(/\s+/g, ' ').trim();
                        j = j.replace(/^Proceedings of SPIE.*/, 'Proceedings of SPIE');
                        if (j) { jrnCounts[j] = (jrnCounts[j] || 0) + 1; }
                    });
                    const barColor = bodyStyle.getPropertyValue('--link').trim() || '#1656b8';
                    const wrapLabel = (text, width, maxLines) => {
                        const words = text.split(' ');
                        const lines = [];
                        let line = '';
                        words.forEach(w => {
                            if (!line.length) { line = w; }
                            else if ((line + ' ' + w).length <= width) { line += ' ' + w; }
                            else { lines.push(line); line = w; }
                        });
                        if (line.length) { lines.push(line); }
                        if (lines.length > maxLines) {
                            const kept = lines.slice(0, maxLines);
                            kept[maxLines - 1] = kept[maxLines - 1].slice(0, width - 1) + '\u2026';
                            return kept;
                        }
                        return lines;
                    };
                    const hBar = (id, title, pairs) => {
                        const el = document.getElementById(id);
                        if (!el) { return; }
                        charts.push(new Chart(el, {
                            type: 'bar',
                            data: {
                                // Chart.js renders an array label as stacked lines, so long
                                // journal names wrap rather than being cut off.
                                labels: pairs.map(p => wrapLabel(p[0], 24, 3)),
                                datasets: [{ data: pairs.map(p => p[1]), backgroundColor: barColor, borderRadius: 3 }]
                            },
                            options: {
                                indexAxis: 'y', responsive: true, maintainAspectRatio: false,
                                plugins: { title: { display: true, text: title }, legend: { display: false } },
                                scales: {
                                    x: { beginAtZero: true },
                                    // wrapped labels are taller, so Chart.js starts skipping
                                    // every other one unless told otherwise
                                    y: { ticks: { autoSkip: false } }
                                }
                            }
                        }));
                        const rows = pairs.reduce((n, p) => n + Math.max(1, wrapLabel(p[0], 24, 3).length), 0);
                        el.parentElement.style.height = (rows * 20 + 90) + 'px';
                    };
                    const OTHER = 'Other GPR applications';
                    const subjPairs = Object.entries(subjCounts)
                        .sort((a, b) => (a[0] === OTHER) - (b[0] === OTHER) || b[1] - a[1]);
                    hBar('subjectChart', 'Publications by subject', subjPairs);
                    hBar('journalChart', 'Most frequent journals',
                        Object.entries(jrnCounts).sort((a, b) => b[1] - a[1]).slice(0, 10));

                    // The palette and chrome were chosen at load; repaint
                    // when js/theme.js announces a switch.
                    document.addEventListener('gprmax:themechange', () => {
                        const style = getComputedStyle(document.body);
                        typeColors = typeColorsFor(isDark());
                        applyChartDefaults();
                        const link = style.getPropertyValue('--link').trim() || '#1656b8';
                        charts.forEach(chart => {
                            chart.data.datasets.forEach(ds => {
                                if (ds.label) {   // stacked series, keyed by type
                                    ds.backgroundColor = typeColors[ds.label] || typeColors['Misc'];
                                    ds.borderColor = style.backgroundColor;
                                } else {          // single-series bars
                                    ds.backgroundColor = link;
                                }
                            });
                            chart.update();
                        });
                    });
                });
                
                const dataSet = entries.map(entry => {
                    const authors = entry.author ? entry.author.replace(/ and /gi, '; ') : '';
                    let pubHtml = `<div class="publication-details"><span class="authors">${authors}</span> (${entry.year || ''}). `;
                    pubHtml += `<span class="title">${entry.title || ''}</span>. `;
                    pubHtml += `<span class="journal">${entry.journal || entry.booktitle || ''}</span>`;
                    if (entry.volume) pubHtml += `, <em>${entry.volume}</em>`;
                    if (entry.number) pubHtml += `(${entry.number})`;
                    if (entry.pages) pubHtml += `, pp. ${entry.pages.replace(/--/g, '–')}`;
                    pubHtml += '. ';
                    if (entry.doi) pubHtml += `<a href="https://doi.org/${entry.doi}" target="_blank">${entry.doi}</a>`;
                    pubHtml += '</div>';
                    const entryType = entry.type ? entry.type.charAt(0).toUpperCase() + entry.type.slice(1).toLowerCase() : 'Misc';
                    return [entry.year || 'N/A', entryType, pubHtml];
                });

                new DataTable('#' + tableId, {
                    data: dataSet,
                    columns: [{ title: 'Year' }, { title: 'Type' }, { title: 'Publication Details', orderable: false }],
                    order: [[0, 'desc']],
                    pageLength: 25
                });

            } catch (error) {
                console.error("An error occurred while processing the BibTeX data:", error);
                $('#' + tableId).html('<tr><td>An error occurred processing the BibTeX file.</td></tr>');
            }
        }).fail(function() {
            $('#' + tableId).html(`<tr><td><strong>Error:</strong> Could not load the BibTeX file.</td></tr>`);
        });
    };

    // Initialize the function on the 'pubTable' element, loading from 'scopus.bib'
    bibtexify("scopus.bib", "pubTable");
});