// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * Progressive enhancement for every Schedule Course Copy page. Every feature here has a
 * plain link or form underneath it, so the pages still work without JavaScript.
 *
 * Written as a plain AMD module (no build step needed); amd/build/app.min.js is a copy.
 *
 * @module     local_schedulecoursecopy/app
 * @copyright  2026 German Bobadilla, MA
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
define(['core/str', 'core/toast', 'core_form/modalform'], function(Str, Toast, ModalFormModule) {
    'use strict';

    var ModalForm = ModalFormModule.default || ModalFormModule;
    var COMPONENT = 'local_schedulecoursecopy';
    var FIELDS = ['templateshortname', 'fullname', 'shortname', 'scheduledate', 'startdate', 'enddate'];
    var DATES = ['scheduledate', 'startdate', 'enddate'];

    var ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
    var SLASHED_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/;

    /**
     * Which order the slashed dates in a list are in. A first part above 12 means day first,
     * a second part above 12 means month first; when nothing settles it, use the fallback.
     *
     * @param {string[]} values
     * @param {string} fallback 'dmy' or 'mdy'.
     * @returns {string} 'dmy' or 'mdy'.
     */
    var detectDateOrder = function(values, fallback) {
        var dmy = false;
        var mdy = false;
        values.forEach(function(value) {
            var m = String(value).trim().match(SLASHED_DATE);
            if (!m) {
                return;
            }
            var a = parseInt(m[1], 10);
            var b = parseInt(m[2], 10);
            dmy = dmy || (a > 12 && b <= 12);
            mdy = mdy || (b > 12 && a <= 12);
        });
        if (dmy !== mdy) {
            return dmy ? 'dmy' : 'mdy';
        }
        return fallback;
    };

    /**
     * Turn YYYY-MM-DD, or a slashed date in the given order, into YYYY-MM-DD. Two digit years
     * are 20xx.
     *
     * @param {string} value
     * @param {string} order 'dmy' or 'mdy'.
     * @returns {string|null} The date, '' for a blank value, or null when it is not a real date.
     */
    var toIso = function(value, order) {
        var text = String(value).trim();
        var y;
        var mo;
        var d;
        var m;
        if (text === '') {
            return '';
        }
        if ((m = text.match(ISO_DATE))) {
            y = parseInt(m[1], 10);
            mo = parseInt(m[2], 10);
            d = parseInt(m[3], 10);
        } else if ((m = text.match(SLASHED_DATE))) {
            y = parseInt(m[3], 10) + (m[3].length === 2 ? 2000 : 0);
            mo = parseInt(order === 'mdy' ? m[1] : m[2], 10);
            d = parseInt(order === 'mdy' ? m[2] : m[1], 10);
        } else {
            return null;
        }
        var date = new Date(Date.UTC(y, mo - 1, d));
        if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
            return null;
        }
        return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    };

    /**
     * Rows in the whole table open the job drawer, except when clicking a control inside them.
     */
    var initClickRows = function() {
        document.addEventListener('click', function(e) {
            var row = e.target.closest('tr[data-href]');
            if (!row || e.target.closest('a, button, input, label, select, textarea')) {
                return;
            }
            window.location.href = row.dataset.href;
        });
    };

    /**
     * Escape closes the drawer; focus starts on its close button.
     */
    var initDrawer = function() {
        var drawer = document.querySelector('[data-scc-drawer]');
        if (!drawer) {
            return;
        }
        document.body.classList.add('scc-drawer-open');
        var close = drawer.querySelector('[data-scc-drawer-close]');
        if (close) {
            close.focus();
        }
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && close) {
                window.location.href = close.href;
            }
        });
    };

    /**
     * Collapse and expand tree nodes, and filter the tree by name.
     */
    var initTree = function() {
        var tree = document.querySelector('.scc-tree');
        if (!tree) {
            return;
        }
        var setOpen = function(li, open) {
            var toggle = li.querySelector(':scope > .scc-tree-row [data-scc-toggle]');
            var group = li.querySelector(':scope > ul');
            var icon = li.querySelector(':scope > .scc-tree-row .scc-tree-icon');
            if (!toggle || !group) {
                return;
            }
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            group.hidden = !open;
            if (icon) {
                icon.classList.toggle('fa-folder-open', open);
                icon.classList.toggle('fa-folder', !open);
            }
        };
        tree.addEventListener('click', function(e) {
            var toggle = e.target.closest('[data-scc-toggle]');
            if (toggle) {
                var li = toggle.closest('li');
                setOpen(li, toggle.getAttribute('aria-expanded') !== 'true');
            }
        });

        var filter = document.querySelector('[data-scc-treefilter]');
        if (!filter) {
            return;
        }
        var nodes = Array.prototype.slice.call(tree.querySelectorAll('li[data-scc-node]'));
        filter.addEventListener('input', function() {
            var q = filter.value.trim().toLowerCase();
            // Deepest first, so a parent knows whether any child matched.
            nodes.slice().reverse().forEach(function(li) {
                var childMatch = Array.prototype.some.call(li.querySelectorAll(':scope > ul > li'), function(c) {
                    return !c.hidden;
                });
                li.hidden = q !== '' && li.dataset.name.indexOf(q) === -1 && !childMatch;
                if (q !== '') {
                    setOpen(li, true);
                }
            });
        });
    };

    /**
     * Add and edit categories in a modal instead of on a separate page.
     */
    var initCategoryModal = function() {
        document.addEventListener('click', function(e) {
            var link = e.target.closest('[data-scc-catmodal]');
            if (!link) {
                return;
            }
            e.preventDefault();
            var editing = link.dataset.sccCatmodal === 'edit';
            var form = new ModalForm({
                formClass: 'local_schedulecoursecopy\\form\\category_modal',
                args: editing ? {id: link.dataset.id} : {parentid: link.dataset.parentid || 0},
                modalConfig: {title: Str.get_string(editing ? 'categoryedit' : 'categoryadd', COMPONENT)},
                returnFocus: link,
            });
            form.addEventListener(form.events.FORM_SUBMITTED, function(event) {
                window.location.href = M.cfg.wwwroot + '/local/schedulecoursecopy/categories.php?id=' + event.detail.id;
            });
            form.show();
        });
    };

    /**
     * The "Schedule copies" panel: open/close, Table | CSV, rows, inherited defaults, paste,
     * CSV import and live validation.
     */
    var initBulk = function() {
        var panel = document.querySelector('[data-scc-bulk]');
        if (!panel) {
            return;
        }
        var form = panel.querySelector('form');
        var tbody = panel.querySelector('[data-scc-rows]');
        var template = panel.querySelector('[data-scc-rowtemplate]');
        var summary = panel.querySelector('[data-scc-summary]');
        var submit = panel.querySelector('[data-scc-submit]');
        var openButton = document.querySelector('[data-scc-bulkopen]');
        var strings = {};

        var keys = ['bulksummaryempty', 'bulksummaryerrors', 'bulksummaryerrors1', 'bulksummaryready', 'bulksummaryready1',
            'schedulecopies', 'schedulecopy1', 'schedulecopiesn',
            'errorfullnamerequired', 'errorshortnamerequired', 'errorshortnameduplicate', 'errortemplaterequired',
            'errorcopydaterequired', 'errorbaddate', 'bulkpasted', 'bulkcsvimported', 'bulkcsverror', 'bulkcsvignored',
            'bulkdateorderdetected'];
        var dateOrder = panel.querySelector('[data-scc-dateorder]');
        var STORE_KEY = 'local_schedulecoursecopy_dateorder';

        var defaultInput = function(field) {
            return panel.querySelector('[data-scc-default="' + field + '"]');
        };
        var rows = function() {
            return Array.prototype.slice.call(tbody.querySelectorAll('tr.scc-bulkrow'));
        };
        var cell = function(row, field) {
            return row.querySelector('[data-scc-field="' + field + '"]');
        };

        // Blank date cells show the default, muted, until the user types their own.
        var applyDefaults = function() {
            var tpl = defaultInput('templateshortname').value.trim();
            rows().forEach(function(row) {
                cell(row, 'templateshortname').placeholder = tpl || '';
                DATES.forEach(function(field) {
                    var input = cell(row, field);
                    // A date that could not be read stays empty and in error, not defaulted.
                    if (input.dataset.badDate) {
                        return;
                    }
                    if (input.value === '' || input.dataset.inherited === '1') {
                        input.value = defaultInput(field).value;
                        input.dataset.inherited = '1';
                        input.classList.add('is-inherited');
                    }
                });
            });
        };

        var renumber = function() {
            rows().forEach(function(row, i) {
                row.querySelector('[data-scc-rownum]').textContent = i + 1;
            });
        };

        var addRows = function(n) {
            var added = [];
            for (var i = 0; i < n; i++) {
                tbody.appendChild(template.content.cloneNode(true));
                added.push(tbody.lastElementChild);
            }
            renumber();
            applyDefaults();
            return added;
        };

        var isBlank = function(row) {
            return ['templateshortname', 'fullname', 'shortname'].every(function(f) {
                return cell(row, f).value.trim() === '';
            });
        };

        var setError = function(row, field, message) {
            row.classList.toggle('has-error', !!message);
            FIELDS.forEach(function(f) {
                cell(row, f).classList.toggle('is-invalid', !!message && f === field);
            });
            row.querySelector('[data-scc-rowerror]').textContent = message || '';
        };

        var validate = function() {
            if (!strings.schedulecopies) {
                return;
            }
            var counts = {};
            rows().forEach(function(row) {
                var k = cell(row, 'shortname').value.trim().toLowerCase();
                if (k) {
                    counts[k] = (counts[k] || 0) + 1;
                }
            });
            var valid = 0;
            var errors = 0;
            rows().forEach(function(row) {
                if (isBlank(row)) {
                    setError(row, '', '');
                    return;
                }
                // An error from the server (e.g. short name in use) stays until the row is edited.
                if (row.dataset.serverError === '1') {
                    errors++;
                    return;
                }
                var short = cell(row, 'shortname').value.trim();
                var error = null;
                var badDate = DATES.filter(function(f) {
                    return cell(row, f).dataset.badDate;
                })[0];
                if (!cell(row, 'fullname').value.trim()) {
                    error = ['fullname', strings.errorfullnamerequired];
                } else if (!short) {
                    error = ['shortname', strings.errorshortnamerequired];
                } else if (counts[short.toLowerCase()] > 1) {
                    error = ['shortname', strings.errorshortnameduplicate];
                } else if (!cell(row, 'templateshortname').value.trim() && !defaultInput('templateshortname').value.trim()) {
                    error = ['templateshortname', strings.errortemplaterequired];
                } else if (badDate) {
                    error = [badDate, strings.errorbaddate.replace('{value}', cell(row, badDate).dataset.badDate)];
                } else if (!cell(row, 'scheduledate').value) {
                    error = ['scheduledate', strings.errorcopydaterequired];
                }
                setError(row, error ? error[0] : '', error ? error[1] : '');
                if (error) {
                    errors++;
                } else {
                    valid++;
                }
            });

            var text = strings.bulksummaryempty;
            if (errors) {
                text = strings[errors === 1 ? 'bulksummaryerrors1' : 'bulksummaryerrors']
                    .replace('{errors}', errors).replace('{valid}', valid);
            } else if (valid) {
                text = valid === 1 ? strings.bulksummaryready1 : strings.bulksummaryready.replace('{n}', valid);
            }
            summary.textContent = text;
            summary.classList.toggle('is-error', errors > 0);
            submit.disabled = !valid || errors > 0;
            if (valid === 1) {
                submit.textContent = strings.schedulecopy1;
            } else {
                submit.textContent = valid ? strings.schedulecopiesn.replace('{n}', valid) : strings.schedulecopies;
            }
        };

        var preferredOrder = function() {
            return dateOrder && dateOrder.value === 'mdy' ? 'mdy' : 'dmy';
        };

        var setOrder = function(order) {
            if (dateOrder) {
                dateOrder.value = order;
            }
            try {
                window.localStorage.setItem(STORE_KEY, order);
            } catch (e) {
                // Storage is only a convenience.
            }
        };

        // Fill rows from parsed records, starting at a given row and column. Returns the date
        // order used, which the dates themselves can override when they settle it.
        var fill = function(records, startRow, startCol) {
            var dateValues = [];
            records.forEach(function(values) {
                values.forEach(function(value, c) {
                    if (DATES.indexOf(FIELDS[startCol + c]) !== -1) {
                        dateValues.push(value);
                    }
                });
            });
            var order = detectDateOrder(dateValues, preferredOrder());

            var all = rows();
            while (all.length < startRow + records.length) {
                addRows(1);
                all = rows();
            }
            records.forEach(function(values, r) {
                var row = all[startRow + r];
                values.forEach(function(value, c) {
                    var field = FIELDS[startCol + c];
                    if (!field) {
                        return;
                    }
                    var input = cell(row, field);
                    if (DATES.indexOf(field) !== -1) {
                        var iso = toIso(value, order);
                        input.value = iso || '';
                        if (iso === null) {
                            input.dataset.badDate = String(value).trim();
                        } else {
                            delete input.dataset.badDate;
                        }
                    } else {
                        input.value = String(value).trim();
                    }
                    input.dataset.inherited = '';
                    input.classList.remove('is-inherited');
                });
                delete row.dataset.serverError;
            });
            applyDefaults();
            validate();
            return order;
        };

        // Tell the user when the dates switched the date order away from their choice.
        var noteOrder = function(order) {
            if (order === preferredOrder() || !dateOrder) {
                return;
            }
            setOrder(order);
            var label = dateOrder.options[dateOrder.selectedIndex].textContent;
            Toast.add(strings.bulkdateorderdetected.replace('{order}', label), {type: 'info'});
        };

        if (dateOrder) {
            try {
                var saved = window.localStorage.getItem(STORE_KEY);
                if (saved === 'dmy' || saved === 'mdy') {
                    dateOrder.value = saved;
                }
            } catch (e) {
                // Storage is only a convenience.
            }
            dateOrder.addEventListener('change', function() {
                setOrder(dateOrder.value);
            });
        }

        // Rows that came back from the server with an error keep it until edited.
        rows().forEach(function(row) {
            if (row.classList.contains('has-error')) {
                row.dataset.serverError = '1';
            }
        });

        panel.addEventListener('input', function(e) {
            var input = e.target;
            if (input.dataset.sccField) {
                delete input.dataset.badDate;
                input.dataset.inherited = '';
                input.classList.remove('is-inherited');
                delete input.closest('tr').dataset.serverError;
            }
            if (input.dataset.sccDefault) {
                applyDefaults();
            }
            validate();
        });
        panel.addEventListener('change', function(e) {
            if (e.target.dataset.sccDefault) {
                applyDefaults();
                validate();
            }
        });

        panel.addEventListener('paste', function(e) {
            var input = e.target.closest('[data-scc-field]');
            if (!input) {
                return;
            }
            var text = (e.clipboardData || window.clipboardData).getData('text');
            if (!/[\t\n]/.test(text.trim())) {
                return;
            }
            e.preventDefault();
            var lines = text.replace(/\r/g, '').split('\n').filter(function(l) {
                return l.trim() !== '';
            });
            // Copied with the spreadsheet's header row: drop it rather than paste it as a course.
            var first = lines.length ? lines[0].split('\t').filter(function(v) {
                return v.trim() !== '';
            }) : [];
            if (first.length && first.every(function(v) {
                return headerIndex(v) !== undefined;
            })) {
                lines.shift();
            }
            if (!lines.length) {
                return;
            }
            var order = fill(lines.map(function(l) {
                return l.split('\t');
            }), rows().indexOf(input.closest('tr')), FIELDS.indexOf(input.dataset.sccField));
            Toast.add(strings.bulkpasted.replace('{n}', lines.length));
            noteOrder(order);
        });

        panel.addEventListener('click', function(e) {
            var add = e.target.closest('[data-scc-addrows]');
            if (add) {
                addRows(parseInt(add.dataset.sccAddrows, 10));
                validate();
                return;
            }
            var remove = e.target.closest('[data-scc-removerow]');
            if (remove) {
                remove.closest('tr').remove();
                if (!rows().length) {
                    addRows(1);
                }
                renumber();
                validate();
                return;
            }
            var mode = e.target.closest('[data-scc-mode]');
            if (mode) {
                setMode(mode.dataset.sccMode);
                return;
            }
            var close = e.target.closest('[data-scc-bulkclose]');
            if (close) {
                e.preventDefault();
                panel.hidden = true;
                if (openButton) {
                    openButton.hidden = false;
                    openButton.focus();
                }
            }
        });

        var setMode = function(mode) {
            panel.querySelectorAll('[data-scc-mode]').forEach(function(b) {
                var on = b.dataset.sccMode === mode;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            panel.querySelectorAll('[data-scc-pane]').forEach(function(p) {
                p.hidden = p.dataset.sccPane !== mode;
            });
        };

        if (openButton) {
            openButton.addEventListener('click', function(e) {
                e.preventDefault();
                panel.hidden = false;
                openButton.hidden = true;
                var first = panel.querySelector('[data-scc-field="fullname"]');
                if (first) {
                    first.focus();
                }
            });
        }

        // CSV import: parse in the browser, then review in the table.

        // The separator is whichever of comma, semicolon or tab the first line uses most,
        // outside quotes. Only that one splits fields, so a "; " inside a name is kept.
        var detectDelimiter = function(text) {
            var counts = {',': 0, ';': 0, '\t': 0};
            var quoted = false;
            for (var i = 0; i < text.length; i++) {
                var ch = text[i];
                if (ch === '"') {
                    quoted = !quoted;
                } else if (!quoted && (ch === '\n' || ch === '\r')) {
                    break;
                } else if (!quoted && counts[ch] !== undefined) {
                    counts[ch]++;
                }
            }
            return Object.keys(counts).reduce(function(best, d) {
                return counts[d] > counts[best] ? d : best;
            }, ',');
        };

        var parseCsv = function(text) {
            var delimiter = detectDelimiter(text);
            var out = [];
            var row = [];
            var field = '';
            var quoted = false;
            for (var i = 0; i < text.length; i++) {
                var ch = text[i];
                if (quoted) {
                    if (ch === '"' && text[i + 1] === '"') {
                        field += '"';
                        i++;
                    } else if (ch === '"') {
                        quoted = false;
                    } else {
                        field += ch;
                    }
                } else if (ch === '"') {
                    quoted = true;
                } else if (ch === delimiter) {
                    row.push(field);
                    field = '';
                } else if (ch === '\n' || ch === '\r') {
                    if (ch === '\r' && text[i + 1] === '\n') {
                        i++;
                    }
                    row.push(field);
                    out.push(row);
                    row = [];
                    field = '';
                } else {
                    field += ch;
                }
            }
            if (field !== '' || row.length) {
                row.push(field);
                out.push(row);
            }
            return out.filter(function(r) {
                return r.some(function(v) {
                    return v.trim() !== '';
                });
            });
        };

        // Header names, compared without case, spaces or punctuation ("Full name" = "fullname").
        var HEADERS = {
            template: 0, templateshortname: 0, templatecourse: 0,
            fullname: 1, coursename: 1, coursefullname: 1,
            shortname: 2, courseshortname: 2,
            copyon: 3, copydate: 3, scheduledate: 3, copy: 3,
            startdate: 4, start: 4, coursestart: 4,
            enddate: 5, end: 5, courseend: 5,
        };
        var headerIndex = function(name) {
            var key = String(name).toLowerCase().replace(/[^a-z]/g, '');
            return HEADERS.hasOwnProperty(key) ? HEADERS[key] : undefined;
        };

        // Excel saves "CSV" as Windows-1252 and "CSV UTF-8" as UTF-8: try UTF-8 first.
        var decode = function(buffer) {
            try {
                return new TextDecoder('utf-8', {fatal: true}).decode(buffer);
            } catch (e) {
                return new TextDecoder('windows-1252').decode(buffer);
            }
        };

        var importCsv = function(file) {
            var reader = new FileReader();
            reader.onload = function() {
                var records = parseCsv(decode(reader.result).replace(/^﻿/, ''));
                var order = [0, 1, 2, 3, 4, 5];
                var ignored = [];
                if (records.length && records[0].some(function(h) {
                    return headerIndex(h) !== undefined;
                })) {
                    order = records.shift().map(function(h) {
                        var index = headerIndex(h);
                        if (index === undefined && h.trim() !== '') {
                            ignored.push(h.trim());
                        }
                        return index;
                    });
                }
                var mapped = records.map(function(r) {
                    var values = ['', '', '', '', '', ''];
                    r.forEach(function(v, i) {
                        if (order[i] !== undefined) {
                            values[order[i]] = v;
                        }
                    });
                    return values;
                });
                if (!mapped.length) {
                    Toast.add(strings.bulkcsverror, {type: 'danger'});
                    return;
                }
                // Replace empty rows rather than appending after them.
                rows().forEach(function(r) {
                    if (isBlank(r)) {
                        r.remove();
                    }
                });
                var used = fill(mapped, rows().length, 0);
                renumber();
                setMode('grid');
                Toast.add(strings.bulkcsvimported.replace('{n}', mapped.length).replace('{file}', file.name));
                noteOrder(used);
                if (ignored.length) {
                    Toast.add(strings.bulkcsvignored.replace('{cols}', ignored.join(', ')), {type: 'warning'});
                }
            };
            reader.readAsArrayBuffer(file);
        };

        var fileInput = panel.querySelector('[data-scc-csvfile]');
        fileInput.addEventListener('change', function() {
            if (fileInput.files[0]) {
                importCsv(fileInput.files[0]);
                fileInput.value = '';
            }
        });
        var drop = panel.querySelector('[data-scc-dropzone]');
        ['dragenter', 'dragover'].forEach(function(type) {
            drop.addEventListener(type, function(e) {
                e.preventDefault();
                drop.classList.add('is-over');
            });
        });
        ['dragleave', 'drop'].forEach(function(type) {
            drop.addEventListener(type, function() {
                drop.classList.remove('is-over');
            });
        });
        drop.addEventListener('drop', function(e) {
            e.preventDefault();
            if (e.dataTransfer.files[0]) {
                importCsv(e.dataTransfer.files[0]);
            }
        });

        // Inherited values are the defaults anyway; clear them so the server applies the defaults itself.
        form.addEventListener('submit', function() {
            rows().forEach(function(row) {
                DATES.forEach(function(field) {
                    var input = cell(row, field);
                    if (input.dataset.inherited === '1') {
                        input.value = '';
                    }
                });
            });
        });

        applyDefaults();
        Str.get_strings(keys.map(function(key) {
            // Placeholders are filled in here, not by the string API.
            var a = {
                bulksummaryerrors: {errors: '{errors}', valid: '{valid}'},
                bulksummaryerrors1: {valid: '{valid}'},
                bulksummaryready: '{n}', schedulecopiesn: '{n}', bulkpasted: '{n}',
                bulkcsvimported: {n: '{n}', file: '{file}'},
                errorbaddate: '{value}', bulkcsvignored: '{cols}', bulkdateorderdetected: '{order}',
            }[key];
            return {key: key, component: COMPONENT, param: a};
        })).then(function(values) {
            keys.forEach(function(key, i) {
                strings[key] = values[i];
            });
            validate();
            return values;
        }).catch(function() {
            return null;
        });
    };

    /**
     * Status report: row selection and the bulk action bar.
     */
    var initReport = function() {
        document.querySelectorAll('[data-scc-autosubmit]').forEach(function(select) {
            select.addEventListener('change', function() {
                select.form.submit();
            });
        });

        var form = document.querySelector('[data-scc-report]');
        if (!form) {
            return;
        }
        var bar = form.querySelector('[data-scc-bulkbar]');
        var count = form.querySelector('[data-scc-selcount]');
        var all = form.querySelector('[data-scc-selectall]');
        var boxes = Array.prototype.slice.call(form.querySelectorAll('[data-scc-select]'));
        var label = '';

        var update = function() {
            var n = boxes.filter(function(b) {
                return b.checked;
            }).length;
            bar.hidden = n === 0;
            count.textContent = label.replace('{n}', n);
            all.checked = n > 0 && n === boxes.length;
            all.indeterminate = n > 0 && n < boxes.length;
            boxes.forEach(function(b) {
                b.closest('tr').classList.toggle('is-selected', b.checked);
            });
        };

        form.addEventListener('change', function(e) {
            if (e.target === all) {
                boxes.forEach(function(b) {
                    b.checked = all.checked;
                });
            }
            update();
        });
        form.querySelector('[data-scc-clearsel]').addEventListener('click', function() {
            boxes.forEach(function(b) {
                b.checked = false;
            });
            update();
        });
        Str.get_string('reportselected', COMPONENT, '{n}').then(function(s) {
            label = s;
            update();
            return s;
        }).catch(function() {
            return null;
        });
    };

    /**
     * Settings: "Reset to default" links, shown only while a value differs from its default.
     */
    var initSettings = function() {
        var settings = document.querySelector('.scc-settings');
        if (!settings) {
            return;
        }
        var valueOf = function(name) {
            var control = settings.querySelector('[data-scc-setting="' + name + '"]');
            if (!control) {
                return '';
            }
            if (name === 'notifyroles') {
                return Array.prototype.map.call(control.querySelectorAll('input:checked'), function(i) {
                    return i.value;
                }).join(',');
            }
            if (control.type === 'checkbox') {
                return control.checked ? '1' : '0';
            }
            return control.value.replace(/\r\n/g, '\n');
        };
        var refresh = function() {
            settings.querySelectorAll('[data-scc-reset]').forEach(function(button) {
                button.hidden = valueOf(button.dataset.sccReset) === button.dataset.default;
            });
        };
        settings.addEventListener('input', refresh);
        settings.addEventListener('change', refresh);
        settings.addEventListener('click', function(e) {
            var button = e.target.closest('[data-scc-reset]');
            if (!button) {
                return;
            }
            var name = button.dataset.sccReset;
            var value = button.dataset.default;
            var control = settings.querySelector('[data-scc-setting="' + name + '"]');
            if (name === 'notifyroles') {
                var ids = value.split(',');
                control.querySelectorAll('input').forEach(function(i) {
                    i.checked = ids.indexOf(i.value) !== -1;
                });
            } else if (control.type === 'checkbox') {
                control.checked = value === '1';
            } else {
                control.value = value;
            }
            refresh();
            control.focus();
        });
        refresh();
    };

    return {
        init: function() {
            initClickRows();
            initDrawer();
            initTree();
            initCategoryModal();
            initBulk();
            initReport();
            initSettings();
        },
    };
});
