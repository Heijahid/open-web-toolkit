"use strict";

const notice = document.querySelector("#app-notice");

function showNotice(message, type = "success") {
  notice.textContent = message;
  notice.className = `notice ${message ? type : ""}`;
}

function getValue(id) {
  return document.querySelector(`#${id}`).value;
}

function setValue(id, value) {
  document.querySelector(`#${id}`).value = value;
}

async function copyText(value) {
  if (!value) {
    showNotice("There is nothing to copy.", "error");
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
    showNotice("Copied to clipboard.");
  } catch {
    showNotice("Clipboard access is unavailable. Check your browser permissions.", "error");
  }
}

document.querySelectorAll(".tool-button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool-button").forEach((item) => {
      const selected = item === button;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll(".tool-panel").forEach((panel) => {
      panel.hidden = panel.id !== `panel-${button.dataset.tool}`;
    });
    showNotice("");
  });
});

document.querySelectorAll("[data-json-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.jsonAction;
    if (action === "clear") {
      setValue("json-input", "");
      setValue("json-output", "");
      document.querySelector("#json-output-meta").textContent = "Ready when you are";
      showNotice("");
      return;
    }

    try {
      const parsed = JSON.parse(getValue("json-input"));
      const indentChoice = document.querySelector("#indent-size").value;
      const indent = indentChoice === "tab" ? "\t" : Number(indentChoice);
      const result = action === "minify"
        ? JSON.stringify(parsed)
        : JSON.stringify(parsed, null, indent);
      setValue("json-output", result);
      document.querySelector("#json-output-meta").textContent = `${result.split("\n").length} lines`;
      showNotice(action === "minify" ? "JSON minified." : "JSON formatted.");
    } catch (error) {
      document.querySelector("#json-output-meta").textContent = "Invalid JSON";
      showNotice(`Invalid JSON: ${error.message}`, "error");
    }
  });
});

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function renderInlineMarkdown(value) {
  const tokens = [];
  const addToken = (html) => {
    const marker = `\u0000${tokens.length}\u0000`;
    tokens.push(html);
    return marker;
  };

  let text = value.replace(/`([^`]+)`/g, (_match, code) => addToken(`<code>${escapeHtml(code)}</code>`));
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
    try {
      const parsed = new URL(href);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return match;
      return addToken(`<a href="${escapeHtml(parsed.href)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`);
    } catch {
      return match;
    }
  });

  text = escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.+?)__/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/_(.+?)_/g, "<em>$1</em>")
    .replace(/~~(.+?)~~/g, "<del>$1</del>");
  return text.replace(/\u0000(\d+)\u0000/g, (_match, index) => tokens[Number(index)]);
}

function renderMarkdown(markdown) {
  const output = [];
  let paragraph = [];
  let listType = "";
  let codeLines = null;
  const closeList = () => {
    if (listType) output.push(`</${listType}>`);
    listType = "";
  };
  const flushParagraph = () => {
    if (paragraph.length) {
      output.push(`<p>${paragraph.map(renderInlineMarkdown).join("<br>")}</p>`);
      paragraph = [];
    }
  };

  for (const line of markdown.split(/\r?\n/)) {
    if (codeLines) {
      if (/^\s*```/.test(line)) {
        output.push(`<pre><code>${codeLines.map(escapeHtml).join("\n")}</code></pre>`);
        codeLines = null;
      } else {
        codeLines.push(line);
      }
      continue;
    }
    if (/^\s*```/.test(line)) {
      flushParagraph();
      closeList();
      codeLines = [];
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      closeList();
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      closeList();
      const level = heading[1].length;
      output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }
    const listItem = line.match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/);
    if (listItem) {
      flushParagraph();
      const nextType = listItem[2] ? "ol" : "ul";
      if (listType !== nextType) {
        closeList();
        output.push(`<${nextType}>`);
        listType = nextType;
      }
      output.push(`<li>${renderInlineMarkdown(listItem[3])}</li>`);
      continue;
    }
    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      closeList();
      output.push(`<blockquote><p>${renderInlineMarkdown(quote[1])}</p></blockquote>`);
      continue;
    }
    closeList();
    paragraph.push(line);
  }

  flushParagraph();
  closeList();
  if (codeLines) output.push(`<pre><code>${codeLines.map(escapeHtml).join("\n")}</code></pre>`);
  return output.join("\n");
}

const markdownInput = document.querySelector("#markdown-input");
const markdownPreview = document.querySelector("#markdown-preview");
markdownInput.addEventListener("input", () => {
  markdownPreview.innerHTML = renderMarkdown(markdownInput.value);
});

const textInput = document.querySelector("#text-input");
const textCount = document.querySelector("#text-count");

function updateTextCount() {
  const value = textInput.value;
  const words = value.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
  const wordLabel = words.length === 1 ? "word" : "words";
  const charLabel = value.length === 1 ? "character" : "characters";
  textCount.textContent = `${words.length} ${wordLabel} · ${value.length} ${charLabel}`;
}

textInput.addEventListener("input", updateTextCount);
document.querySelectorAll("[data-transform]").forEach((button) => {
  button.addEventListener("click", () => {
    const value = textInput.value;
    const transform = button.dataset.transform;
    const transforms = {
      uppercase: () => value.toLocaleUpperCase(),
      lowercase: () => value.toLocaleLowerCase(),
      title: () => value.toLocaleLowerCase().replace(/(^|[\s\p{P}])(\p{L})/gu, (_match, prefix, letter) => prefix + letter.toLocaleUpperCase()),
      sentence: () => value.toLocaleLowerCase().replace(/(^|[.!?]\s+)(\p{L})/gu, (_match, prefix, letter) => prefix + letter.toLocaleUpperCase()),
      trim: () => value.trim(),
      "remove-empty": () => value.split(/\r?\n/).filter((line) => line.trim()).join("\n"),
      "unique-lines": () => [...new Set(value.split(/\r?\n/))].join("\n"),
    };
    textInput.value = transforms[transform]();
    updateTextCount();
    textInput.focus();
    showNotice("Text updated.");
  });
});

document.querySelectorAll("[data-url-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.urlAction;
    if (action === "clear") {
      setValue("url-input", "");
      setValue("url-output", "");
      showNotice("");
      return;
    }
    try {
      const result = action === "encode"
        ? encodeURIComponent(getValue("url-input"))
        : decodeURIComponent(getValue("url-input"));
      setValue("url-output", result);
      showNotice(action === "encode" ? "Text encoded." : "Text decoded.");
    } catch (error) {
      showNotice(`Could not decode this value: ${error.message}`, "error");
    }
  });
});

function encodeBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function decodeBase64(value) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

document.querySelectorAll("[data-base64-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.base64Action;
    if (action === "clear") {
      setValue("base64-input", "");
      setValue("base64-output", "");
      showNotice("");
      return;
    }
    try {
      const result = action === "encode"
        ? encodeBase64(getValue("base64-input"))
        : decodeBase64(getValue("base64-input"));
      setValue("base64-output", result);
      showNotice(action === "encode" ? "Text encoded." : "Text decoded.");
    } catch (error) {
      showNotice(`Could not decode this Base64 value: ${error.message}`, "error");
    }
  });
});

function createUuid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

document.querySelector('[data-uuid-action="generate"]').addEventListener("click", () => {
  document.querySelector("#uuid-output").textContent = createUuid();
  showNotice("UUID generated.");
});

document.querySelectorAll("[data-copy-target]").forEach((button) => {
  button.addEventListener("click", () => {
    const target = document.querySelector(`#${button.dataset.copyTarget}`);
    const value = "value" in target ? target.value : target.textContent;
    copyText(value.trim());
  });
});
