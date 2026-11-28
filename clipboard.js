'use strict';
function formatAnswers(title, name, entries) {
  return `${title}\nName: ${name.trim() || 'Not provided'}\n\n` + entries.map(([question, answer], index) => `${index + 1}. ${question}\n${answer.trim() || '(Not answered)'}`).join('\n\n');
}
async function copyAnswers(text, status, fallback) {
  fallback.value = text;
  try {
    await navigator.clipboard.writeText(text);
    fallback.hidden = true;
    status.textContent = 'Copied all questions and answers. Paste them wherever you want to share them.';
  } catch {
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    status.textContent = 'Automatic copying is unavailable. The complete text is selected below; press Ctrl+C (or Command+C) to copy.';
  }
}
if (typeof module !== 'undefined') module.exports = { formatAnswers, copyAnswers };

