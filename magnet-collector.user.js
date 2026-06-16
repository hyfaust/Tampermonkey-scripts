// ==UserScript==
// @name         Magnet Link Collector
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Scan page for magnet links, copy to clipboard or download as file
// @author       FaustSherpad
// @match        *://*/*
// @downloadURL  https://raw.githubusercontent.com/hyfaust/Tampermonkey-scripts/main/magnet-collector.user.js
// @updateURL    https://raw.githubusercontent.com/hyfaust/Tampermonkey-scripts/main/magnet-collector.user.js
// @grant        GM_setClipboard
// @grant        GM_notification
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    const MAGNET_RE = /magnet:\?xt=urn:[a-zA-Z0-9]+:[a-zA-Z0-9]{32,}/gi;
    const BUTTON_ID = 'magnet-collector-btn';
    const PANEL_ID = 'magnet-collector-panel';
    const STYLE_ID = 'magnet-collector-style';

    function injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${BUTTON_ID} {
                position: fixed;
                bottom: 20px;
                right: 20px;
                z-index: 2147483647;
                width: 48px;
                height: 48px;
                border-radius: 50%;
                background: #4a90d9;
                color: #fff;
                border: none;
                cursor: pointer;
                font-size: 22px;
                box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                display: flex;
                align-items: center;
                justify-content: center;
                transition: background 0.2s;
            }
            #${BUTTON_ID}:hover { background: #357abd; }
            #${PANEL_ID} {
                position: fixed;
                bottom: 80px;
                right: 20px;
                z-index: 2147483647;
                background: #fff;
                border: 1px solid #ccc;
                border-radius: 8px;
                box-shadow: 0 4px 16px rgba(0,0,0,0.2);
                padding: 16px;
                width: 360px;
                max-height: 420px;
                display: none;
                flex-direction: column;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 13px;
                color: #333;
            }
            #${PANEL_ID} .mc-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 10px;
            }
            #${PANEL_ID} .mc-header span { font-weight: 600; font-size: 14px; }
            #${PANEL_ID} .mc-btn-row {
                display: flex;
                gap: 8px;
                margin-bottom: 10px;
            }
            #${PANEL_ID} .mc-btn {
                flex: 1;
                padding: 6px 0;
                border: none;
                border-radius: 4px;
                cursor: pointer;
                font-size: 13px;
                color: #fff;
            }
            #${PANEL_ID} .mc-btn-copy { background: #4a90d9; }
            #${PANEL_ID} .mc-btn-copy:hover { background: #357abd; }
            #${PANEL_ID} .mc-btn-download { background: #5cb85c; }
            #${PANEL_ID} .mc-btn-download:hover { background: #4a9d4a; }
            #${PANEL_ID} .mc-btn-scan { background: #f0ad4e; }
            #${PANEL_ID} .mc-btn-scan:hover { background: #ec971f; }
            #${PANEL_ID} .mc-list {
                flex: 1;
                overflow-y: auto;
                border: 1px solid #e0e0e0;
                border-radius: 4px;
                padding: 8px;
                background: #fafafa;
                word-break: break-all;
                max-height: 260px;
                line-height: 1.6;
            }
            #${PANEL_ID} .mc-empty {
                color: #999;
                text-align: center;
                padding: 40px 0;
            }
            #${PANEL_ID} .mc-close {
                background: none;
                border: none;
                font-size: 18px;
                cursor: pointer;
                color: #999;
                padding: 0 4px;
            }
            #${PANEL_ID} .mc-close:hover { color: #333; }
        `;
        document.head.appendChild(style);
    }

    function scanMagnets() {
        const found = new Set();

        // 1. <a href="magnet:...">
        document.querySelectorAll('a[href^="magnet:"]').forEach(a => {
            const m = a.href.match(MAGNET_RE);
            if (m) m.forEach(link => found.add(link));
        });

        // 2. text nodes & attribute values
        const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
            null,
            false
        );
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const text = node.nodeType === Node.TEXT_NODE
                ? node.nodeValue
                : (node.getAttribute && node.getAttribute('href')) || '';
            const matches = text.match(MAGNET_RE);
            if (matches) matches.forEach(link => found.add(link));
        }

        return [...found];
    }

    function copyToClipboard(text) {
        if (typeof GM_setClipboard === 'function') {
            GM_setClipboard(text, 'text');
            notify('Copied!', `${text.split('\n').length} magnet link(s) copied to clipboard.`);
        } else {
            navigator.clipboard.writeText(text).then(() => {
                notify('Copied!', `${text.split('\n').length} magnet link(s) copied to clipboard.`);
            }).catch(() => {
                fallbackCopy(text);
            });
        }
    }

    function fallbackCopy(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            notify('Copied!', 'Magnet link(s) copied to clipboard.');
        } catch (e) {
            notify('Error', 'Failed to copy. See console for list.');
            console.log('[Magnet Collector]', text);
        }
        document.body.removeChild(ta);
    }

    function downloadFile(text) {
        const blob = new Blob([text], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'magnets.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        notify('Downloaded!', 'magnets.txt saved.');
    }

    function notify(title, text) {
        if (typeof GM_notification === 'function') {
            GM_notification({ title, text, timeout: 2000 });
        } else {
            // Simple in-page toast
            const toast = document.createElement('div');
            toast.textContent = `${title} ${text}`;
            toast.style.cssText = `
                position:fixed;top:20px;right:20px;z-index:2147483647;
                background:#333;color:#fff;padding:10px 16px;border-radius:6px;
                font-family:sans-serif;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,0.3);
                transition:opacity 0.5s;
            `;
            document.body.appendChild(toast);
            setTimeout(() => { toast.style.opacity = '0'; }, 2000);
            setTimeout(() => document.body.removeChild(toast), 2500);
        }
    }

    function buildUI(initialMagnets = []) {
        injectStyle();

        // Floating button
        const btn = document.createElement('button');
        btn.id = BUTTON_ID;
        btn.textContent = '🧲';
        btn.title = 'Magnet Collector';
        document.body.appendChild(btn);

        // Panel
        const panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.innerHTML = `
            <div class="mc-header">
                <span>🧲 Magnet Collector</span>
                <button class="mc-close" title="Close">✕</button>
            </div>
            <div class="mc-btn-row">
                <button class="mc-btn mc-btn-scan">Scan</button>
                <button class="mc-btn mc-btn-copy">Copy All</button>
                <button class="mc-btn mc-btn-download">Download .txt</button>
            </div>
            <div class="mc-list"><div class="mc-empty">Click "Scan" to find magnet links</div></div>
        `;
        document.body.appendChild(panel);

        let magnets = initialMagnets;
        const listEl = panel.querySelector('.mc-list');

        function refreshList() {
            if (magnets.length === 0) {
                listEl.innerHTML = '<div class="mc-empty">No magnet links found on this page</div>';
            } else {
                listEl.innerHTML = magnets.map((m, i) =>
                    `<div style="margin-bottom:4px;"><b>${i + 1}.</b> ${m}</div>`
                ).join('');
            }
        }

        // Initialize list with auto-scanned magnets
        if (magnets.length > 0) {
            refreshList();
        }

        // Events
        btn.addEventListener('click', () => {
            panel.style.display = panel.style.display === 'flex' ? 'none' : 'flex';
        });

        panel.querySelector('.mc-close').addEventListener('click', () => {
            panel.style.display = 'none';
        });

        panel.querySelector('.mc-btn-scan').addEventListener('click', () => {
            magnets = scanMagnets();
            refreshList();
            notify('Scan complete', `Found ${magnets.length} magnet link(s).`);
        });

        panel.querySelector('.mc-btn-copy').addEventListener('click', () => {
            if (magnets.length === 0) {
                notify('Nothing to copy', 'Scan the page first.');
                return;
            }
            copyToClipboard(magnets.join('\n'));
        });

        panel.querySelector('.mc-btn-download').addEventListener('click', () => {
            if (magnets.length === 0) {
                notify('Nothing to download', 'Scan the page first.');
                return;
            }
            downloadFile(magnets.join('\n'));
        });

        // Menu commands (Tampermonkey dropdown)
        if (typeof GM_registerMenuCommand === 'function') {
            GM_registerMenuCommand('Scan & Copy Magnets', () => {
                magnets = scanMagnets();
                if (magnets.length > 0) copyToClipboard(magnets.join('\n'));
                else notify('No magnets', 'No magnet links found on this page.');
            });
            GM_registerMenuCommand('Scan & Download Magnets', () => {
                magnets = scanMagnets();
                if (magnets.length > 0) downloadFile(magnets.join('\n'));
                else notify('No magnets', 'No magnet links found on this page.');
            });
        }
    }

    // Init - auto-scan on load, only show UI if magnets found
    function init() {
        const magnets = scanMagnets();
        if (magnets.length === 0) {
            return; // No magnets found, don't show UI
        }
        buildUI(magnets);
    }

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        init();
    } else {
        document.addEventListener('DOMContentLoaded', init);
    }
})();
