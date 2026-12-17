// Countdown & dashboard stats are driven by server time, never a lone client timer.
function formatRupiah(value) {
    const rounded = Math.round(Number(value) || 0);
    return 'Rp ' + rounded.toLocaleString('id-ID');
}

function formatDuration(totalSeconds) {
    totalSeconds = Math.max(0, Math.floor(totalSeconds));
    const h = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
    const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
    const s = String(totalSeconds % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
}

function startCountdown(el) {
    const endIso = el.dataset.remainingEnd;
    if (!endIso) return;

    if (el._countdownTimer) {
        clearInterval(el._countdownTimer);
    }

    const endMs = new Date(endIso).getTime();

    const update = () => {
        const remainingSeconds = (endMs - Date.now()) / 1000;
        el.textContent = formatDuration(remainingSeconds);
        el.classList.toggle('text-rose-400', remainingSeconds <= 0);
    };

    update();
    el._countdownTimer = setInterval(update, 1000);
}

function initCountdowns(root = document) {
    root.querySelectorAll('[data-remaining-end]').forEach(startCountdown);
}

function statusBadgeHtml(status) {
    const styles = {
        AVAILABLE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        BOOKED: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        PLAYING: 'bg-brand-500/15 text-brand-400 border-brand-500/30',
        MAINTENANCE: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
        OFFLINE: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
        PENDING: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        CONFIRMED: 'bg-brand-500/15 text-brand-400 border-brand-500/30',
        CANCELLED: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
        COMPLETED: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        ACTIVE: 'bg-brand-500/15 text-brand-400 border-brand-500/30',
    };
    const cls = styles[status] || styles.OFFLINE;
    return `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}">${status}</span>`;
}

function updateStatCards(root, stats) {
    Object.entries(stats || {}).forEach(([key, value]) => {
        const cardRoot = root.querySelector(`[data-stat="${key}"]`);
        const valueEl = cardRoot?.querySelector('[data-stat-value]');
        if (!valueEl) return;
        valueEl.textContent = cardRoot.dataset.format === 'currency' ? formatRupiah(value) : value;
    });
}

function renderActiveRentals(tbody, rentals) {
    tbody.querySelectorAll('[data-remaining-end]').forEach((el) => {
        if (el._countdownTimer) clearInterval(el._countdownTimer);
    });

    if (!rentals.length) {
        tbody.innerHTML = '<tr data-empty-row><td colspan="6" class="px-5 py-6 text-center text-slate-500">Belum ada rental aktif.</td></tr>';
        return;
    }

    tbody.innerHTML = rentals.map((rental) => `
        <tr>
            <td class="px-5 py-3 text-slate-200">${rental.unit_name}</td>
            <td class="px-5 py-3 text-slate-200">${rental.customer_name}</td>
            <td class="px-5 py-3 text-slate-400">${rental.start_time}</td>
            <td class="px-5 py-3 text-slate-400">${rental.end_time}</td>
            <td class="px-5 py-3 font-mono text-slate-200" data-remaining-end="${rental.end_time_iso}">-</td>
            <td class="px-5 py-3">${statusBadgeHtml(rental.status)}</td>
        </tr>
    `).join('');

    initCountdowns(tbody);
}

function renderUnitCard(unit) {
    let timeBlock = '<p class="text-sm text-slate-400 mb-1">Sisa waktu: <span class="text-slate-200 font-mono">-</span></p>';

    if (unit.status === 'PLAYING' && unit.remaining_end_iso) {
        timeBlock = `<p class="text-sm text-slate-400 mb-1">Sisa waktu: <span class="text-slate-200 font-mono" data-remaining-end="${unit.remaining_end_iso}">-</span></p>`;
    } else if (unit.status === 'BOOKED' && unit.booking_start) {
        const hours = Math.round((unit.booking_duration_minutes / 60) * 10) / 10;
        timeBlock = `
            <p class="text-sm text-slate-400">Mulai: <span class="text-slate-200">${unit.booking_start}</span></p>
            <p class="text-sm text-slate-400">Durasi: <span class="text-slate-200">${hours} Jam</span></p>
        `;
    }

    const gamesBlock = unit.games && unit.games.length
        ? `<p class="text-xs text-slate-500 mt-3">Game: ${unit.games.join(', ')}</p>`
        : '';

    // Unit yang sedang dipakai tetap bisa dibooking untuk jam lain; hanya MAINTENANCE/OFFLINE yang ditutup.
    const bookingButton = ['MAINTENANCE', 'OFFLINE'].includes(unit.status)
        ? '<span class="mt-4 block w-full text-center rounded-lg bg-slate-800 text-slate-500 text-sm font-medium py-2 cursor-not-allowed">Sedang Tidak Tersedia</span>'
        : `<a href="/booking?unit_id=${unit.id}" class="mt-4 inline-block w-full text-center rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-sm font-medium py-2 transition">${unit.status === 'AVAILABLE' ? 'Booking' : 'Booking untuk Jam Lain'}</a>`;

    return `
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-5" data-unit-id="${unit.id}">
            <div class="flex items-start justify-between mb-3">
                <div>
                    <h3 class="font-semibold text-white">${unit.name}</h3>
                    <p class="text-xs text-slate-500">${unit.unit_code}</p>
                </div>
                ${statusBadgeHtml(unit.status)}
            </div>
            ${timeBlock}
            ${gamesBlock}
            ${bookingButton}
        </div>
    `;
}

function renderUnits(grid, units) {
    grid.querySelectorAll('[data-remaining-end]').forEach((el) => {
        if (el._countdownTimer) clearInterval(el._countdownTimer);
    });

    if (!units.length) {
        grid.innerHTML = '<p class="text-slate-500 text-sm col-span-full" data-empty-row>Belum ada unit yang tersedia.</p>';
        return;
    }

    grid.innerHTML = units.map(renderUnitCard).join('');
    initCountdowns(grid);
}

function initCarousels(root = document) {
    root.querySelectorAll('[data-carousel]').forEach((carousel) => {
        const slides = Array.from(carousel.querySelectorAll('[data-carousel-slide]'));
        if (slides.length <= 1 || carousel._carouselInitialized) return;
        carousel._carouselInitialized = true;

        const dots = Array.from(carousel.querySelectorAll('[data-carousel-dot]'));
        let index = 0;
        let timer;

        const show = (i) => {
            index = (i + slides.length) % slides.length;
            slides.forEach((slide, si) => slide.classList.toggle('hidden', si !== index));
            dots.forEach((dot, di) => {
                dot.classList.toggle('bg-white', di === index);
                dot.classList.toggle('bg-white/40', di !== index);
            });
        };

        const next = () => show(index + 1);
        const prev = () => show(index - 1);
        const restart = () => {
            clearInterval(timer);
            timer = setInterval(next, 5000);
        };

        carousel.querySelector('[data-carousel-next]')?.addEventListener('click', () => { next(); restart(); });
        carousel.querySelector('[data-carousel-prev]')?.addEventListener('click', () => { prev(); restart(); });
        dots.forEach((dot, i) => dot.addEventListener('click', () => { show(i); restart(); }));

        timer = setInterval(next, 5000);
    });
}

async function refreshDashboard(root) {
    const endpoint = root.dataset.endpoint;
    if (!endpoint) return;

    try {
        const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const payload = await res.json();

        if (payload.stats) {
            updateStatCards(root, payload.stats);
        }

        const tbody = root.querySelector('[data-active-rentals-body]');
        if (tbody && payload.active_rentals) {
            renderActiveRentals(tbody, payload.active_rentals);
        }

        const unitsGrid = root.querySelector('[data-units-grid]');
        if (unitsGrid && payload.units) {
            renderUnits(unitsGrid, payload.units);
        }
    } catch (error) {
        // Network hiccup: keep last known state and let the next poll retry.
    }
}

async function refreshRentalsFragment(container) {
    const endpoint = container.dataset.fragmentEndpoint;
    if (!endpoint) return;

    // Jangan timpa kartu saat admin sedang memilih durasi tambah waktu.
    if (container.querySelector('details[data-extend-rental][open]')) return;

    try {
        const res = await fetch(endpoint);
        if (!res.ok) return;
        const html = await res.text();

        container.querySelectorAll('[data-remaining-end]').forEach((el) => {
            if (el._countdownTimer) clearInterval(el._countdownTimer);
        });

        container.innerHTML = html;
        initCountdowns(container);
    } catch (error) {
        // Network hiccup: keep last known state and let the next poll retry.
    }
}

// Dropdown multi-pilih yang membungkus <select multiple data-multiselect>; select asli tetap menjadi sumber data form.
function initMultiSelects(root = document) {
    root.querySelectorAll('select[multiple][data-multiselect]').forEach((select) => {
        if (select._multiselectInitialized) return;
        select._multiselectInitialized = true;

        const options = Array.from(select.options);
        const make = (tag, className, text) => {
            const el = document.createElement(tag);
            if (className) el.className = className;
            if (text !== undefined) el.textContent = text;
            return el;
        };

        const wrapper = make('div', 'relative');
        const control = make('div', 'w-full min-h-[42px] flex items-center gap-2 rounded-lg bg-slate-800 border border-slate-700 pl-2 pr-3 py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-500');
        control.tabIndex = 0;
        control.setAttribute('role', 'combobox');
        control.setAttribute('aria-haspopup', 'listbox');
        control.setAttribute('aria-expanded', 'false');

        const tags = make('div', 'flex-1 flex flex-wrap gap-1.5');
        const chevron = make('span', 'text-slate-400 text-xs transition-transform', '▼');
        control.append(tags, chevron);

        // Panel ikut alur dokumen (bukan absolute) agar card form ikut memanjang dan panel tidak keluar dari form.
        const panel = make('div', 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 [color-scheme:dark] hidden');
        const search = make('input', 'w-full bg-transparent border-b border-slate-700 text-slate-100 text-sm px-3 py-2 focus:outline-none');
        search.type = 'text';
        search.placeholder = select.dataset.searchPlaceholder || 'Cari...';

        const list = make('ul', 'max-h-60 overflow-y-auto py-1');
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-multiselectable', 'true');

        const footer = make('div', 'flex items-center justify-between border-t border-slate-700 px-3 py-2 text-xs');
        const counter = make('span', 'text-slate-500');
        const clearButton = make('button', 'text-rose-400 hover:text-rose-300', 'Hapus semua');
        clearButton.type = 'button';
        footer.append(counter, clearButton);

        panel.append(search, list, footer);
        wrapper.append(control, panel);
        select.classList.add('hidden');
        select.after(wrapper);

        const isOpen = () => !panel.classList.contains('hidden');
        const toggleOption = (option, selected = !option.selected) => {
            option.selected = selected;
            render();
            select.dispatchEvent(new Event('change', { bubbles: true }));
        };

        const renderTags = () => {
            const selected = options.filter((option) => option.selected);
            tags.replaceChildren();

            if (!selected.length) {
                tags.append(make('span', 'px-1 py-0.5 text-slate-500', select.dataset.placeholder || 'Pilih...'));
            }

            selected.forEach((option) => {
                const name = option.textContent.trim();
                const tag = make('span', 'inline-flex items-center gap-1 rounded-full bg-brand-500/20 border border-brand-500/40 text-brand-200 text-xs font-medium pl-2.5 pr-1 py-0.5', name);
                const remove = make('button', 'rounded-full w-4 h-4 leading-none text-brand-300 hover:bg-brand-500/40 hover:text-white', '×');
                remove.type = 'button';
                remove.setAttribute('aria-label', `Hapus ${name}`);
                remove.addEventListener('click', (event) => {
                    event.stopPropagation();
                    toggleOption(option, false);
                });
                tag.append(remove);
                tags.append(tag);
            });

            counter.textContent = `${selected.length} dipilih`;
            clearButton.classList.toggle('invisible', !selected.length);
        };

        const matchingOptions = () => {
            const term = search.value.trim().toLowerCase();
            return options.filter((option) => option.textContent.toLowerCase().includes(term));
        };

        const renderList = () => {
            const matches = matchingOptions();
            list.replaceChildren();

            if (!matches.length) {
                list.append(make('li', 'px-3 py-2 text-sm text-slate-500', 'Tidak ditemukan'));
                return;
            }

            matches.forEach((option) => {
                const item = make('li', `flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-slate-800 ${option.selected ? 'text-brand-200' : 'text-slate-300'}`);
                item.setAttribute('role', 'option');
                item.setAttribute('aria-selected', String(option.selected));
                const box = make('span', `flex items-center justify-center w-4 h-4 rounded border text-[10px] ${option.selected ? 'bg-brand-500 border-brand-500 text-white' : 'border-slate-600'}`, option.selected ? '✓' : '');
                item.append(box, make('span', '', option.textContent.trim()));
                item.addEventListener('mousedown', (event) => event.preventDefault());
                item.addEventListener('click', (event) => {
                    event.stopPropagation();
                    toggleOption(option);
                });
                list.append(item);
            });
        };

        const render = () => {
            renderTags();
            renderList();
        };

        const open = () => {
            panel.classList.remove('hidden');
            control.setAttribute('aria-expanded', 'true');
            chevron.classList.add('rotate-180');
            search.focus();
        };

        const close = () => {
            panel.classList.add('hidden');
            control.setAttribute('aria-expanded', 'false');
            chevron.classList.remove('rotate-180');
            search.value = '';
            renderList();
        };

        control.addEventListener('click', () => (isOpen() ? close() : open()));
        control.addEventListener('keydown', (event) => {
            if (['Enter', ' ', 'ArrowDown'].includes(event.key)) {
                event.preventDefault();
                open();
            }
        });
        search.addEventListener('input', renderList);
        search.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                close();
                control.focus();
            } else if (event.key === 'Enter') {
                event.preventDefault();
                const [first] = matchingOptions();
                if (first) toggleOption(first);
            }
        });
        clearButton.addEventListener('click', (event) => {
            event.stopPropagation();
            options.forEach((option) => { option.selected = false; });
            render();
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        document.addEventListener('click', (event) => {
            if (isOpen() && !wrapper.contains(event.target)) close();
        });        if (select.id) {
            document.querySelectorAll(`label[for="${select.id}"]`).forEach((label) => {
                label.addEventListener('click', (event) => {
                    event.preventDefault();
                    control.focus();
                });
            });
        }

        render();
    });
}

// Sidebar admin sebagai drawer di layar kecil; di lg ke atas sidebar selalu tampil sehingga tidak perlu toggle.
function initAdminSidebar() {
    const sidebar = document.querySelector('[data-sidebar]');
    const overlay = document.querySelector('[data-sidebar-overlay]');
    if (!sidebar || !overlay) return;

    const open = () => {
        sidebar.classList.remove('-translate-x-full');
        overlay.classList.remove('hidden');
        document.body.classList.add('overflow-hidden', 'lg:overflow-auto');
    };

    const close = () => {
        sidebar.classList.add('-translate-x-full');
        overlay.classList.add('hidden');
        document.body.classList.remove('overflow-hidden', 'lg:overflow-auto');
    };

    document.querySelector('[data-sidebar-toggle]')?.addEventListener('click', open);
    document.querySelector('[data-sidebar-close]')?.addEventListener('click', close);
    overlay.addEventListener('click', close);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') close();
    });
}

// Nomor WhatsApp hanya angka; karakter lain (spasi, tanda hubung, +) dibuang saat mengetik atau menempel.
function initPhoneInputs(root = document) {
    root.querySelectorAll('input[data-phone]').forEach((input) => {
        input.addEventListener('input', () => {
            const digitsOnly = input.value.replace(/\D/g, '');
            if (digitsOnly !== input.value) {
                const cursor = input.selectionStart - (input.value.length - digitsOnly.length);
                input.value = digitsOnly;
                input.setSelectionRange(cursor, cursor);
            }
        });
    });
}

// Menu customer di layar kecil: ikon di navbar membuka/menutup daftar halaman.
function initNavbarMenu() {
    const toggle = document.querySelector('[data-navbar-toggle]');
    const panel = document.querySelector('[data-navbar-panel]');
    if (!toggle || !panel) return;

    const setOpen = (open) => {
        panel.classList.toggle('hidden', !open);
        toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', () => setOpen(panel.classList.contains('hidden')));
    document.addEventListener('click', (event) => {
        if (!panel.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') setOpen(false);
    });
}

// Bukti booking digambar sendiri di canvas (tanpa library) lalu diunduh sebagai PNG.
const RECEIPT_STATUS_COLORS = {
    PENDING: '#f5a11a',
    CONFIRMED: '#f5a11a',
    COMPLETED: '#34d399',
    CANCELLED: '#fb7185',
};

function loadImage(src) {
    return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = src;
    });
}

function roundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
}

async function drawBookingReceipt(data) {
    const width = 720;
    // Tinggi mengikuti jumlah baris (dua kolom per baris) agar tidak ada ruang kosong di bawah.
    const height = 330 + Math.ceil(data.rows.length / 2) * 86 + 164;
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;

    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.textBaseline = 'alphabetic';

    const font = (size, weight = '400') => `${weight} ${size}px "Instrument Sans", system-ui, sans-serif`;

    ctx.fillStyle = '#120e0c';
    ctx.fillRect(0, 0, width, height);

    roundedRect(ctx, 28, 28, width - 56, height - 56, 28);
    ctx.fillStyle = '#1a1512';
    ctx.fill();
    ctx.strokeStyle = '#3a312c';
    ctx.lineWidth = 2;
    ctx.stroke();

    const logo = await loadImage(data.logo);
    if (logo) {
        ctx.save();
        roundedRect(ctx, 64, 64, 72, 72, 16);
        ctx.clip();
        ctx.drawImage(logo, 64, 64, 72, 72);
        ctx.restore();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = font(26, '700');
    ctx.fillText(data.place, 152, 96);
    ctx.fillStyle = '#9a8b80';
    ctx.font = font(16);
    ctx.fillText('Bukti Booking', 152, 122);

    ctx.strokeStyle = '#2a2320';
    ctx.beginPath();
    ctx.moveTo(64, 170);
    ctx.lineTo(width - 64, 170);
    ctx.stroke();

    ctx.fillStyle = '#9a8b80';
    ctx.font = font(14);
    ctx.fillText('KODE BOOKING', 64, 212);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(44, '700');
    ctx.fillText(data.code, 64, 262);

    const statusColor = RECEIPT_STATUS_COLORS[data.status] || '#9a8b80';
    ctx.font = font(16, '600');
    const statusWidth = ctx.measureText(data.status).width + 36;
    roundedRect(ctx, width - 64 - statusWidth, 188, statusWidth, 36, 18);
    ctx.fillStyle = `${statusColor}26`;
    ctx.fill();
    ctx.strokeStyle = `${statusColor}66`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = statusColor;
    ctx.fillText(data.status, width - 64 - statusWidth + 18, 212);

    let y = 330;
    data.rows.forEach(([label, value], index) => {
        const column = index % 2;
        const x = column === 0 ? 64 : width / 2 + 8;

        ctx.fillStyle = '#9a8b80';
        ctx.font = font(15);
        ctx.fillText(label, x, y);

        ctx.fillStyle = '#ffffff';
        ctx.font = font(21, '600');
        ctx.fillText(value, x, y + 30);

        if (column === 1) y += 86;
    });

    if (data.rows.length % 2 === 1) y += 86;

    ctx.strokeStyle = '#2a2320';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, y - 6);
    ctx.lineTo(width - 64, y - 6);
    ctx.stroke();

    ctx.fillStyle = '#c3b6ac';
    ctx.font = font(17);
    ctx.fillText('Tunjukkan bukti ini ke operator saat datang.', 64, y + 36);
    ctx.fillText('Datang 15 menit sebelum jam mulai.', 64, y + 64);

    ctx.fillStyle = '#9a8b80';
    ctx.font = font(16);
    ctx.fillText(`Kontak: ${data.contact}`, 64, height - 72);

    return canvas.toDataURL('image/png');
}

function initBookingReceipt() {
    const button = document.querySelector('[data-receipt]');
    if (!button) return;

    button.addEventListener('click', async () => {
        const original = button.textContent;
        button.disabled = true;
        button.textContent = 'Menyiapkan gambar...';

        try {
            if (document.fonts?.ready) await document.fonts.ready;

            const data = JSON.parse(button.dataset.receipt);
            const link = document.createElement('a');
            link.href = await drawBookingReceipt(data);
            link.download = `booking-${data.code}.png`;
            link.click();
        } catch (error) {
            button.textContent = 'Gagal membuat gambar, coba lagi';
            setTimeout(() => { button.textContent = original; }, 2500);
            return;
        } finally {
            button.disabled = false;
        }

        button.textContent = original;
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initBookingReceipt();
    initNavbarMenu();
    initPhoneInputs();
    initCountdowns();
    initCarousels();
    initMultiSelects();
    initAdminSidebar();

    const dashboardRoot = document.querySelector('[data-dashboard-root]');
    if (dashboardRoot) {
        setInterval(() => refreshDashboard(dashboardRoot), 10000);
    }

    const rentalsFragment = document.querySelector('[data-rentals-fragment]');
    if (rentalsFragment) {
        setInterval(() => refreshRentalsFragment(rentalsFragment), 10000);
    }
});
