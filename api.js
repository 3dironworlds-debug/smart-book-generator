/**
 * API helper for OpenAI-compatible llama.cpp servers.
 * Works with /v1/chat/completions streaming responses.
 */
const apiUi = (fa, en) => globalThis.document?.documentElement.lang === 'fa' ? fa : en;
const API = {
    config: {
        serverUrl: 'http://localhost:8080',
        timeoutMs: 30 * 60 * 1000
    },

    setServerUrl(url) {
        const cleanUrl = String(url || '').trim().replace(/\/+$/, '').replace(/\/v1$/, '');
        this.config.serverUrl = cleanUrl || 'http://localhost:8080';
    },

    getServerUrl() {
        return this.config.serverUrl;
    },

    async testConnection(signal) {
        const base = this.getServerUrl();
        const endpoints = ['/health', '/v1/models'];

        for (const endpoint of endpoints) {
            try {
                const response = await fetch(base + endpoint, { method: 'GET', signal });
                if (response.ok) return { ok: true, endpoint };
            } catch (error) {
                if (error.name === 'AbortError') throw error;
            }
        }

        return { ok: false, endpoint: null };
    },

    async generateCompletion(options) {
        const {
            prompt,
            systemPrompt,
            temperature = 0.35,
            maxTokens = 12000,
            signal,
            onChunk = () => {}
        } = options;

        if (!prompt || !String(prompt).trim()) {
            throw new Error(apiUi('پرامپت خالی است.', 'Prompt is empty.'));
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
        const linkedSignal = this.linkSignals(signal, controller.signal);

        try {
            const response = await fetch(this.getServerUrl() + '/v1/chat/completions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: [
                        { role: 'system', content: systemPrompt || this.getDefaultSystemPrompt('fa') },
                        { role: 'user', content: prompt }
                    ],
                    temperature: Number(temperature),
                    max_tokens: Number(maxTokens),
                    stream: true
                }),
                signal: linkedSignal
            });

            if (!response.ok) {
                const details = await this.safeReadText(response);
                throw new Error(apiUi(`خطای سرور ${response.status}: ${details || response.statusText}`, `Server error ${response.status}: ${details || response.statusText}`));
            }

            if (!response.body || (response.headers.get('content-type') || '').includes('application/json')) {
                const json = await response.json();
                const text = this.extractContent(json);
                if (text) onChunk(text);
                return text;
            }

            return await this.readStream(response, onChunk, linkedSignal);
        } catch (error) {
            if (error.name === 'AbortError') {
                throw new Error(signal?.aborted ? apiUi('تولید لغو شد.', 'Generation cancelled.') : apiUi('مهلت درخواست مدل پایان یافت.', 'Model request timed out.'));
            }
            throw error;
        } finally {
            clearTimeout(timer);
        }
    },

    linkSignals(externalSignal, internalSignal) {
        if (!externalSignal) return internalSignal;
        if (typeof AbortSignal.any === 'function') return AbortSignal.any([externalSignal, internalSignal]);
        if (externalSignal.aborted) return externalSignal;

        const controller = new AbortController();
        const abort = () => controller.abort();

        externalSignal.addEventListener('abort', abort, { once: true });
        internalSignal.addEventListener('abort', abort, { once: true });

        return controller.signal;
    },

    async readStream(response, onChunk, signal) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let fullText = '';

        while (true) {
            if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');

            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';

            for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line || line.startsWith(':')) continue;
                if (!line.startsWith('data:')) continue;

                const payload = line.slice(5).trim();
                if (payload === '[DONE]') return fullText;

                try {
                    const json = JSON.parse(payload);
                    const chunk = this.extractContent(json);
                    if (chunk) {
                        fullText += chunk;
                        onChunk(chunk, fullText);
                    }
                } catch (_) {
                    // Ignore malformed, non-JSON stream events.
                }
            }
        }

        if (buffer.trim().startsWith('data:')) {
            const payload = buffer.trim().slice(5).trim();
            if (payload && payload !== '[DONE]') {
                try {
                    const json = JSON.parse(payload);
                    const chunk = this.extractContent(json);
                    if (chunk) {
                        fullText += chunk;
                        onChunk(chunk, fullText);
                    }
                } catch (_) {}
            }
        }

        return fullText;
    },

    extractContent(json) {
        const choice = json && json.choices && json.choices[0];
        return (
            choice?.delta?.content ??
            choice?.message?.content ??
            choice?.text ??
            json?.content ??
            ''
        );
    },

    async safeReadText(response) {
        try {
            const text = await response.text();
            return text.slice(0, 1000);
        } catch (_) {
            return '';
        }
    },

    getDefaultSystemPrompt(language = 'fa') {
        const langName = this.languageName(language);
        return [
            'You are a professional long-form book writer and technical editor.',
            `Write the final answer mainly in ${langName}.`,
            'Use clean Markdown only. Do not use raw HTML.',
            'Prefer accurate structure, clear explanations, examples, tables, and practical exercises where useful.',
            'Never claim exact page counts; target the requested approximate word/page length as closely as possible.',
            'For programming books, code blocks must be complete, formatted, and explained before and after the code.',
            'For non-programming books, do not include programming code unless the user explicitly requests it.'
        ].join('\n');
    },

    languageName(language) {
        const names = {
            fa: 'Persian/Farsi',
            en: 'English',
            ar: 'Arabic'
        };
        return names[language] || 'Persian/Farsi';
    },

    levelName(level) {
        const names = {
            beginner: 'Beginner',
            intermediate: 'Intermediate',
            advanced: 'Advanced'
        };
        return names[level] || 'Intermediate';
    },

    estimateWords(totalPages) {
        return Math.max(1200, Number(totalPages || 10) * 450);
    },

    generatePersianPrompt(settings) {
        const words = this.estimateWords(settings.totalPages);
        const typeText = settings.bookType === 'programming' ? 'فنی/برنامه‌نویسی' : 'عمومی/آموزشی';
        return [
            `یک کتاب ${typeText} درباره «${settings.topic}» بنویس.`,
            '',
            `زبان خروجی: ${this.languageName(settings.language)}`,
            `سطح مخاطب: ${({beginner:'مبتدی',intermediate:'متوسط',advanced:'پیشرفته'}[settings.level] || 'متوسط')}`,
            `تعداد فصل‌ها: ${settings.numChapters}`,
            `تعداد بخش‌ها در هر فصل: ${settings.numSections}`,
            `حجم هدف: حدود ${settings.totalPages} صفحه، تقریباً ${words.toLocaleString('fa-IR')} کلمه`,
            '',
            'قواعد خروجی:',
            '- فقط Markdown تمیز بنویس؛ HTML ننویس.',
            '- فصل‌ها را با ## و بخش‌ها را با ### مشخص کن.',
            '- متن را کامل، آموزشی و مرحله‌به‌مرحله بنویس.',
            '- برای جمع‌بندی‌ها جدول Markdown استفاده کن.',
            settings.bookType === 'programming'
                ? '- برای مثال‌های کدنویسی از بلوک ```language استفاده کن و کدها را کامل بنویس.'
                : '- از کد برنامه‌نویسی استفاده نکن، مگر موضوع خودش نیاز قطعی داشته باشد.'
        ].join('\n');
    },

    generateAutoPrompt(settings, locale = 'en') {
        if (locale === 'fa') return this.generatePersianPrompt(settings);
        const type = settings.bookType === 'programming' ? 'technical/programming' : 'general/educational';
        return [
            `Write a ${type} book about: ${settings.topic}`,
            `Output language: ${this.languageName(settings.language)}`,
            `Audience: ${this.levelName(settings.level)}`,
            `Chapters: ${settings.numChapters}; sections per chapter: ${settings.numSections}`,
            `Target: about ${settings.totalPages} pages (${this.estimateWords(settings.totalPages)} words).`,
            'Use clean Markdown only; use ## for chapters and ### for sections. Explain topics step by step.',
            'Use Markdown tables for summaries where useful.',
            settings.bookType === 'programming' ? 'Include complete, explained code in fenced code blocks.' : 'Avoid code unless the topic requires it.'
        ].join('\n');
    },
    generateStructurePrompt(settings) {
        return [
            `Design a book outline about: ${settings.topic}`,
            `All titles must be in ${this.languageName(settings.language)}.`,
            `Type: ${settings.bookType}; audience: ${this.levelName(settings.level)}.`,
            `Exactly ${settings.numChapters} chapters and ${settings.numSections} sections per chapter.`,
            settings.customPrompt ? `Additional user instructions: ${settings.customPrompt}` : '',
            'Return valid JSON only, without Markdown or code fences. Use this schema:',
            '{"title":"Book title","chapters":[{"number":1,"title":"Chapter title","sections":["Section title"]}]}'
        ].join('\n');
    },
    generateChapterPrompt(settings, chapter, chapterIndex, structureSummary) {
        const n = chapterIndex + 1;
        const pages = Math.max(1, Math.round(settings.totalPages / settings.numChapters));
        const words = Math.max(700, Math.round(this.estimateWords(settings.totalPages) / settings.numChapters));
        const chapterLabel = {en:'Chapter',fa:'فصل',ar:'الفصل'}[settings.language] || 'Chapter';
        return [
            `Book: ${settings.topic}`,
            `Output language: ${this.languageName(settings.language)}; audience: ${this.levelName(settings.level)}.`,
            `Complete outline:\n${structureSummary}`,
            `Write only chapter ${n}: ${chapter.title}. Target approximately ${pages} pages (${words} words).`,
            `Required sections:\n${chapter.sections.map((s,i) => `${i+1}. ${s}`).join('\n')}`,
            settings.customPrompt ? `Additional user instructions: ${settings.customPrompt}` : '',
            `Start with ## ${chapterLabel} ${n}: ${chapter.title}. Use ### for sections. Markdown only.`,
            'Include a brief introduction, full sections, summary and exercises/review questions.',
            settings.bookType === 'programming' ? 'Provide runnable examples, fenced code with language names, explanations, common errors and optimization tips.' : 'Use accessible explanations, real examples and comparison tables; avoid unnecessary code.'
        ].join('\n');
    }
};
export default API;
