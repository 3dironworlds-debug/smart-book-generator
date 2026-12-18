import API from './api.js';
import { labels, localeFor } from './locales.js';
const ui = (fa, en) => globalThis.document?.documentElement.lang === 'fa' ? fa : en;
const uiLocale = () => ui('fa-IR', 'en-US');

class MarkdownRenderer {
    static escapeHTML(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    static escapeAttr(value) {
        return this.escapeHTML(value).replace(/`/g, '&#096;');
    }

    static render(markdown, language = globalThis.document?.documentElement.lang || 'en') {
        const md = String(markdown || '').replace(/\r\n/g, '\n');
        const blocks = [];
        const protectedMd = md.replace(/```([^\n`]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
            const id = blocks.length;
            blocks.push({ lang: (lang || 'text').trim() || 'text', code: code.replace(/^\n|\n$/g, '') });
            return `\n@@CODE_BLOCK_${id}@@\n`;
        });

        const lines = protectedMd.split('\n');
        let html = '';
        let paragraph = [];
        let listType = null;
        let listItems = [];

        const flushParagraph = () => {
            if (!paragraph.length) return;
            const text = paragraph.join(' ').trim();
            if (text) html += `<p>${this.formatInline(text)}</p>\n`;
            paragraph = [];
        };

        const flushList = () => {
            if (!listType) return;
            html += `<${listType}>`;
            for (const item of listItems) html += `<li>${this.formatInline(item)}</li>`;
            html += `</${listType}>\n`;
            listType = null;
            listItems = [];
        };

        const isTableStart = (index) => {
            const current = lines[index]?.trim() || '';
            const next = lines[index + 1]?.trim() || '';
            return current.includes('|') && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(next);
        };

        const renderTable = (startIndex) => {
            const tableLines = [];
            let index = startIndex;
            while (index < lines.length && (lines[index].trim().includes('|') || lines[index].trim() === '')) {
                if (lines[index].trim() !== '') tableLines.push(lines[index].trim());
                index += 1;
            }
            if (tableLines.length < 2) return { html: '', next: startIndex + 1 };

            const splitRow = (row) => row
                .replace(/^\|/, '')
                .replace(/\|$/, '')
                .split('|')
                .map(cell => cell.trim());

            const headers = splitRow(tableLines[0]);
            const body = tableLines.slice(2).map(splitRow);
            let table = '<div class="table-container"><table class="book-table"><thead><tr>';
            for (const header of headers) table += `<th>${this.formatInline(header)}</th>`;
            table += '</tr></thead><tbody>';
            for (const row of body) {
                table += '<tr>';
                for (const cell of row) table += `<td>${this.formatInline(cell)}</td>`;
                table += '</tr>';
            }
            table += '</tbody></table></div>\n';
            return { html: table, next: index };
        };

        for (let i = 0; i < lines.length; i += 1) {
            const raw = lines[i];
            const line = raw.trim();

            if (!line) {
                flushParagraph();
                flushList();
                continue;
            }

            const codeMatch = line.match(/^@@CODE_BLOCK_(\d+)@@$/);
            if (codeMatch) {
                flushParagraph();
                flushList();
                const block = blocks[Number(codeMatch[1])];
                html += this.renderCodeBlock(block, language);
                continue;
            }

            if (isTableStart(i)) {
                flushParagraph();
                flushList();
                const table = renderTable(i);
                html += table.html;
                i = table.next - 1;
                continue;
            }

            const heading = line.match(/^(#{1,6})\s+(.+)$/);
            if (heading) {
                flushParagraph();
                flushList();
                const level = Math.min(heading[1].length, 4);
                html += `<h${level}>${this.formatInline(heading[2])}</h${level}>\n`;
                continue;
            }

            if (/^---+$/.test(line)) {
                flushParagraph();
                flushList();
                html += '<hr>\n';
                continue;
            }

            const quote = line.match(/^>\s*(.+)$/);
            if (quote) {
                flushParagraph();
                flushList();
                html += `<blockquote>${this.formatInline(quote[1])}</blockquote>\n`;
                continue;
            }

            const unordered = line.match(/^[-*+]\s+(.+)$/);
            const ordered = line.match(/^\d+[.)]\s+(.+)$/);
            if (unordered || ordered) {
                flushParagraph();
                const nextListType = unordered ? 'ul' : 'ol';
                if (listType && listType !== nextListType) flushList();
                listType = nextListType;
                listItems.push(unordered ? unordered[1] : ordered[1]);
                continue;
            }

            flushList();
            paragraph.push(line);
        }

        flushParagraph();
        flushList();
        return html || `<p>${labels(language).empty}</p>`;
    }

    static renderCodeBlock(block, language) {
        const lang = this.escapeAttr(block?.lang || 'text');
        const code = this.escapeHTML(block?.code || '');
        const attrCode = this.escapeAttr(block?.code || '');
        return [
            `<div class="code-block" data-code="${attrCode}">`,
            '<div class="code-header">',
            `<span class="code-lang">${lang}</span>`,
            `<button class="copy-btn" type="button">${labels(language).copy}</button>`,
            '</div>',
            `<pre dir="ltr"><code class="language-${lang}">${code}</code></pre>`,
            '</div>\n'
        ].join('');
    }

    static formatInline(text) {
        let value = this.escapeHTML(text);
        value = value.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
        value = value.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        value = value.replace(/__([^_]+)__/g, '<strong>$1</strong>');
        value = value.replace(/\*([^*]+)\*/g, '<em>$1</em>');
        return value;
    }
}

class BookGenerator {
    constructor() {
        this.elements = {};
        this.controller = null;
        this.isGenerating = false;
        this.currentMarkdown = '';
        this.bookLanguage = document.documentElement.lang;
        this.lastPreviewUpdate = 0;
        this.initElements();
        this.loadSettings();
        this.bookLanguage = this.elements.language.value;
        this.initEventListeners();
        this.resetUI();
        this.log(ui('برنامه آماده است.', 'Application ready.'));
    }

    initElements() {
        const ids = [
            'topic', 'chapters', 'sections', 'pages', 'language', 'bookType', 'level',
            'customPrompt', 'serverUrl', 'temperature', 'maxTokens', 'generatePromptBtn',
            'clearPromptBtn', 'generateBtn', 'stopBtn', 'downloadHtmlBtn', 'downloadMdBtn',
            'testConnectionBtn', 'connectionStatus', 'statusText', 'progressContainer',
            'progressText', 'progressPercent', 'progressFill', 'previewContainer',
            'bookPreview', 'wordCount', 'logBox'
        ];

        for (const id of ids) {
            this.elements[id] = document.getElementById(id);
        }
    }

    initEventListeners() {
        this.elements.generatePromptBtn.addEventListener('click', () => this.generateSuggestedPrompt());
        this.elements.clearPromptBtn.addEventListener('click', () => {
            this.elements.customPrompt.value = '';
            this.saveSettings();
        });
        this.elements.generateBtn.addEventListener('click', () => this.startGeneration());
        this.elements.stopBtn.addEventListener('click', () => this.stopGeneration());
        this.elements.downloadHtmlBtn.addEventListener('click', () => this.downloadHTML());
        this.elements.downloadMdBtn.addEventListener('click', () => this.downloadMarkdown());
        this.elements.testConnectionBtn.addEventListener('click', () => this.testConnection());

        for (const link of document.querySelectorAll('[data-ui-lang]')) {
            link.addEventListener('click', event => this.handleLanguageSwitch(event, link.dataset.uiLang));
        }

        const savedFields = ['serverUrl', 'temperature', 'maxTokens', 'language', 'bookType', 'level', 'chapters', 'sections', 'pages'];
        for (const field of savedFields) {
            this.elements[field].addEventListener('change', () => this.saveSettings());
        }

        this.elements.bookPreview.addEventListener('click', (event) => {
            const button = event.target.closest('.copy-btn');
            if (!button) return;
            this.copyCode(button);
        });
    }

    handleLanguageSwitch(event, language) {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (language === document.documentElement.lang) {
            event.preventDefault();
            return;
        }
        const hasDraft = this.isGenerating || Boolean(this.currentMarkdown.trim() || this.elements.topic.value.trim() || this.elements.customPrompt.value.trim());
        if (hasDraft && !window.confirm(ui(
            'تغییر زبان این صفحه را دوباره بارگذاری می‌کند و پیش‌نویس ذخیره‌نشده یا تولید جاری از دست می‌رود. ادامه می‌دهید؟',
            'Switching languages reloads the page and discards unsaved drafts or active generation. Continue?'
        ))) {
            event.preventDefault();
            return;
        }
        // Preserve the selected output language and numeric settings, not private draft text.
        this.saveSettings();
        if (this.isGenerating) this.controller?.abort();
    }

    readSettings() {
        const numChapters = this.clampInt(this.elements.chapters.value, 1, 30, 5);
        const numSections = this.clampInt(this.elements.sections.value, 1, 12, 4);
        const totalPages = this.clampInt(this.elements.pages.value, 5, 1000, 50);
        const maxTokens = this.clampInt(this.elements.maxTokens.value, 512, 131072, 12000);
        const temperature = this.clampFloat(this.elements.temperature.value, 0, 2, 0.35);

        return {
            topic: this.elements.topic.value.trim(),
            customPrompt: this.elements.customPrompt.value.trim(),
            numChapters,
            numSections,
            totalPages,
            language: ['en','fa','ar'].includes(this.elements.language.value) ? this.elements.language.value : 'en',
            bookType: this.elements.bookType.value,
            level: this.elements.level.value,
            serverUrl: this.elements.serverUrl.value.trim(),
            temperature,
            maxTokens
        };
    }

    clampInt(value, min, max, fallback) {
        const number = parseInt(value, 10);
        if (Number.isNaN(number)) return fallback;
        return Math.max(min, Math.min(max, number));
    }

    clampFloat(value, min, max, fallback) {
        const number = parseFloat(value);
        if (Number.isNaN(number)) return fallback;
        return Math.max(min, Math.min(max, number));
    }

    saveSettings() {
        const settings = this.readSettings();
        const persist = {
            serverUrl: settings.serverUrl,
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            language: settings.language,
            bookType: settings.bookType,
            level: settings.level,
            numChapters: settings.numChapters,
            numSections: settings.numSections,
            totalPages: settings.totalPages
        };
        try { localStorage.setItem('bookGeneratorSettings', JSON.stringify(persist)); } catch (_) { /* Storage may be disabled. */ }
    }

    loadSettings() {
        try {
            const saved = JSON.parse(localStorage.getItem('bookGeneratorSettings') || '{}');
            if (saved.serverUrl) this.elements.serverUrl.value = saved.serverUrl;
            if (saved.temperature !== undefined) this.elements.temperature.value = saved.temperature;
            if (saved.maxTokens) this.elements.maxTokens.value = saved.maxTokens;
            if (saved.language) this.elements.language.value = saved.language;
            if (saved.bookType) this.elements.bookType.value = saved.bookType;
            if (saved.level) this.elements.level.value = saved.level;
            if (saved.numChapters) this.elements.chapters.value = saved.numChapters;
            if (saved.numSections) this.elements.sections.value = saved.numSections;
            if (saved.totalPages) this.elements.pages.value = saved.totalPages;
        } catch (_) {}
    }

    resetUI() {
        this.setStatus('idle', ui('آماده', 'Ready'));
        this.updateProgress(0, ui('آماده', 'Ready'));
        this.elements.progressContainer.classList.add('hidden');
        this.elements.previewContainer.classList.add('hidden');
        this.elements.stopBtn.disabled = true;
        this.elements.downloadHtmlBtn.disabled = true;
        this.elements.downloadMdBtn.disabled = true;
        this.updateWordCount();
    }

    generateSuggestedPrompt() {
        const settings = this.readSettings();
        if (!settings.topic) {
            this.showError(ui('لطفاً اول موضوع کتاب را وارد کنید.', 'Enter the book topic first.'));
            this.elements.topic.focus();
            return;
        }
        this.elements.customPrompt.value = API.generateAutoPrompt(settings, document.documentElement.lang);
        this.log(ui('پرامپت پیشنهادی ساخته شد. برای تولید فصل‌به‌فصل، می‌توانید این کادر را خالی بگذارید.', 'Suggested prompt created. Clear it to use the default chapter workflow.'));
    }

    async testConnection() {
        const settings = this.readSettings();
        API.setServerUrl(settings.serverUrl);
        this.elements.connectionStatus.textContent = ui('در حال تست...', 'Testing...');
        this.elements.connectionStatus.className = 'connection-status';

        try {
            const result = await API.testConnection();
            if (result.ok) {
                this.elements.connectionStatus.textContent = ui(`✓ متصل (${result.endpoint})`, `✓ Connected (${result.endpoint})`);
                this.elements.connectionStatus.classList.add('connected');
                this.log(ui('اتصال به سرور موفق بود.', 'Server connection successful.'));
            } else {
                this.elements.connectionStatus.textContent = ui('✗ اتصال برقرار نشد', '✗ Connection failed');
                this.elements.connectionStatus.classList.add('error');
                this.log(ui('اتصال برقرار نشد. آدرس سرور یا CORS را بررسی کنید.', 'Connection failed. Check the server URL and CORS settings.'));
            }
        } catch (error) {
            this.elements.connectionStatus.textContent = ui('✗ خطا', '✗ Error');
            this.elements.connectionStatus.classList.add('error');
            this.log(ui(`خطای تست اتصال: ${error.message}`, `Connection test error: ${error.message}`));
        }
    }

    async startGeneration() {
        if (this.isGenerating) return;

        const settings = this.readSettings();
        if (!settings.topic && !settings.customPrompt) {
            this.showError(ui('موضوع کتاب یا پرامپت اختصاصی را وارد کنید.', 'Enter a book topic or a custom prompt.'));
            return;
        }

        API.setServerUrl(settings.serverUrl);
        this.bookLanguage = settings.language;
        this.bookTitle = settings.topic || 'generated_book';
        this.elements.bookPreview.dir = settings.language === 'en' ? 'ltr' : 'rtl';
        this.elements.bookPreview.lang = settings.language;
        this.saveSettings();
        this.isGenerating = true;
        this.controller = new AbortController();
        this.currentMarkdown = '';
        this.lastPreviewUpdate = 0;
        this.elements.generateBtn.disabled = true;
        this.elements.stopBtn.disabled = false;
        this.elements.testConnectionBtn.disabled = true;
        this.elements.downloadHtmlBtn.disabled = true;
        this.elements.downloadMdBtn.disabled = true;
        this.elements.progressContainer.classList.remove('hidden');
        this.elements.previewContainer.classList.remove('hidden');
        this.setStatus('active', ui('در حال تولید', 'Generating'));
        this.updateProgress(1, ui('شروع تولید...', 'Starting generation...'));
        this.renderPreview(ui('در حال آماده‌سازی...', 'Preparing...'));
        this.log(ui('تولید شروع شد.', 'Generation started.'));

        try {
            if (settings.customPrompt && !settings.topic) {
                await this.generateSinglePrompt(settings);
            } else {
                await this.generateStructuredBook(settings);
            }
            if (this.controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
            this.finishGeneration(ui('تولید کتاب کامل شد.', 'Book generation completed.'));
        } catch (error) {
            if (this.controller.signal.aborted) {
                this.setStatus('idle', ui('متوقف شد', 'Stopped'));
                this.log(ui('تولید توسط کاربر متوقف شد.', 'Generation stopped by the user.'));
                this.enableDownloadsIfContentExists();
            } else {
                this.setStatus('error', ui('خطا', 'Error'));
                this.log(ui(`خطا: ${error.message}`, `Error: ${error.message}`));
                this.enableDownloadsIfContentExists();
            }
        } finally {
            this.isGenerating = false;
            this.controller = null;
            this.elements.generateBtn.disabled = false;
            this.elements.stopBtn.disabled = true;
            this.elements.testConnectionBtn.disabled = false;
        }
    }

    stopGeneration() {
        if (this.controller) {
            this.controller.abort();
        }
    }

    async generateSinglePrompt(settings) {
        this.updateProgress(5, ui('ارسال پرامپت اختصاصی...', 'Sending custom prompt...'));
        const systemPrompt = API.getDefaultSystemPrompt(settings.language);
        let fullText = '';

        await API.generateCompletion({
            prompt: settings.customPrompt,
            systemPrompt,
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            signal: this.controller.signal,
            onChunk: (chunk) => {
                fullText += chunk;
                this.currentMarkdown = fullText;
                this.updateProgress(30, ui('در حال دریافت متن...', 'Receiving text...'));
                this.throttledPreview();
            }
        });

        if (!fullText.trim()) throw new Error(ui('پاسخ خالی است.', 'The response was empty.'));
        this.currentMarkdown = fullText;
        this.renderPreview();
        this.updateProgress(100, ui('تکمیل شد.', 'Completed.'));
    }

    async generateStructuredBook(settings) {
        this.updateProgress(3, ui('مرحله ۱: طراحی ساختار کتاب...', 'Stage 1: Planning the book...'));
        const structurePrompt = API.generateStructurePrompt(settings);
        const structureText = await API.generateCompletion({
            prompt: structurePrompt,
            systemPrompt: `You are a book outline editor. Return only valid JSON. Write all titles in ${API.languageName(settings.language)}.`,
            temperature: Math.min(settings.temperature, 0.4),
            maxTokens: Math.min(settings.maxTokens, 6000),
            signal: this.controller.signal
        });

        if (!structureText.trim()) throw new Error(ui('ساختار کتاب خالی است.', 'The book outline was empty.'));
        const structure = this.parseStructure(structureText, settings);
        this.bookTitle = structure.title || settings.topic;
        const structureSummary = this.makeStructureSummary(structure);
        this.log(ui(`ساختار کتاب آماده شد: ${structure.chapters.length} فصل.`, `Book outline ready: ${structure.chapters.length} chapters.`));

        this.currentMarkdown = this.makeBookHeader(settings, structure);
        this.renderPreview();

        for (let i = 0; i < structure.chapters.length; i += 1) {
            if (this.controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');

            const chapter = structure.chapters[i];
            const startProgress = 8 + Math.round((i / structure.chapters.length) * 88);
            const endProgress = 8 + Math.round(((i + 1) / structure.chapters.length) * 88);
            this.updateProgress(startProgress, ui(`تولید فصل ${i + 1} از ${structure.chapters.length}: ${chapter.title}`, `Generating chapter ${i + 1} of ${structure.chapters.length}: ${chapter.title}`));
            this.log(ui(`شروع فصل ${i + 1}: ${chapter.title}`, `Starting chapter ${i + 1}: ${chapter.title}`));

            let chapterMarkdown = '';
            const chapterPrompt = API.generateChapterPrompt(settings, chapter, i, structureSummary);

            try { await API.generateCompletion({
                prompt: chapterPrompt,
                systemPrompt: API.getDefaultSystemPrompt(settings.language),
                temperature: settings.temperature,
                maxTokens: settings.maxTokens,
                signal: this.controller.signal,
                onChunk: (chunk) => {
                    chapterMarkdown += chunk;
                    const streamed = this.currentMarkdown + '\n\n' + chapterMarkdown;
                    this.updateProgress(Math.min(endProgress - 1, startProgress + 2), ui(`در حال نوشتن فصل ${i + 1}...`, `Writing chapter ${i + 1}...`));
                    this.throttledPreview(streamed);
                }
            }); } catch (error) {
                if (chapterMarkdown.trim()) this.currentMarkdown += `\n\n${chapterMarkdown.trim()}`;
                this.renderPreview();
                throw error;
            }
            if (!chapterMarkdown.trim()) throw new Error(ui('پاسخ فصل خالی است.', 'The chapter response was empty.'));
            this.currentMarkdown += `\n\n${chapterMarkdown.trim()}\n\n---\n`;
            this.updateProgress(endProgress, ui(`فصل ${i + 1} تکمیل شد.`, `Chapter ${i + 1} completed.`));
            this.renderPreview();
            this.log(ui(`فصل ${i + 1} تکمیل شد.`, `Chapter ${i + 1} completed.`));
        }

        this.currentMarkdown += `\n\n## ${labels(this.bookLanguage).end}\n\n${labels(this.bookLanguage).disclaimer}\n`;
        this.renderPreview();
        this.updateProgress(100, ui('تکمیل شد.', 'Completed.'));
    }

    parseStructure(text, settings) {
        const cleaned = String(text || '')
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/```$/i, '')
            .trim();

        const jsonText = this.extractJSON(cleaned);
        if (jsonText) {
            try {
                const parsed = JSON.parse(jsonText);
                const chapters = Array.isArray(parsed.chapters) ? parsed.chapters : [];
                const normalized = chapters.slice(0, settings.numChapters).map((chapter, index) => ({
                    number: Number(chapter.number) || index + 1,
                    title: String(chapter.title || `${labels(settings.language).chapter} ${index + 1}`).trim(),
                    sections: this.normalizeSections(chapter.sections, settings.numSections, index + 1)
                }));

                while (normalized.length < settings.numChapters) {
                    const number = normalized.length + 1;
                    normalized.push({
                        number,
                        title: `${labels(settings.language).chapter} ${number}`,
                        sections: this.defaultSections(number, settings.numSections)
                    });
                }

                return { title: parsed.title || settings.topic, chapters: normalized };
            } catch (_) {}
        }

        return this.parseMarkdownStructure(cleaned, settings);
    }

    extractJSON(text) {
        const first = text.indexOf('{');
        const last = text.lastIndexOf('}');
        if (first === -1 || last === -1 || last <= first) return '';
        return text.slice(first, last + 1);
    }

    parseMarkdownStructure(text, settings) {
        const lines = text.split('\n');
        const chapters = [];
        let current = null;

        for (const raw of lines) {
            const line = raw.trim();
            const chapterMatch = line.match(/^(?:#{1,3}\s*)?(?:فصل|الفصل|Chapter)\s*([\d۰-۹٠-٩]+)?\s*[:：.-]?\s*(.+)$/i);
            if (chapterMatch) {
                if (current) chapters.push(current);
                current = {
                    number: chapters.length + 1,
                    title: chapterMatch[2].replace(/^[-:：\s]+/, '').trim() || `${labels(settings.language).chapter} ${chapters.length + 1}`,
                    sections: []
                };
                continue;
            }

            const sectionMatch = line.match(/^(?:[-*]\s*)?(?:بخش|قسم|القسم|Section)\s*[\d۰-۹٠-٩.]+\s*[:：.-]?\s*(.+)$/i);
            if (sectionMatch && current) {
                current.sections.push(sectionMatch[1].trim());
            }
        }

        if (current) chapters.push(current);

        if (!chapters.length) {
            for (let i = 1; i <= settings.numChapters; i += 1) {
                chapters.push({
                    number: i,
                    title: `${labels(settings.language).chapter} ${i}`,
                    sections: this.defaultSections(i, settings.numSections)
                });
            }
        }

        while (chapters.length < settings.numChapters) {
            const number = chapters.length + 1;
            chapters.push({number, title: `${labels(settings.language).chapter} ${number}`, sections: []});
        }
        return {
            title: settings.topic,
            chapters: chapters.slice(0, settings.numChapters).map((chapter, index) => ({
                number: index + 1,
                title: chapter.title,
                sections: this.normalizeSections(chapter.sections, settings.numSections, index + 1)
            }))
        };
    }

    normalizeSections(sections, count, chapterNumber) {
        const clean = Array.isArray(sections)
            ? sections.map(section => String(section).trim()).filter(Boolean)
            : [];
        const defaults = this.defaultSections(chapterNumber, count);
        while (clean.length < count) clean.push(defaults[clean.length]);
        return clean.slice(0, count);
    }

    defaultSections(chapterNumber, count) {
        const base = labels(this.bookLanguage).sections;
        return base.slice(0, count).map((title, index) => `${title} ${chapterNumber}.${index + 1}`);
    }

    makeStructureSummary(structure) {
        return structure.chapters.map((chapter, index) => {
            const sections = chapter.sections.map((section, sectionIndex) => `  - ${index + 1}.${sectionIndex + 1}: ${section}`).join('\n');
            return `- ${labels(this.bookLanguage).chapter} ${index + 1}: ${chapter.title}\n${sections}`;
        }).join('\n');
    }

    makeBookHeader(settings, structure) {
        const date = new Date().toLocaleDateString(localeFor(this.bookLanguage));
        return [
            `# ${structure.title || settings.topic}`,
            '',
            `> ${labels(this.bookLanguage).date}: ${date}`,
            `> ${labels(this.bookLanguage).topic}: ${settings.topic}`,
            `> ${labels(this.bookLanguage).target}: ${settings.totalPages} ${labels(this.bookLanguage).pages}`,
            '',
            `## ${labels(this.bookLanguage).toc}`,
            '',
            ...structure.chapters.map((chapter, index) => `${index + 1}. ${chapter.title}`),
            '',
            '---'
        ].join('\n');
    }

    throttledPreview(markdownOverride = null) {
        const now = Date.now();
        if (now - this.lastPreviewUpdate < 350) return;
        this.lastPreviewUpdate = now;
        this.renderPreview(markdownOverride);
    }

    renderPreview(markdownOverride = null) {
        const content = markdownOverride ?? this.currentMarkdown;
        this.elements.bookPreview.innerHTML = MarkdownRenderer.render(content);
        this.updateWordCount(content);
        this.elements.bookPreview.scrollTop = this.elements.bookPreview.scrollHeight;
    }

    updateWordCount(content = this.currentMarkdown) {
        const words = String(content || '').trim().split(/\s+/).filter(Boolean).length;
        this.elements.wordCount.textContent = `${words.toLocaleString(uiLocale())} ${ui('کلمه', 'words')}`;
    }

    updateProgress(percent, text) {
        const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
        this.elements.progressFill.style.width = `${safePercent}%`;
        this.elements.progressPercent.textContent = `${safePercent}%`;
        this.elements.progressText.textContent = text;
    }

    setStatus(type, text) {
        this.elements.statusText.textContent = text;
        this.elements.statusText.className = `status-badge ${type}`;
    }

    finishGeneration(message) {
        this.setStatus('success', ui('تکمیل شد', 'Completed'));
        this.updateProgress(100, ui('تکمیل شد.', 'Completed.'));
        this.log(message);
        this.enableDownloadsIfContentExists();
    }

    enableDownloadsIfContentExists() {
        const hasContent = Boolean(this.currentMarkdown.trim());
        this.elements.downloadHtmlBtn.disabled = !hasContent;
        this.elements.downloadMdBtn.disabled = !hasContent;
    }

    showError(message) {
        this.setStatus('error', ui('خطا', 'Error'));
        this.log(message);
        alert(message);
    }

    log(message) {
        const time = new Date().toLocaleTimeString(uiLocale());
        const item = document.createElement('div');
        item.className = 'log-line';
        item.textContent = `[${time}] ${message}`;
        this.elements.logBox.appendChild(item);
        this.elements.logBox.scrollTop = this.elements.logBox.scrollHeight;
    }

    copyCode(button) {
        const block = button.closest('.code-block');
        const code = block?.querySelector('code')?.textContent || '';
        navigator.clipboard.writeText(code).then(() => {
            const oldText = button.textContent;
            button.textContent = ui('✓ کپی شد', '✓ Copied');
            setTimeout(() => { button.textContent = oldText; }, 1500);
        }).catch(() => {
            button.textContent = ui('کپی نشد', 'Copy failed');
        });
    }

    downloadMarkdown() {
        const title = this.bookTitle || 'generated_book';
        const filename = `${this.sanitizeFilename(title)}.md`;
        this.downloadFile(filename, this.currentMarkdown, 'text/markdown;charset=utf-8');
    }

    downloadHTML() {
        const title = this.bookTitle || 'generated_book';
        const html = this.generateFullHTML(this.currentMarkdown, title);
        const filename = `${this.sanitizeFilename(title)}.html`;
        this.downloadFile(filename, html, 'text/html;charset=utf-8');
    }

    generateFullHTML(markdown, title) {
        const safeTitle = MarkdownRenderer.escapeHTML(title || labels(this.bookLanguage).generated);
        const rendered = MarkdownRenderer.render(markdown, this.bookLanguage);
        const date = new Date().toLocaleDateString(localeFor(this.bookLanguage));

        return `<!DOCTYPE html>
<html lang="${this.bookLanguage}" dir="${this.bookLanguage === 'en' ? 'ltr' : 'rtl'}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${safeTitle}</title>
    <style>
        :root { color-scheme: light dark; }
        body { margin: 0; padding: 32px 16px; font-family: Tahoma, Arial, sans-serif; line-height: 2; background: #0d1117; color: #e6edf3; }
        .book-container { max-width: 900px; margin: 0 auto; background: #111827; border: 1px solid #30363d; border-radius: 18px; padding: 48px; box-shadow: 0 18px 50px rgba(0,0,0,.35); }
        .book-header { text-align: center; border-bottom: 2px solid #30363d; margin-bottom: 40px; padding-bottom: 24px; }
        h1 { color: #7ee787; text-align: center; }
        h2 { color: #79c0ff; margin-top: 42px; padding-bottom: 8px; border-bottom: 1px solid #30363d; }
        h3 { color: #d2a8ff; margin-top: 30px; }
        p { text-align: justify; }
        blockquote { border-inline-start: 4px solid #58a6ff; background: rgba(88,166,255,.1); margin: 18px 0; padding: 10px 16px; border-radius: 8px; }
        code.inline-code { direction: ltr; unicode-bidi: isolate; background: #21262d; color: #ffa657; padding: 2px 6px; border-radius: 5px; }
        .code-block { direction: ltr; text-align: left; background: #161b22; border: 1px solid #30363d; border-radius: 12px; overflow: hidden; margin: 24px 0; }
        .code-header { display: flex; justify-content: space-between; align-items: center; background: #21262d; padding: 8px 14px; color: #8b949e; }
        .copy-btn { border: 0; background: #238636; color: white; border-radius: 7px; padding: 6px 10px; cursor: pointer; }
        pre { overflow-x: auto; padding: 18px; margin: 0; }
        pre code { white-space: pre; }
        .table-container { overflow-x: auto; margin: 22px 0; }
        table { width: 100%; border-collapse: collapse; background: #161b22; }
        th, td { border: 1px solid #30363d; padding: 10px 12px; text-align: start; }
        th { background: #21262d; color: #79c0ff; }
        hr { border: 0; border-top: 1px solid #30363d; margin: 32px 0; }
        @media print { body { background: white; color: black; padding: 0; } .book-container { box-shadow: none; border: 0; padding: 0; } .copy-btn { display: none; } }
        @media (max-width: 700px) { .book-container { padding: 24px 16px; } }
    </style>
</head>
<body>
    <main class="book-container">
        <header class="book-header">
            <h1>${safeTitle}</h1>
            <p>${labels(this.bookLanguage).date}: ${MarkdownRenderer.escapeHTML(date)}</p>
        </header>
        <article class="book-content">${rendered}</article>
    </main>
    <script>
        document.addEventListener('click', function (event) {
            var button = event.target.closest('.copy-btn');
            if (!button) return;
            var code = button.closest('.code-block').querySelector('code').textContent;
            var old = button.textContent;
            var copied = ${JSON.stringify(labels(this.bookLanguage).copied)};
            var failed = ${JSON.stringify(labels(this.bookLanguage).copyFailed)};
            Promise.resolve().then(function () {
                if (!navigator.clipboard) throw new Error('Clipboard unavailable');
                return navigator.clipboard.writeText(code);
            }).then(function () { button.textContent = copied; }, function () { button.textContent = failed; })
              .finally(function () { setTimeout(function () { button.textContent = old; }, 1500); });
        });
    </script>
</body>
</html>`;
    }

    downloadFile(filename, content, type) {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        this.log(ui(`فایل ${filename} دانلود شد.`, `Downloaded ${filename}.`));
    }

    sanitizeFilename(name) {
        return String(name || 'generated_book')
            .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
            .replace(/\s+/g, '_')
            .replace(/_+/g, '_')
            .slice(0, 80) || 'generated_book';
    }
}

export { BookGenerator, MarkdownRenderer };
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => {
    new BookGenerator();
});
