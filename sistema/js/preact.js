/**
 * preact.js | Ponto único de entrada do Preact + htm (arquivos em
 * sistema/vendor, sem build). As telas importam daqui:
 *   import { html, useState } from "./preact.js";
 */
import { h, render } from "../vendor/preact.module.js";
import htm from "../vendor/htm.module.js";

export const html = htm.bind(h);
export { render };
export { useState, useEffect, useRef, useMemo, useCallback } from "../vendor/hooks.module.js";
