/** Messages de chat du module. */

import { MODULE_ID } from "../constants.js";

/**
 * @param {string} html
 * @param {{ speaker?: Actor|null, whisperGM?: boolean, flags?: object }} options
 */
export async function post(html, { speaker = null, whisperGM = false, flags = {} } = {}) {
  return ChatMessage.create({
    content: `<div class="swc-card">${html}</div>`,
    speaker: speaker ? ChatMessage.getSpeaker({ actor: speaker }) : ChatMessage.getSpeaker(),
    whisper: whisperGM ? ChatMessage.getWhisperRecipients("GM").map((u) => u.id) : [],
    flags: { [MODULE_ID]: flags }
  });
}

/** Bouton de carte de chat, géré par le hook renderChatMessageHTML de main.js. */
export function chatButton(action, label, data = {}, { icon = "", gmOnly = false } = {}) {
  const attrs = Object.entries(data).map(([k, v]) => `data-${k}="${v}"`).join(" ");
  return `<button type="button" data-swc-action="${action}" ${attrs}${gmOnly ? ' data-gm-only="1"' : ""}>${icon ? `<i class="${icon}"></i> ` : ""}${label}</button>`;
}
