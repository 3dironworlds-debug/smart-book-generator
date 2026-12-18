/* Remember the interface language independently from the book's output language.
   Both HTML pages remain ordinary links, including when storage is disabled. */
(() => {
    const key = 'bookGeneratorInterfaceLanguage';
    const explicit = new URLSearchParams(location.search).get('ui');
    const page = document.documentElement.lang;
    const valid = value => value === 'fa' || value === 'en';
    let saved;
    try { saved = localStorage.getItem(key); } catch (_) { /* Optional storage. */ }
    const selected = valid(explicit) ? explicit : page === 'fa' ? 'fa' : valid(saved) ? saved : 'en';
    try { localStorage.setItem(key, selected); } catch (_) { /* Optional storage. */ }
    if (selected !== page) {
        location.replace(selected === 'fa' ? 'fa.html?ui=fa' : 'index.html?ui=en');
    }
})();
